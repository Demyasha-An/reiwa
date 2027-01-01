import type { Content, GameState } from "@/features/gift-event/core/types";
import type { Bootstrap, EventResponse } from "@/features/gift-event/types";

export const giftEventContent: Content = {
  version: 9,
  title: "Игровой центр d3mvpn",
  tapper: { goal: 1000, days: 3 },
  game: { attemptsPerDay: 3, duration: 30, gifts: 20, cooldownMs: 450, flightMs: 350, catchRadius: { x: 0.075, y: 0.14 } },
  referral: { inviter: 50, invited: 20, minTaps: 200, maxFriends: 10 },
  prizes: [
    { id: "place-1", places: [1, 1], count: 1, title: "Супер подписка на полгода", description: "Главный приз: Супер подписка на полгода.", icon: "👑", benefit: { type: "subscription", months: 6 } },
    { id: "place-2", places: [2, 2], count: 1, title: "Расширенная подписка на 3 месяца", description: "Расширенная подписка на три месяца.", icon: "🥈", benefit: { type: "subscription", months: 3 } },
    { id: "place-3", places: [3, 3], count: 1, title: "Месяц расширенной подписки", description: "Один месяц расширенной подписки.", icon: "🥉", benefit: { type: "subscription", months: 1 } },
    { id: "places-4-6", places: [4, 6], count: 3, title: "15 дней к подписке", description: "Промокод на 15 дней к действующей подписке.", icon: "🎁", benefit: { type: "days", value: 15 } },
    { id: "places-7-10", places: [7, 10], count: 4, title: "7 дней к подписке", description: "Промокод на 7 дней к действующей подписке.", icon: "🎄", benefit: { type: "days", value: 7 } },
    { id: "places-11-20", places: [11, 20], count: 10, title: "Скидка 40% на продление", description: "Промокод на скидку 40% при продлении подписки.", icon: "🎟️", benefit: { type: "discount", percent: 40 } },
  ],
};

export const giftEventState: GameState = {
  contentVersion: 9,
  streak: { date: "2026-12-31", days: 2 },
  tapper: { date: "2026-12-31", count: 120, realTaps: 120, todayTaps: 120, lastTap: 0, doneDate: null },
  game: { date: "2026-12-31", attempts: 0, best: null, total: { catches: 5, at: 123 }, bonusDate: null, round: null },
  points: 0,
  referrals: 0,
};

export const giftEventBootstrap: Bootstrap = {
  player: { id: "player-1", name: "Игрок" },
  content: giftEventContent,
  state: giftEventState,
  codes: {},
  config: {
    today: "2026-12-31",
    day: 12,
    drawAt: "2027-01-10T18:00:00.000Z",
    startDate: "2026-12-20",
    campaignActive: true,
    trainingOnly: false,
    openAccess: false,
    cabinetUrl: "/dashboard",
    channelUrl: "https://t.me/d3mvpn",
    inviteUrl: "https://reiwa.d3mshop.site/gift-event?ref=friend_1",
  },
};

/** The bootstrap the server sends while the event is in training-only mode. */
export const giftEventTrainingBootstrap: Bootstrap = {
  player: { id: "training-player", name: "Тренировочный игрок" },
  content: giftEventContent,
  state: {
    contentVersion: 9,
    streak: { date: "2026-12-31", days: 0 },
    tapper: { date: "2026-12-31", count: 0, realTaps: 0, todayTaps: 0, lastTap: 0, doneDate: null },
    game: { date: "2026-12-31", attempts: 0, best: null, total: null, bonusDate: null, round: null },
    points: 0,
    referrals: 0,
  },
  codes: {},
  config: {
    ...giftEventBootstrap.config,
    day: 0,
    campaignActive: true,
    openAccess: true,
    trainingOnly: true,
  },
};

export const giftEventResult = (overrides: Partial<EventResponse["result"]> = {}): EventResponse["result"] => ({
  pointsGained: 0,
  ratingGained: 0,
  daysGained: 0,
  tapperDone: false,
  game: null,
  ...overrides,
});
