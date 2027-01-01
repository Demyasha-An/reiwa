import type { Content, EventResult, GameEvent, GameState } from './core/types';

/**
 * Статус подписки для экрана профиля игры.
 * active — активна, inactive — истекла или не оплачена, missing — не найдена,
 * disabled — проверка недоступна, unavailable — сервис не ответил.
 */
export type Subscription =
  | { status: 'disabled' | 'unavailable' | 'missing' }
  | { status: 'active' | 'inactive'; expiresAt: string | null; trial: boolean };

export interface Player {
  id: string;
  name: string;
  superuser?: boolean;
}

export interface GameConfig {
  /** Сегодня по МСК, YYYY-MM-DD. */
  today: string;
  /** Номер дня 1..N; 0 — до старта. */
  day: number;
  /** ISO-дата завершения игры по данным сервера. */
  drawAt: string;
  /** Дата старта кампании, YYYY-MM-DD (МСК). */
  startDate: string;
  cabinetUrl: string;
  channelUrl: string;
  inviteUrl: string;
  campaignActive: boolean;
  openAccess: boolean;
  trainingOnly?: boolean;
}

export interface Bootstrap {
  player: Player;
  content: Content;
  state: GameState;
  subscription?: Subscription;
  pendingPoints?: number;
  earnedDays?: number;
  pendingDays?: number;
  codes?: Record<string, string>;
  config: GameConfig;
}

export interface EventResponse {
  state: GameState;
  result: EventResult;
}

export interface LeaderboardEntry {
  place: number;
  name: string;
  catches: number;
}

export interface Leaderboard {
  top: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
}

export interface MyPrize {
  place: number;
  prizeId: string;
  code: string;
}

export interface Prizes {
  list: Content['prizes'];
  drawAt: string;
  drawn: boolean;
  mine: MyPrize | null;
}

/** То, что нужно экрану от Reiwa. Токены и Telegram-сессия живут вне интерфейса. */
export interface GameAdapter {
  readonly kind: 'reiwa';
  bootstrap(): Promise<Bootstrap>;
  send(event: GameEvent, displayedConfig?: GameConfig): Promise<EventResponse>;
  leaderboard(): Promise<Leaderboard>;
  prizes(): Promise<Prizes>;
  subscription(): Promise<Subscription>;
  reset?(): Promise<Bootstrap>;
  share(text: string, url: string): void;
  openUrl(url: string): void;
}
