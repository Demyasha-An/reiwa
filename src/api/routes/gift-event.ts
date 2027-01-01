import { Router, type Response } from "express";
import { z } from "zod/v4";

import type { AdminClient } from "../../lib/admin-client.js";
import type { SessionStore } from "../../lib/session-store.js";
import type { ReiwaConfig } from "../../config.js";
import { createFlexibleSessionMiddleware } from "../middleware/session.js";
import type { AuthRequest } from "../middleware/session.js";
import { resolveUserIdentity } from "../middleware/user-identity.js";
import { getRequestLogger } from "../middleware/logger-accessor.js";
import { legacyGameAccount } from "../lib/game35.js";
import type { GiftEventAction } from "../../infrastructure/admin-client/namespaces/gift-event.js";

/**
 * The client event fields are exactly what ny-quest/src/adapter/http.ts sends:
 * date, server time and the actor are never accepted from the browser.
 * Extra keys are rejected (`strictObject`) rather than stripped.
 */
const seed = z.int().min(1).max(0xffffffff);
export const giftEventInput = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("tap") }),
  z.strictObject({ type: z.literal("roundStart") }),
  z.strictObject({
    type: z.literal("throw"),
    seed,
    time: z.number().min(0).max(30),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
  z.strictObject({ type: z.literal("roundFinish"), seed }),
]);
export const giftEventBody = z.strictObject({ event: giftEventInput, live: z.literal(true).optional() });
const referral = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

function businessError(value: unknown): string | null {
  if (typeof value === "object" && value !== null && "error" in value) {
    const error = (value as { error: unknown }).error;
    if (typeof error === "string" && error.length > 0) return error;
  }
  return null;
}

function enabledFlag(value: unknown): boolean {
  return typeof value === "object" && value !== null && (value as { enabled?: unknown }).enabled === true;
}

/**
 * Gift-event game transport for the cabinet.
 *
 * Session-scoped: the account id is resolved strictly from the reiwa session
 * (web reiwa_id, or the legacy Telegram session resolved to its account),
 * never from the request body or query. Every action is forwarded through the
 * internal transport as POST /api/internal/gift-event. Rezeis reports business
 * refusals as HTTP 200 `{error}` — those become 400 here; an unreachable panel
 * becomes 503, except the status probe which degrades to `{enabled:false}`.
 */
export function createGiftEventRouter(deps: {
  adminClient: AdminClient | null;
  sessionStore: SessionStore | null;
  config: ReiwaConfig;
}) {
  const { adminClient, sessionStore } = deps;
  const requireSession = createFlexibleSessionMiddleware(sessionStore);
  const router = Router();
  router.use("/gift-event", (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });

  type Resolved = { kind: "ok"; accountId: string } | { kind: "anonymous" } | { kind: "unavailable" };

  async function resolveAccountId(req: AuthRequest): Promise<Resolved> {
    if (adminClient === null) return { kind: "unavailable" };
    const identity = resolveUserIdentity(req);
    if (identity.userId) return { kind: "ok", accountId: identity.userId };
    if (!identity.telegramId) return { kind: "anonymous" };
    try {
      const accountId = await legacyGameAccount(
        adminClient.user.getSession({ telegramId: identity.telegramId }),
      );
      return accountId ? { kind: "ok", accountId } : { kind: "anonymous" };
    } catch (err: unknown) {
      getRequestLogger(req).warn({ err }, "gift-event: legacy session lookup failed");
      return { kind: "unavailable" };
    }
  }

  async function handle(
    req: AuthRequest,
    res: Response,
    action: GiftEventAction,
    payload: { event?: unknown; live?: true; ref?: string } = {},
  ): Promise<void> {
    res.set("Cache-Control", "private, no-store");
    const resolved = await resolveAccountId(req);
    if (resolved.kind === "unavailable" || adminClient === null) {
      if (action === "status") {
        res.json({ enabled: false });
        return;
      }
      res.status(503).json({ error: "unavailable" });
      return;
    }
    if (resolved.kind === "anonymous") {
      if (action === "status") {
        res.json({ enabled: false });
        return;
      }
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    try {
      const result = await adminClient.giftEvent.call({
        accountId: resolved.accountId,
        action,
        ...payload,
      });
      const error = businessError(result);
      if (error === "not_eligible") {
        // Eligibility is an entry gate, not the global visibility switch.
        if (action === "status") {
          res.json({ enabled: true });
          return;
        }
        const { reason } = result as { reason?: unknown };
        res.status(403).json({
          error,
          reason: reason === "channel" || reason === "subscription" ? reason : "unavailable",
          channelUrl: "https://t.me/d3mvpn",
          cabinetUrl: "/dashboard",
        });
        return;
      }
      if (error !== null) {
        res.status(400).json({ error });
        return;
      }
      if (action === "status") {
        res.json({ enabled: enabledFlag(result) });
        return;
      }
      res.json(result);
    } catch (err: unknown) {
      if (action === "status") {
        getRequestLogger(req).warn({ err }, "gift-event status unavailable");
        res.json({ enabled: false });
        return;
      }
      getRequestLogger(req).warn({ err, action }, "gift-event upstream failed");
      res.status(503).json({ error: "unavailable" });
    }
  }

  // Fixed paths only — no ids, no catch-all.
  router.get("/gift-event/status", requireSession, (req: AuthRequest, res) =>
    handle(req, res, "status"));
  router.get("/gift-event/bootstrap", requireSession, (req: AuthRequest, res) => {
    if (req.query.ref === undefined) return handle(req, res, "bootstrap");
    const ref = referral.safeParse(req.query.ref);
    if (!ref.success) return res.status(400).json({ error: "invalid_ref" });
    return handle(req, res, "bootstrap", { ref: ref.data });
  });
  router.get("/gift-event/leaderboard", requireSession, (req: AuthRequest, res) =>
    handle(req, res, "leaderboard"));
  router.get("/gift-event/prizes", requireSession, (req: AuthRequest, res) =>
    handle(req, res, "prizes"));
  router.get("/gift-event/subscription", requireSession, (req: AuthRequest, res) =>
    handle(req, res, "subscription"));

  router.post("/gift-event/event", requireSession, (req: AuthRequest, res) => {
    res.set("Cache-Control", "private, no-store");
    const parsed = giftEventBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "invalid_event" });
      return;
    }
    return handle(req, res, "event", {
      event: parsed.data.event,
      ...(parsed.data.live ? { live: true } : {}),
    });
  });

  return router;
}
