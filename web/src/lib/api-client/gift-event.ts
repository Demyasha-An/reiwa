/**
 * Gift event API (Reiwa credentials, same origin).
 *
 * Like every other cabinet endpoint the final URL is `/api/v1/gift-event/*`:
 * the shared Reiwa transport already has `baseURL: "/api/v1"`, so this module
 * only names paths below `/gift-event`. Going through that transport keeps
 * `withCredentials` and the request id in one place; no token is stored or
 * sent by this module. The session cookie is the only credential.
 *
 * The request body of `sendGiftEvent` is built field by field. Player id, date
 * and "now" are server-owned, so they are never forwarded from the client.
 * POST is never retried here: a lost answer to a throw or round action must
 * not spend a gift or an attempt twice.
 */
import type { GameEvent } from "@/features/gift-event/core/types";
import type {
  Bootstrap,
  EventResponse,
  Leaderboard,
  Prizes,
  Subscription,
} from "@/features/gift-event/types";
import { apiClient } from "./transport.js";
import { CABINET, CHANNEL, validGiftRef } from "@/features/gift-event/links";

export interface GiftEventStatus {
  enabled: boolean;
}

export interface GiftEventRequestOptions {
  signal?: AbortSignal;
}

export type GiftEventWireEvent =
  | { type: "tap" | "roundStart" }
  | { type: "throw"; seed: number; time: number; x: number; y: number }
  | { type: "roundFinish"; seed: number };

export class GiftEventRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly reason?: "channel" | "subscription" | "unavailable";
  readonly channelUrl?: string;
  readonly cabinetUrl?: string;

  constructor(
    status: number,
    code: string,
    reason?: unknown,
  ) {
    super(code);
    this.name = "GiftEventRequestError";
    this.status = status;
    this.code = code;
    if (code === "not_eligible") {
      this.reason = reason === "channel" || reason === "subscription" ? reason : "unavailable";
      this.channelUrl = CHANNEL;
      this.cabinetUrl = CABINET;
    }
  }
}

/** Build the wire event from the public game event. Nothing else is sent. */
export function toGiftEventWireEvent(event: GameEvent): GiftEventWireEvent {
  switch (event.type) {
    case "throw":
      return { type: event.type, seed: event.seed, time: event.time, x: event.x, y: event.y };
    case "roundFinish":
      return { type: event.type, seed: event.seed };
    case "tap":
    case "roundStart":
      return { type: event.type };
  }
}

function requestFailure(error: unknown): never {
  if (error instanceof GiftEventRequestError) throw error;
  const response = (error as { response?: { status?: unknown; data?: unknown } } | null)?.response;
  if (!response || typeof response.status !== "number") {
    throw new GiftEventRequestError(0, "network");
  }
  const body = response.data;
  const info =
    typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const code =
    typeof info?.error === "string" && info.error.length > 0
      ? info.error
      : `http_${response.status}`;
  throw new GiftEventRequestError(
    response.status,
    code,
    info?.reason,
  );
}

const requestConfig = (options?: GiftEventRequestOptions) => ({
  timeout: 20_000,
  ...(options?.signal ? { signal: options.signal } : {}),
});

async function read<T>(path: string, options?: GiftEventRequestOptions): Promise<T> {
  try {
    const { data } = await apiClient.get<T>(path, requestConfig(options));
    return data;
  } catch (error) {
    requestFailure(error);
  }
}

// The shared transport already prefixes `/api/v1`.
const BASE = "/gift-event";

export const getGiftEventStatus = (options?: GiftEventRequestOptions): Promise<GiftEventStatus> =>
  read<GiftEventStatus>(`${BASE}/status`, options);

export const getGiftEventBootstrap = (options?: GiftEventRequestOptions & { ref?: string }): Promise<Bootstrap> =>
  read<Bootstrap>(`${BASE}/bootstrap${validGiftRef(options?.ref) ? `?ref=${options.ref}` : ""}`, options);

export const getGiftEventLeaderboard = (
  options?: GiftEventRequestOptions,
): Promise<Leaderboard> => read<Leaderboard>(`${BASE}/leaderboard`, options);

export const getGiftEventPrizes = (options?: GiftEventRequestOptions): Promise<Prizes> =>
  read<Prizes>(`${BASE}/prizes`, options);

export const getGiftEventSubscription = (
  options?: GiftEventRequestOptions,
): Promise<Subscription> => read<Subscription>(`${BASE}/subscription`, options);

export async function sendGiftEvent(
  event: GameEvent,
  options?: GiftEventRequestOptions & { live?: true },
): Promise<EventResponse> {
  try {
    const { data } = await apiClient.post<EventResponse>(
      `${BASE}/event`,
      { event: toGiftEventWireEvent(event), ...(options?.live === true ? { live: true } : {}) },
      requestConfig(options),
    );
    return data;
  } catch (error) {
    requestFailure(error);
  }
}
