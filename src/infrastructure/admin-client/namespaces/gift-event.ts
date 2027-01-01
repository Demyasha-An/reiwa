/**
 * Gift-event namespace — the cabinet's game surface for the gift Mini App.
 *
 * One internal call shape for every action: the session-derived account id and
 * the action name, plus the untrusted client event only for `event`. rezeis
 * validates and applies the game rules; this side never trusts an account id
 * from the request.
 */
import type { AdminTransport } from '../transport.js';

export type GiftEventAction =
  | 'status'
  | 'bootstrap'
  | 'leaderboard'
  | 'prizes'
  | 'subscription'
  | 'event';

export interface GiftEventRequest {
  readonly accountId: string;
  readonly action: GiftEventAction;
  readonly event?: unknown;
  readonly ref?: string;
  readonly live?: true;
}

export class GiftEventNamespace {
  constructor(private readonly transport: AdminTransport) {}

  call(input: GiftEventRequest): Promise<unknown> {
    const body: Record<string, unknown> = {
      accountId: input.accountId,
      action: input.action,
    };
    if (input.action === 'bootstrap' && input.ref !== undefined) body.ref = input.ref;
    if (input.action === 'event') {
      body.event = input.event;
      if (input.live === true) body.live = true;
    }
    return this.transport.request('POST', '/api/internal/gift-event', body);
  }
}
