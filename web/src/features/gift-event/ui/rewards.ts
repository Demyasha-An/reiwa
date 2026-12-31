import type { Bootstrap } from '../types';
import type { GameState } from '../core/types';

/** Процент ускорения тапалки: со 2-го дня серии +10%, с 3-го +20%. */
export function boost(streakDays: number) {
  return streakDays >= 3 ? 20 : streakDays === 2 ? 10 : 0;
}

/**
 * Серия на сегодня. До первого нажатия день ещё не продлён, поэтому ускорение
 * не показывается; после пропуска серия начнётся заново, а прогресс тапалки останется.
 */
export function streak(state: GameState, today: string) {
  const { date, days } = state.streak;
  if (date === today) return { days, boost: boost(days), counted: true, started: days > 0 };
  const continues = date !== null && Date.parse(today) - Date.parse(date) === 86_400_000;
  // started — серия когда-то была (показывать «прервана»), иначе это первый визит.
  return { days: continues ? days : 0, boost: 0, counted: false, started: date !== null };
}

/** Общий счёт: завершённые попытки, серия и приглашения. */
export function ratingPoints(state: GameState) {
  return state.game.total?.catches ?? 0;
}

/** Бонус рейтинга за первую завершённую попытку с попаданием за день: +1 или +2. */
export function dayBonus(state: GameState, today: string) {
  if (state.game.bonusDate === today) return 0;
  const series = streak(state, today);
  return series.counted ? series.boost / 10 : 0;
}

/**
 * Бонус, который станет доступен после сегодняшнего продления серии. Нужен,
 * чтобы домашний экран на визите «вчерашней» серии не обещал «со 2-го дня»,
 * когда игрок фактически уже на 2-м/3-м дне.
 */
export function upcomingBonus(state: GameState, today: string) {
  const gained = dayBonus(state, today);
  if (gained > 0 || state.game.bonusDate === today) return gained;
  const series = streak(state, today);
  return !series.counted && series.days > 0 ? boost(series.days + 1) / 10 : 0;
}

/** До старта и у суперюзера награды тестовые: дни к подписке не начисляются. */
export function isTest(data: Bootstrap) {
  return data.config.trainingOnly === true || data.config.today < data.config.startDate || data.player.superuser === true;
}
