import { describe, it, expect } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import http from "node:http";

import { createGiftEventRouter } from "../src/api/routes/gift-event.js";
import { GiftEventNamespace } from "../src/infrastructure/admin-client/namespaces/gift-event.js";

/**
 * Server-side gift-event transport for the cabinet. Identity comes only from
 * the session; the browser event carries strictly the ny-quest client fields;
 * Rezeis `{error}` at HTTP 200 is a 400 here, and outage is 503 (or
 * `{enabled:false}` for the status probe). Everything is no-store.
 */

const USER = "cabinetuser0000000000001";

interface Call {
  readonly accountId: string;
  readonly action: string;
  readonly event?: unknown;
}

function fakeAdmin(handler?: (request: Call) => Promise<unknown>) {
  const calls: Call[] = [];
  const giftEvent = {
    call: async (request: Call) => {
      calls.push(request);
      return handler ? handler(request) : { ok: true, action: request.action };
    },
  };
  return { adminClient: { giftEvent } as never, calls };
}

interface Options {
  readonly adminClient?: never;
  readonly webSession?: boolean;
  readonly legacySession?: boolean;
  readonly sessionStore?: never;
}

function makeApp(adminClient: never | null, options: Options = {}): express.Express {
  const server = express();
  server.use(express.json());
  server.use(cookieParser());
  if (options.webSession !== false) {
    server.use((req, _res, next) => {
      (req as unknown as { webSession: { userId: string } }).webSession = { userId: USER };
      next();
    });
  }
  if (options.legacySession) {
    server.use((req, _res, next) => {
      (req as unknown as { telegramId?: string }).telegramId = "777000";
      next();
    });
  }
  const sessionStore = options.sessionStore ?? null;
  server.use(
    "/api/v1",
    createGiftEventRouter({ adminClient, sessionStore, config: {} as never }),
  );
  return server;
}

interface Reply {
  readonly status: number;
  readonly body: unknown;
  readonly cacheControl: string | null;
}

async function call(
  server: express.Express,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Reply> {
  const listener = http.createServer(server);
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const { port } = listener.address() as { port: number };
  const payload = body === undefined ? undefined : JSON.stringify(body);
  try {
    return await new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path,
          method,
          headers: {
            ...(payload === undefined
              ? {}
              : {
                  "content-type": "application/json",
                  "content-length": String(Buffer.byteLength(payload)),
                }),
            ...headers,
          },
        },
        (res) => {
          let data = "";
          res.on("data", (chunk) => (data += chunk));
          res.on("end", () => {
            let parsed: unknown = null;
            if (data) {
              try {
                parsed = JSON.parse(data);
              } catch {
                parsed = data;
              }
            }
            resolve({
              status: res.statusCode ?? 0,
              body: parsed,
              cacheControl: (res.headers["cache-control"] as string | undefined) ?? null,
            });
          });
        },
      );
      req.on("error", reject);
      req.end(payload);
    });
  } finally {
    await new Promise<void>((resolve) => listener.close(() => resolve()));
  }
}

const GET_ACTIONS = [
  ["status", "status"],
  ["bootstrap", "bootstrap"],
  ["leaderboard", "leaderboard"],
  ["prizes", "prizes"],
  ["subscription", "subscription"],
] as const;

describe("gift-event namespace transport", () => {
  it("posts accountId, action and optional event to the internal route", async () => {
    const requests: Array<{ method: string; path: string; body: unknown }> = [];
    const namespace = new GiftEventNamespace({
      request: async (method: string, path: string, body?: unknown) => {
        requests.push({ method, path, body });
        return {};
      },
    } as never);
    await namespace.call({ accountId: USER, action: "status" });
    await namespace.call({ accountId: USER, action: "event", event: { type: "tap" } });
    await namespace.call({ accountId: USER, action: "bootstrap", ref: "a_1-X" });
    await namespace.call({ accountId: USER, action: "event", event: { type: "tap" }, live: true });
    expect(requests).toEqual([
      {
        method: "POST",
        path: "/api/internal/gift-event",
        body: { accountId: USER, action: "status" },
      },
      {
        method: "POST",
        path: "/api/internal/gift-event",
        body: { accountId: USER, action: "event", event: { type: "tap" } },
      },
      { method: "POST", path: "/api/internal/gift-event", body: { accountId: USER, action: "bootstrap", ref: "a_1-X" } },
      { method: "POST", path: "/api/internal/gift-event", body: { accountId: USER, action: "event", event: { type: "tap" }, live: true } },
    ]);
  });
});

