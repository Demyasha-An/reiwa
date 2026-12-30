import type { GameConfig } from '../types';

/** Дата по МСК в формате YYYY-MM-DD; считается так же, как на сервере. */
export function mskDate(now = Date.now()): string {
  return new Date(now + 3 * 3600000).toISOString().slice(0, 10);
}

/** true, если дата в конфиге устарела: пора перечитать bootstrap. */
export function needsRefresh(configToday: string, now = Date.now()): boolean {
  return mskDate(now) !== configToday;
}

/** true, если кампания ещё не началась: дата сервера раньше даты старта. */
export function beforeStart(config: Pick<GameConfig, 'campaignActive' | 'today' | 'startDate'>): boolean {
  return !config.campaignActive && config.today < config.startDate;
}
