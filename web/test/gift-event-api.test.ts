import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GiftEventRequestError,
  getGiftEventBootstrap,
  getGiftEventLeaderboard,
  getGiftEventPrizes,
  getGiftEventStatus,
  getGiftEventSubscription,
  sendGiftEvent,
  toGiftEventWireEvent,
} from "@/lib/api-client/gift-event";
import { apiClient } from "@/lib/api-client/transport";
import type { Bootstrap, Prizes } from "@/features/gift-event/types";

afterEach(() => {
  vi.restoreAllMocks();
});

const bootstrap = {
  player: { id: "p1", name: "Игрок" },
  content: { version: 1, title: "Игра", tapper: {}, game: {}, referral: {}, prizes: [] },
  state: {},
  config: { today: "2026-12-31" },
} as unknown as Bootstrap;

const prizes = {
  list: [],
  drawAt: "2027-01-10T18:00:00.000Z",
  drawn: false,
  mine: null,
} as Prizes;

describe("gift event API client", () => {
  it("adds a validated ref only to bootstrap and live only to the POST envelope", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: bootstrap } as never);
    await getGiftEventBootstrap({ ref: "x_5-Y" });
    await getGiftEventBootstrap({ ref: "a&accountId=b" });
    expect(get.mock.calls.map(([url]) => url)).toEqual(["/gift-event/bootstrap?ref=x_5-Y", "/gift-event/bootstrap"]);
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({ data: {} } as never);
    await sendGiftEvent({ type: "tap", date: "2027-01-01", now: 1 }, { live: true });
    expect(post.mock.calls[0][1]).toEqual({ event: { type: "tap" }, live: true });
  });
  it("uses the shared Reiwa session transport for every game endpoint", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { enabled: true } } as never);

    await expect(getGiftEventStatus()).resolves.toEqual({ enabled: true });
    expect(get).toHaveBeenLastCalledWith(
      "/gift-event/status",
      expect.objectContaining({ timeout: 20_000 }),
    );
    // The shared transport adds `/api/v1`, so the final URL is the contracted one.
    expect(apiClient.defaults.baseURL).toBe("/api/v1");
    expect(apiClient.getUri({ url: "/gift-event/status" })).toBe("/api/v1/gift-event/status");
    // No per-request baseURL override and no bearer token: the cookie is the credential.
    expect(get.mock.calls[0][1]).not.toHaveProperty("baseURL");
    expect(apiClient.defaults.withCredentials).toBe(true);
    expect(apiClient.defaults.headers.Authorization).toBeUndefined();

    get.mockResolvedValueOnce({ data: bootstrap } as never);
    await expect(getGiftEventBootstrap()).resolves.toBe(bootstrap);
    expect(get).toHaveBeenLastCalledWith("/gift-event/bootstrap", expect.objectContaining({ timeout: 20_000 }));

    get.mockResolvedValueOnce({ data: { top: [], me: null, total: 0 } } as never);
    await expect(getGiftEventLeaderboard()).resolves.toEqual({ top: [], me: null, total: 0 });
    expect(get).toHaveBeenLastCalledWith("/gift-event/leaderboard", expect.objectContaining({ timeout: 20_000 }));

    get.mockResolvedValueOnce({ data: prizes } as never);
    await expect(getGiftEventPrizes()).resolves.toBe(prizes);
    expect(get).toHaveBeenLastCalledWith("/gift-event/prizes", expect.objectContaining({ timeout: 20_000 }));

    get.mockResolvedValueOnce({ data: { status: "active", expiresAt: null, trial: false } } as never);
    await expect(getGiftEventSubscription()).resolves.toMatchObject({ status: "active" });
    expect(get).toHaveBeenLastCalledWith("/gift-event/subscription", expect.objectContaining({ timeout: 20_000 }));

    for (const path of ["bootstrap", "leaderboard", "prizes", "subscription", "status"]) {
      expect(apiClient.getUri({ url: `/gift-event/${path}` })).toBe(`/api/v1/gift-event/${path}`);
    }
  });

  it("forwards an abort signal when React Query cancels the status read", async () => {
    const get = vi.spyOn(apiClient, "get").mockResolvedValue({ data: { enabled: false } } as never);
    const controller = new AbortController();
    await getGiftEventStatus({ signal: controller.signal });
    expect(get.mock.calls[0][1]).toMatchObject({ signal: controller.signal });
    expect(get.mock.calls[0][1]).not.toHaveProperty("baseURL");
  });

  it("sends only the fields the contract allows for each event", () => {
    expect(toGiftEventWireEvent({ type: "tap", date: "2026-12-31", now: 111 })).toEqual({ type: "tap" });
    expect(toGiftEventWireEvent({ type: "roundStart", date: "2026-12-31", now: 111, seed: 7 })).toEqual({ type: "roundStart" });
    expect(toGiftEventWireEvent({
      type: "throw", date: "2026-12-31", now: 111, seed: 7, time: 1.5, x: 0.25, y: 0.35,
    })).toEqual({ type: "throw", seed: 7, time: 1.5, x: 0.25, y: 0.35 });
    expect(toGiftEventWireEvent({ type: "roundFinish", date: "2026-12-31", now: 111, seed: 7 }))
      .toEqual({ type: "roundFinish", seed: 7 });

    for (const event of [
      { type: "tap", date: "2026-12-31", now: 111 } as const,
      { type: "roundStart", date: "2026-12-31", now: 111, seed: 7 } as const,
      { type: "throw", date: "2026-12-31", now: 111, seed: 7, time: 1.5, x: 0.25, y: 0.35 } as const,
      { type: "roundFinish", date: "2026-12-31", now: 111, seed: 7 } as const,
    ]) {
      const wire = toGiftEventWireEvent(event) as Record<string, unknown>;
      expect(Object.keys(wire)).not.toContain("date");
      expect(Object.keys(wire)).not.toContain("now");
      expect(Object.keys(wire)).not.toContain("id");
      expect(Object.keys(wire)).not.toContain("playerId");
    }
  });

  it("posts the event inside `{ event }` and returns the server response", async () => {
    const post = vi.spyOn(apiClient, "post").mockResolvedValue({
      data: { state: { points: 0 }, result: { game: null } },
    } as never);
    const response = await sendGiftEvent({
      type: "throw", date: "2026-12-31", now: Date.now(), seed: 42, time: 2, x: 0.5, y: 0.4,
    });
    expect(response.result.game).toBeNull();
    expect(post).toHaveBeenCalledWith(
      "/gift-event/event",
      { event: { type: "throw", seed: 42, time: 2, x: 0.5, y: 0.4 } },
      expect.objectContaining({ timeout: 20_000 }),
    );
    expect(post.mock.calls[0][2]).not.toHaveProperty("baseURL");
    expect(apiClient.getUri({ url: "/gift-event/event" })).toBe("/api/v1/gift-event/event");
    const body = post.mock.calls[0][1] as { event: Record<string, unknown> };
    expect(Object.keys(body)).toEqual(["event"]);
  });

  it.each(["round_active", "draw_closed"])("passes %s through from the router without replay", async (error) => {
    const post = vi.spyOn(apiClient, "post").mockRejectedValue({
      response: { status: 400, data: { error } },
    });
    await expect(sendGiftEvent({ type: "roundStart", date: "2026-12-31", now: 1, seed: 1 }))
      .rejects.toMatchObject({ status: 400, code: error });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("never retries a failed POST: one pointer action makes exactly one request", async () => {
    const post = vi.spyOn(apiClient, "post").mockRejectedValue({
      response: { status: 503, data: { error: "temporarily_unavailable" } },
    });
    await expect(sendGiftEvent({ type: "roundStart", date: "2026-12-31", now: 1, seed: 1 }))
      .rejects.toMatchObject({ status: 503, code: "temporarily_unavailable" });
    expect(post).toHaveBeenCalledTimes(1);

    // The status read is also a one-shot on failure; retry is an explicit user action.
    const get = vi.spyOn(apiClient, "get").mockRejectedValue(new Error("offline"));
    await expect(getGiftEventStatus()).rejects.toMatchObject({ code: "network" });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("normalises `{ error }` refusals, keeping the eligibility hints for the screen", async () => {
    vi.spyOn(apiClient, "post").mockRejectedValue({
      response: {
        status: 403,
        data: {
          error: "not_eligible",
          reason: "channel",
          channelUrl: "https://t.me/channel",
          cabinetUrl: "https://cabinet.example",
        },
      },
    });
    const error = await sendGiftEvent({ type: "tap", date: "2026-12-31", now: 1 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GiftEventRequestError);
    expect(error).toMatchObject({
      status: 403,
      code: "not_eligible",
      reason: "channel",
      channelUrl: "https://t.me/d3mvpn",
      cabinetUrl: "/dashboard",
    });
  });

  it("normalises a hot-chimney refusal and rejects without a status as a network error", async () => {
    const post = vi.spyOn(apiClient, "post");
    post.mockRejectedValueOnce({ response: { status: 409, data: { error: "CHIMNEY_HOT" } } });
    const hot = await sendGiftEvent({ type: "throw", date: "2026-12-31", now: 1, seed: 1, time: 1, x: 0.2, y: 0.4 })
      .catch((e: unknown) => e);
    expect(hot).toMatchObject({ status: 409, code: "CHIMNEY_HOT", reason: undefined });

    const get = vi.spyOn(apiClient, "get").mockRejectedValueOnce(new Error("offline"));
    const network = await getGiftEventBootstrap().catch((e: unknown) => e);
    expect(network).toMatchObject({ status: 0, code: "network" });
    expect(get).toHaveBeenCalledTimes(1);

    post.mockRejectedValueOnce({ response: { status: 500, data: "not json" } });
    const server = await sendGiftEvent({ type: "roundFinish", date: "2026-12-31", now: 1, seed: 3 })
      .catch((e: unknown) => e);
    expect(server).toMatchObject({ status: 500, code: "http_500" });
  });
});
