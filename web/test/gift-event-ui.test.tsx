// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import type { GameEvent, GameState } from "@/features/gift-event/core/types";
import type { Bootstrap, EventResponse, GameAdapter } from "@/features/gift-event/types";
import { mountGiftEvent } from "@/features/gift-event/ui/mount";
import {
  giftEventBootstrap as bootstrap,
  giftEventContent as content,
  giftEventResult as result,
  giftEventState as state,
  giftEventTrainingBootstrap,
} from "./support/gift-event-fixture";

function fakeAdapter(overrides: Partial<GameAdapter> = {}) {
  const adapter: GameAdapter = {
    kind: "reiwa",
    bootstrap: vi.fn().mockResolvedValue(bootstrap),
    send: vi.fn().mockResolvedValue({ state, result: result() }),
    leaderboard: vi.fn().mockResolvedValue({ top: [{ place: 1, name: "Аня", catches: 12 }], me: { place: 3, name: "Игрок", catches: 5 }, total: 3 }),
    prizes: vi.fn().mockResolvedValue({ list: content.prizes, drawAt: "2027-01-10T18:00:00.000Z", drawn: false, mine: null }),
    subscription: vi.fn().mockResolvedValue({ status: "active", expiresAt: "2027-02-01T00:00:00.000Z", trial: false }),
    share: vi.fn(),
    openUrl: vi.fn(),
    ...overrides,
  };
  return adapter;
}

const flush = async (rounds = 8) => {
  for (let i = 0; i < rounds; i++) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
  for (let i = 0; i < rounds; i++) await Promise.resolve();
};

const cleanups: Array<() => void> = [];

function mount(adapter: GameAdapter) {
  vi.setSystemTime(new Date("2026-12-31T12:00:00Z"));
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });
  const root = document.createElement("div");
  root.className = "gift-viewport";
  shadow.append(root);
  const onBack = vi.fn();
  const cleanup = mountGiftEvent(root, adapter, { onBack, backLabel: "Назад" });
  cleanups.push(cleanup);
  return { host, shadow, root, onBack, cleanup };
}