describe("gift-event GET routes", () => {
  it("only sends a validated referral to bootstrap, never a caller-supplied identity", async () => {
    const { adminClient, calls } = fakeAdmin();
    const app = makeApp(adminClient);
    for (const invalid of ["", "a&ref=b", "a%20b", "abc%2Fdef", "a".repeat(65)]) {
      expect((await call(app, "GET", `/api/v1/gift-event/bootstrap?ref=${invalid}`)).status).toBe(400);
    }
    await call(app, "GET", "/api/v1/gift-event/bootstrap?ref=a_1-X&accountId=other&live=true");
    await call(app, "GET", "/api/v1/gift-event/status?ref=a_1-X");
    expect(calls).toEqual([
      { accountId: USER, action: "bootstrap", ref: "a_1-X" },
      { accountId: USER, action: "status" },
    ]);
  });

  it.each(["channel", "subscription", "unavailable", "unknown"])("keeps the game visible and pins eligibility links: %s", async reason => {
    const { adminClient } = fakeAdmin(async () => ({
      error: "not_eligible", reason, channelUrl: "https://evil.invalid", cabinetUrl: "//evil.invalid",
    }));
    const app = makeApp(adminClient);
    expect((await call(app, "GET", "/api/v1/gift-event/status")).body).toEqual({ enabled: true });
    const reply = await call(app, "GET", "/api/v1/gift-event/bootstrap");
    expect(reply.status).toBe(403);
    expect(reply.body).toEqual({
      error: "not_eligible", reason: reason === "unknown" ? "unavailable" : reason,
      channelUrl: "https://t.me/d3mvpn", cabinetUrl: "/dashboard",
    });
  });
  for (const [path, action] of GET_ACTIONS) {
    it(`GET /gift-event/${path} relays ${action} from the session identity, no-store`, async () => {
      const { adminClient, calls } = fakeAdmin(async (request) =>
        request.action === "status" ? { enabled: true } : { data: request.action },
      );
      const reply = await call(makeApp(adminClient), "GET", `/api/v1/gift-event/${path}?accountId=other`);
      expect(reply.status).toBe(200);
      expect(reply.cacheControl).toBe("private, no-store");
      expect(calls).toEqual([{ accountId: USER, action }]);
      expect(reply.body).toEqual(
        action === "status" ? { enabled: true } : { data: action },
      );
    });
  }

  it("requires a session", async () => {
    const { adminClient, calls } = fakeAdmin();
    const reply = await call(
      makeApp(adminClient, { webSession: false }),
      "GET",
      "/api/v1/gift-event/bootstrap",
    );
    expect(reply.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it("resolves the account id from a legacy Telegram session", async () => {
    const calls: Call[] = [];
    const adminClient = {
      user: {
        getSession: async (identity: unknown) => {
          expect(identity).toEqual({ telegramId: "777000" });
          return { id: "legacyaccount000000001" };
        },
      },
      giftEvent: {
        call: async (request: Call) => {
          calls.push(request);
          return { player: { id: "legacyaccount000000001" } };
        },
      },
    } as never;
    const sessionStore = {
      get: async () => ({ telegramId: "777000" }),
      refresh: async () => undefined,
    } as never;
    const reply = await call(
      makeApp(adminClient, { webSession: false, sessionStore }),
      "GET",
      "/api/v1/gift-event/bootstrap?accountId=attacker",
      undefined,
      { cookie: "reiwa_session=abc" },
    );
    expect(reply.status).toBe(200);
    expect(calls).toEqual([{ accountId: "legacyaccount000000001", action: "bootstrap" }]);
    expect(reply.body).toEqual({ player: { id: "legacyaccount000000001" } });
  });

  it("keeps the status probe on {enabled:false} when the panel is unavailable or missing", async () => {
    const down = fakeAdmin(async () => {
      throw new Error("ECONNREFUSED");
    });
    const status = await call(makeApp(down.adminClient), "GET", "/api/v1/gift-event/status");
    expect(status.status).toBe(200);
    expect(status.body).toEqual({ enabled: false });
    expect(status.cacheControl).toBe("private, no-store");

    const noPanel = await call(makeApp(null), "GET", "/api/v1/gift-event/status");
    expect(noPanel.status).toBe(200);
    expect(noPanel.body).toEqual({ enabled: false });
  });
});

describe("gift-event POST /gift-event/event", () => {
  it("forwards the live marker only at envelope level and never adds it to old requests", async () => {
    const { adminClient, calls } = fakeAdmin();
    const app = makeApp(adminClient);
    const event = { type: "tap" };
    const path = "/api/v1/gift-event/event";
    await call(app, "POST", path, { event, live: true });
    await call(app, "POST", path, { event });
    for (const body of [{ event: { ...event, live: true } }, { event, live: "true" }, { event, ref: "abc" }]) {
      expect((await call(app, "POST", path, body)).status).toBe(400);
    }
    expect(calls).toEqual([
      { accountId: USER, action: "event", event, live: true },
      { accountId: USER, action: "event", event },
    ]);
  });
  it("forwards the exact client event for the session account", async () => {
    const { adminClient, calls } = fakeAdmin(async () => ({ state: {}, result: {} }));
    const throwEvent = { type: "throw", seed: 7, time: 1.5, x: 0.25, y: 0.75 };
    const reply = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", {
      event: throwEvent,
    });
    expect(reply.status).toBe(200);
    expect(reply.cacheControl).toBe("private, no-store");
    expect(reply.body).toEqual({ state: {}, result: {} });
    expect(calls).toEqual([{ accountId: USER, action: "event", event: throwEvent }]);
  });

  it.each([
    { type: "tap" },
    { type: "roundStart" },
    { type: "roundFinish", seed: 1 },
    { type: "roundFinish", seed: 0xffffffff },
    { type: "throw", seed: 1, time: 0, x: 0, y: 0 },
    { type: "throw", seed: 0xffffffff, time: 30, x: 1, y: 1 },
  ])("accepts the client shape %j", async (event) => {
    const { adminClient, calls } = fakeAdmin(async () => ({ state: {}, result: {} }));
    const reply = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", { event });
    expect(reply.status).toBe(200);
    expect(calls[0]?.event).toEqual(event);
  });

  it.each([
    { type: "tap", date: "2027-01-02" },
    { type: "tap", now: 1700000000000 },
    { type: "roundStart", seed: 7 },
    { type: "roundFinish", seed: 7, now: 1 },
    { type: "throw", seed: 7, time: 1, x: 0.5, y: 0.5, date: "2027-01-02" },
    { type: "throw", seed: 7, time: 1, x: 0.5 },
    { type: "referral" },
    { type: "invited" },
    { type: "tap", actor: "other" },
    { type: "roundFinish", seed: 0 },
    { type: "roundFinish", seed: 0x100000000 },
    { type: "throw", seed: 0, time: 1, x: 0.5, y: 0.5 },
    { type: "throw", seed: 7, time: -0.01, x: 0.5, y: 0.5 },
    { type: "throw", seed: 7, time: 30.01, x: 0.5, y: 0.5 },
    { type: "throw", seed: 7, time: 1, x: -0.01, y: 0.5 },
    { type: "throw", seed: 7, time: 1, x: 1.01, y: 0.5 },
    { type: "throw", seed: 7, time: 1, x: 0.5, y: -0.01 },
    { type: "throw", seed: 7, time: 1, x: 0.5, y: 1.01 },
  ])("rejects non-client fields/events: %j", async (event) => {
    const { adminClient, calls } = fakeAdmin();
    const reply = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", { event });
    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error: "invalid_event" });
    expect(reply.cacheControl).toBe("private, no-store");
    expect(calls).toEqual([]);
  });

  it("never accepts accountId from the body or query", async () => {
    const { adminClient, calls } = fakeAdmin();
    const withAccount = await call(
      makeApp(adminClient),
      "POST",
      "/api/v1/gift-event/event?accountId=attacker",
      { accountId: "attacker", event: { type: "tap" } },
    );
    expect(withAccount.status).toBe(400);
    expect(calls).toEqual([]);

    const queryOnly = await call(
      makeApp(adminClient),
      "POST",
      "/api/v1/gift-event/event?accountId=attacker",
      { event: { type: "tap" } },
    );
    expect(queryOnly.status).toBe(200);
    expect(calls).toEqual([{ accountId: USER, action: "event", event: { type: "tap" } }]);
  });
});

describe("gift-event error mapping", () => {
  it.each(["round_active", "draw_closed"])("preserves %s on roundStart", async (error) => {
    const { adminClient } = fakeAdmin(async () => ({ error }));
    const reply = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", {
      event: { type: "roundStart" },
    });
    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ error });
  });

  it("turns a Rezeis 200 {error} into 400 {error} for event and reads", async () => {
    const { adminClient } = fakeAdmin(async () => ({ error: "no_round" }));
    const event = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", {
      event: { type: "roundFinish", seed: 7 },
    });
    expect(event.status).toBe(400);
    expect(event.body).toEqual({ error: "no_round" });
    expect(event.cacheControl).toBe("private, no-store");

    const prizes = await call(makeApp(adminClient), "GET", "/api/v1/gift-event/prizes");
    expect(prizes.status).toBe(400);
    expect(prizes.body).toEqual({ error: "no_round" });
  });

  it("turns upstream failure into 503 for every action except status", async () => {
    const { adminClient } = fakeAdmin(async () => {
      throw new Error("upstream down");
    });
    for (const [path] of GET_ACTIONS.filter(([name]) => name !== "status")) {
      const reply = await call(makeApp(adminClient), "GET", `/api/v1/gift-event/${path}`);
      expect(reply.status).toBe(503);
      expect(reply.body).toEqual({ error: "unavailable" });
      expect(reply.cacheControl).toBe("private, no-store");
    }
    const event = await call(makeApp(adminClient), "POST", "/api/v1/gift-event/event", {
      event: { type: "tap" },
    });
    expect(event.status).toBe(503);
    expect(event.cacheControl).toBe("private, no-store");
  });

  it("returns 503 for a missing panel on non-status actions", async () => {
    const reply = await call(makeApp(null), "GET", "/api/v1/gift-event/bootstrap");
    expect(reply.status).toBe(503);
    expect(reply.body).toEqual({ error: "unavailable" });
  });

  it("only exposes the fixed gift-event paths", async () => {
    const { adminClient, calls } = fakeAdmin();
    const reply = await call(makeApp(adminClient), "GET", "/api/v1/gift-event/unknown");
    expect(reply.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it("applies the no-store header only under /gift-event, not to later routes", async () => {
    const server = express();
    server.use(
      "/api/v1",
      createGiftEventRouter({ adminClient: null, sessionStore: null, config: {} as never }),
    );
    server.get("/api/v1/other", (_req, res) => {
      res.json({ ok: true });
    });
    const other = await call(server, "GET", "/api/v1/other");
    expect(other.status).toBe(200);
    expect(other.cacheControl).toBeNull();
  });
});