const buttonByText = (root: ParentNode, text: string) => {
  const button = [...root.querySelectorAll("button")].find((el) => el.textContent?.trim() === text);
  if (!button) throw new Error(`No button: ${text}`);
  return button as HTMLButtonElement;
};

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("gift event screen lifecycle", () => {
  it("renders the hub from bootstrap, switches tabs and calls onBack from the shadow button", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter();
    const { root, onBack, cleanup } = mount(adapter);
    expect(root.textContent).toContain("Загрузка");
    await flush();

    expect(adapter.bootstrap).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain("Волшебный шар");
    expect(root.textContent).toContain("Подари подарок");
    expect(root.textContent).toContain("Попыток сегодня");
    expect(root.querySelector('nav [aria-current="page"]')?.textContent).toContain("Главная");

    buttonByText(root, "Призы").click();
    await flush();
    expect(adapter.prizes).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain("Главные призы турнира");
    expect(root.textContent).toContain("Супер подписка на полгода");
    expect(root.textContent).toContain("повторной проверки");
    expect(root.textContent).not.toMatch(/трениров/i);
    expect(root.querySelector(".countdown")?.getAttribute("aria-label")).toBe("Время до конца турнира");
    expect(root.querySelector('nav [aria-current="page"]')?.textContent).toContain("Призы");

    const back = root.querySelector<HTMLButtonElement>("[data-gift-back]");
    expect(back?.getAttribute("aria-label")).toBe("Назад");
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    back!.click();
    expect(onBack).toHaveBeenCalledTimes(1);

    // The countdown interval belongs to the screen and goes away with it.
    expect(vi.getTimerCount()).toBe(0);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
    expect(root.innerHTML).toBe("");
  });

  it("removes the clock, visibility listener and pending timers on dispose", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter();
    const { root, cleanup } = mount(adapter);
    await flush();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    cleanup();
    expect(vi.getTimerCount()).toBe(0);
    expect(root.innerHTML).toBe("");

    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(adapter.bootstrap).toHaveBeenCalledTimes(1);
  });

  it("ignores a bootstrap response that arrives after leaving the route", async () => {
    vi.useFakeTimers();
    let resolveBootstrap!: (value: Bootstrap) => void;
    const pending = new Promise<Bootstrap>((resolve) => { resolveBootstrap = resolve; });
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockReturnValue(pending) });
    const { root, cleanup } = mount(adapter);
    expect(root.textContent).toContain("Загрузка");
    await flush(2);
    expect(adapter.bootstrap).toHaveBeenCalledTimes(1);

    cleanup();
    resolveBootstrap(bootstrap);
    await flush();

    expect(adapter.bootstrap).toHaveBeenCalledTimes(1);
    expect(root.innerHTML).toBe("");
  });

  it("stops a running round: cancels its frame timer and never finishes the round after unmount", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.stubGlobal("cancelAnimationFrame", undefined);
    const roundState: GameState = {
      ...state,
      game: {
        ...state.game,
        attempts: 1,
        round: { seed: 7, started: 1, date: "2026-12-31", gifts: 20, lastThrow: 0, catches: 0 },
      },
    };
    const send = vi.fn().mockImplementation(async (event: { type: string }) => {
      if (event.type === "roundStart") return { state: roundState, result: result() } satisfies EventResponse;
      return { state: roundState, result: result({ game: { hit: false, chimneyId: null, catches: 0, giftsLeft: 20, finished: false, newBest: false, bonus: 0 } }) } satisfies EventResponse;
    });
    const adapter = fakeAdapter({ send });
    const { root, cleanup } = mount(adapter);
    await flush();

    buttonByText(root, "Играть").click();
    await flush(12);
    expect(send.mock.calls.map(([event]) => event.type)).toEqual(["roundStart"]);
    expect(root.querySelector(".arena .match")).toBeTruthy();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    cleanup();
    expect(root.innerHTML).toBe("");
    expect(vi.getTimerCount()).toBe(0);
    // Advancing past the round duration on a disposed screen must not call roundFinish.
    await vi.advanceTimersByTimeAsync(31_000);
    await flush();
    expect(send.mock.calls.map(([event]) => event.type)).not.toContain("roundFinish");
    expect(root.innerHTML).toBe("");
  });

  it("sends tap requests no more often than every 115 ms", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
    });
    const adapter = fakeAdapter();
    const { root, cleanup } = mount(adapter);
    await flush();
    const sphere = root.querySelector<HTMLButtonElement>(".sphere")!;

    sphere.click();
    sphere.click();
    sphere.click();
    await flush();
    expect(adapter.send).toHaveBeenCalledTimes(1);
    expect(vi.mocked(adapter.send).mock.calls[0][0]).toMatchObject({ type: "tap" });

    await vi.advanceTimersByTimeAsync(114);
    sphere.click();
    await flush();
    expect(adapter.send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    sphere.click();
    await flush();
    expect(adapter.send).toHaveBeenCalledTimes(2);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows real tournament progress, approval and invitations without training copy", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockResolvedValue({
      ...bootstrap, earnedDays: 9, pendingDays: 3,
      subscription: { status: "active", trial: false, expiresAt: null },
      config: { ...bootstrap.config, today: "2027-01-01", startDate: "2027-01-01", drawAt: "2027-01-12T20:00:00+03:00" },
    }) });
    const { root } = mount(adapter);
    await flush();
    expect(root.textContent).toContain("1000 на шкале — заявка на +3 дня");
    expect(root.textContent).toContain("только на активную платную подписку после подтверждения заявки");
    expect(root.textContent).not.toMatch(/трениров/i);
    buttonByText(root, "Профиль").click();
    await flush();
    expect(root.textContent).toContain("Заработано дней9");
    expect(root.textContent).toContain("Ожидают переноса3");
    expect(root.textContent).toContain("тебе +50");
    expect(root.textContent).toContain("другу +20");
    expect(root.textContent).toContain("200 раз");
    expect(root.textContent).not.toMatch(/трениров/i);
    buttonByText(root, "Пригласить друга").click();
    expect(adapter.share).toHaveBeenCalledWith(expect.stringContaining("турниру"), bootstrap.config.inviteUrl);
  });

  it.each([
    [{ status: "active", trial: true, expiresAt: null }, "Пробный период активен"],
    [{ status: "missing" }, "VPN-подписки нет"],
  ] as const)("allows play and a pending request without a paid VPN plan: %j", async (subscription, statusText) => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({
      bootstrap: vi.fn().mockResolvedValue({ ...bootstrap, subscription, earnedDays: 3, pendingDays: 3 }),
      subscription: vi.fn().mockResolvedValue(subscription),
    });
    const { root } = mount(adapter);
    await flush();
    expect(buttonByText(root, "Играть").disabled).toBe(false);
    expect(root.querySelector<HTMLButtonElement>(".sphere")!.disabled).toBe(false);
    expect(root.textContent).toContain("Заявка сохранится и без VPN-подписки");
    expect(root.textContent).toContain("заявка на +3 дня");
    expect(root.textContent).toContain("Чтобы получить дни, купи подписку");
    buttonByText(root, "Профиль").click();
    await flush();
    expect(root.textContent).toContain(statusText);
    expect(root.textContent).toContain("Ожидают переноса3");
    expect(root.textContent).toContain("После одобрения заявки администратор добавит дни к активной платной подписке");
    expect(root.textContent).toContain("только подписка на канал @d3mvpn");
  });

  it("still displays tournament results and winner code after the deadline", async () => {
    vi.useFakeTimers();
    const drawAt = "2026-12-31T12:00:01Z";
    const adapter = fakeAdapter({
      bootstrap: vi.fn().mockResolvedValue({ ...bootstrap, config: { ...bootstrap.config, drawAt } }),
      prizes: vi.fn().mockResolvedValue({ list: content.prizes, drawAt, drawn: true,
        mine: { place: 1, code: "WINNER-CODE", prizeId: "place-1" } }),
    });
    const { root } = mount(adapter);
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(root.textContent).toContain("Турнир завершён");
    expect(root.querySelector(".sphere")).toBeNull();
    buttonByText(root, "Призы").click();
    await flush();
    expect(root.textContent).toContain("Итоги турнира");
    expect(root.textContent).not.toMatch(/трениров/i);
    expect(root.querySelector("input")?.value).toBe("WINNER-CODE");
    expect(adapter.send).not.toHaveBeenCalled();
  });

  it("runs training without subscription checks and labels prizes as tournament-only", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockResolvedValue(giftEventTrainingBootstrap) });
    const { root, cleanup } = mount(adapter);
    await flush();

    // Pre-round training text promises no rewards.
    expect(root.textContent).toContain("До конца тренировки");
    expect(root.textContent).toContain("Тренировка: результаты не участвуют в турнире и не приносят наград.");
    expect(root.textContent).not.toContain("Бонус дня");

    buttonByText(root, "Профиль").click();
    await flush(12);
    expect(adapter.subscription).not.toHaveBeenCalled();
    expect(root.textContent).toContain("Тренировка без проверки подписки и выдачи наград.");
    expect(root.textContent).not.toContain("Подписка d3mvpn");
    expect(root.textContent).not.toContain("Дней к подписке");

    buttonByText(root, "Призы").click();
    await flush(12);
    expect(root.textContent).toContain("Призы турнира");
    expect(root.textContent).toContain("Призы — только за турнир. Результаты тренировки не учитываются.");
    expect(root.textContent).toContain("Главные призы турнира");
    expect(root.textContent).not.toContain("Розыгрыш призов");
    cleanup();
  });

  it("counts a 2 s roundStart response wait as half-RTT round time before the first throw", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
    });
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.stubGlobal("cancelAnimationFrame", undefined);
    const roundState: GameState = {
      ...state,
      game: {
        ...state.game,
        attempts: 1,
        round: { seed: 7, started: 1, date: "2026-12-31", gifts: 20, lastThrow: 0, catches: 0 },
      },
    };
    let resolveRound!: (value: EventResponse) => void;
    const send = vi.fn((event: GameEvent): Promise<EventResponse> => {
      if (event.type === "roundStart") {
        return new Promise<EventResponse>((resolve) => { resolveRound = resolve; });
      }
      return Promise.resolve({ state: roundState, result: result() });
    });
    const adapter = fakeAdapter({ send });
    const { root, cleanup } = mount(adapter);
    await flush();

    buttonByText(root, "Играть").click();
    await flush(2);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({ type: "roundStart" });

    // The server/network takes 2 s to answer roundStart. The round started on
    // the server about 1 s after the client sent the request, so by the time
    // the arena appears the player has 29 s, not 30 s. The old client reset its
    // clock after the answer and showed 30 s here, then the server refused
    // throws that landed after its own deadline.
    await vi.advanceTimersByTimeAsync(2000);
    resolveRound({ state: roundState, result: result() });
    await flush(12);

    expect(root.querySelector(".arena .match")).toBeTruthy();
    const hud = [...root.querySelectorAll(".hud b")].map((el) => el.textContent);
    expect(hud[0]).toBe("29 с");
    expect(hud[1]).toBe("20");
    expect(hud[3]).toBe("1/3");
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not call a first visit a broken streak and shows the bonus that is available today", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
    });
    const firstVisit: Bootstrap = {
      ...giftEventTrainingBootstrap,
      config: { ...giftEventTrainingBootstrap.config, trainingOnly: false, openAccess: false },
      state: {
        ...state,
        streak: { date: null, days: 0 },
        game: { ...state.game, bonusDate: null, attempts: 0, total: null },
      },
    };
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockResolvedValue(firstVisit) });
    const { root, cleanup } = mount(adapter);
    await flush();
    expect(root.textContent).not.toContain("Серия прервана");
    expect(root.textContent).toContain("Серия пока не начата");
    // Бонус дня на первом визите недоступен — экран не обещает его сегодня.
    expect(root.textContent).toContain("со 2-го дня");

    // Вчерашняя серия из 1 дня: сегодня бонус уже +1 после продления.
    const returning: Bootstrap = {
      ...firstVisit,
      state: { ...firstVisit.state, streak: { date: "2026-12-30", days: 1 } },
    };
    adapter.bootstrap = vi.fn().mockResolvedValue(returning);
    cleanup();

    const second = mount(fakeAdapter({ bootstrap: vi.fn().mockResolvedValue(returning) }));
    await flush();
    expect(second.root.textContent).toContain("Бонус дня: +1 за первую завершённую попытку с попаданием");
    expect(second.root.textContent).not.toContain("Серия прервана");
    second.cleanup();
  });

  it("explains event_disabled and draw_closed instead of a dead end", async () => {
    vi.useFakeTimers();
    const disabled = fakeAdapter({
      bootstrap: vi.fn().mockRejectedValue({ code: "event_disabled" }),
    });
    const first = mount(disabled);
    await flush();
    expect(first.root.textContent).toContain("Игра недоступна");
    expect(first.root.textContent).toContain("не проводится");
    buttonByText(first.root, "Обновить").click();
    await flush();
    expect(disabled.bootstrap).toHaveBeenCalledTimes(2);
    first.cleanup();

    const closed = fakeAdapter({
      bootstrap: vi.fn().mockRejectedValue({ code: "draw_closed" }),
      prizes: vi.fn().mockResolvedValue({ list: content.prizes, drawAt: "2027-01-10T18:00:00.000Z", drawn: true, mine: null }),
    });
    const second = mount(closed);
    await flush();
    expect(second.root.textContent).toContain("Игра завершена");
    expect(second.root.textContent).not.toMatch(/итог|розыгрыш|приз/i);
    expect(buttonByText(second.root, "Обновить")).toBeTruthy();
    second.cleanup();
  });

  it("keeps a closed training read-only even with stale active bootstrap", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({
      bootstrap: vi.fn().mockResolvedValue(giftEventTrainingBootstrap),
      send: vi.fn().mockRejectedValue({ code: "draw_closed" }),
    });
    const { root } = mount(adapter);
    await flush();
    buttonByText(root, "Играть").click();
    await flush();
    expect(root.textContent).not.toMatch(/итог|розыгрыш|приз/i);
    buttonByText(root, "Обновить").click();
    await flush();
    expect(root.textContent).toContain("Тренировка завершена");
    expect(root.querySelector(".sphere, .preview, [role=timer]")).toBeNull();
    buttonByText(root, "Рейтинг").click();
    await flush();
    expect(root.textContent).not.toMatch(/Играть|Заверши попытку|приз/i);
    expect(adapter.send).toHaveBeenCalledTimes(1);
  });

  it("switches to read-only when the deadline passes on the open page", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockResolvedValue({
      ...giftEventTrainingBootstrap,
      config: { ...giftEventTrainingBootstrap.config, drawAt: "2026-12-31T12:00:01Z" },
    }) });
    const { root } = mount(adapter);
    await flush();
    const play = buttonByText(root, "Играть");
    await vi.advanceTimersByTimeAsync(1000);
    play.click();
    await flush();
    expect(root.textContent).toContain("Тренировка завершена");
    expect(root.textContent).not.toMatch(/Играть|Нажимай|приз|До конца/i);
    expect(adapter.send).not.toHaveBeenCalled();
  });

  it("explains round_active and refreshes by GET without repeating the start", async () => {
    vi.useFakeTimers();
    const adapter = fakeAdapter({
      bootstrap: vi.fn().mockResolvedValue(giftEventTrainingBootstrap),
      send: vi.fn().mockRejectedValue({ code: "round_active" }),
    });
    const { root } = mount(adapter);
    await flush();
    buttonByText(root, "Играть").click();
    await flush();
    expect(root.textContent).toContain("Дождись окончания текущего раунда");
    expect(root.querySelector("[data-gift-back]")).toBeTruthy();
    buttonByText(root, "Обновить").click();
    await flush();
    expect(adapter.bootstrap).toHaveBeenCalledTimes(2);
    expect(adapter.send).toHaveBeenCalledTimes(1);
    expect(buttonByText(root, "Играть")).toBeTruthy();
  });

  it("waits for the existing round on re-entry, then enables a fresh start", async () => {
    vi.useFakeTimers();
    const game = { ...state.game, attempts: 1, round: {
      seed: 7, started: Date.parse("2026-12-31T11:59:50Z"), date: "2026-12-31", gifts: 18, lastThrow: 0, catches: 0,
    } };
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockResolvedValue({
      ...giftEventTrainingBootstrap, state: { ...state, game },
    }) });
    const { root } = mount(adapter);
    await flush();
    expect(root.textContent).toContain("Дождись окончания текущего раунда");
    expect(root.textContent).not.toContain("Играть");
    await vi.advanceTimersByTimeAsync(20_000);
    buttonByText(root, "Обновить").click();
    await flush();
    expect(buttonByText(root, "Играть")).toBeTruthy();
    expect(adapter.send).not.toHaveBeenCalled();
  });

  it("ignores a second click on «Играть» while roundStart is still in flight", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.stubGlobal("cancelAnimationFrame", undefined);
    const roundState: GameState = {
      ...state,
      game: {
        ...state.game,
        attempts: 1,
        round: { seed: 7, started: 1, date: "2026-12-31", gifts: 20, lastThrow: 0, catches: 0 },
      },
    };
    let resolveRound!: (value: EventResponse) => void;
    const send = vi.fn((event: GameEvent): Promise<EventResponse> => {
      if (event.type === "roundStart") {
        return new Promise<EventResponse>((resolve) => { resolveRound = resolve; });
      }
      return Promise.resolve({ state: roundState, result: result() });
    });
    const adapter = fakeAdapter({ send });
    const { root, cleanup } = mount(adapter);
    await flush();

    const play = buttonByText(root, "Играть");
    play.click();
    await flush(2);
    // The button is disabled while the request is in flight and a second start is ignored.
    expect(play.disabled).toBe(true);
    play.disabled = false;
    play.click();
    play.click();
    await flush(2);
    expect(send.mock.calls.filter(([event]) => event.type === "roundStart")).toHaveLength(1);

    resolveRound({ state: roundState, result: result() });
    await flush(12);
    expect(root.querySelector(".arena .match")).toBeTruthy();
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaving the arena during a round cancels the frame timer and never sends roundFinish", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", undefined);
    vi.stubGlobal("cancelAnimationFrame", undefined);
    const roundState: GameState = {
      ...state,
      game: {
        ...state.game,
        attempts: 1,
        round: { seed: 7, started: 1, date: "2026-12-31", gifts: 20, lastThrow: 0, catches: 0 },
      },
    };
    const send = vi.fn().mockImplementation(async (event: GameEvent) => {
      if (event.type === "roundStart") return { state: roundState, result: result() } satisfies EventResponse;
      return { state: roundState, result: result() } satisfies EventResponse;
    });
    const adapter = fakeAdapter({ send });
    const { root, cleanup } = mount(adapter);
    await flush();

    buttonByText(root, "Играть").click();
    await flush(12);
    expect(root.querySelector(".arena .match")).toBeTruthy();

    // Пользователь уходит из раунда кнопкой «назад» внутри арены.
    root.querySelector<HTMLButtonElement>("[data-gift-back]")!.click();
    cleanup();
    expect(root.innerHTML).toBe("");
    await vi.advanceTimersByTimeAsync(31_000);
    await flush();
    expect(send.mock.calls.map(([event]) => event.type)).not.toContain("roundFinish");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows the eligibility gate with channel and cabinet actions when the game refuses", async () => {
    vi.useFakeTimers();
    const refusal = {
      code: "not_eligible",
      reason: "channel" as const,
      channelUrl: "https://t.me/channel",
      cabinetUrl: "https://cabinet.example",
    };
    const adapter = fakeAdapter({ bootstrap: vi.fn().mockRejectedValue(refusal) });
    const { root, cleanup } = mount(adapter);
    await flush();
    expect(root.textContent).toContain("Участие");
    expect(root.textContent).toContain("Подпишись на канал @d3mvpn");
    expect(root.textContent).toContain("не нужны ни VPN-подписка, ни пробный период");
    buttonByText(root, "Подписаться на канал").click();
    expect(adapter.openUrl).toHaveBeenCalledWith("https://t.me/d3mvpn");
    buttonByText(root, "Открыть кабинет").click();
    expect(adapter.openUrl).toHaveBeenCalledWith("/dashboard");
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });
});
