// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  status: vi.fn(),
  bootstrap: vi.fn(),
  send: vi.fn(),
  leaderboard: vi.fn(),
  prizes: vi.fn(),
  subscription: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));
vi.mock("@/lib/api-client/gift-event", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client/gift-event")>()),
  getGiftEventStatus: api.status,
  getGiftEventBootstrap: api.bootstrap,
  sendGiftEvent: api.send,
  getGiftEventLeaderboard: api.leaderboard,
  getGiftEventPrizes: api.prizes,
  getGiftEventSubscription: api.subscription,
}));

import GiftEventPage from "@/features/gift-event/gift-event-page";
import { giftEventBootstrap, giftEventResult, giftEventState } from "./support/gift-event-fixture";

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let client: QueryClient | null = null;

async function settle(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await act(async () => {
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function show(path = "/gift-event") {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root!.render(
      <QueryClientProvider client={client!}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/gift-event" element={<GiftEventPage />} />
            <Route path="/settings" element={<p>PROFILE PLACEHOLDER</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await settle();
  return container;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const mock of Object.values(api)) mock.mockReset();
  api.bootstrap.mockResolvedValue(giftEventBootstrap);
  api.send.mockResolvedValue({ state: giftEventState, result: giftEventResult() });
  api.leaderboard.mockResolvedValue({ top: [], me: null, total: 0 });
  api.prizes.mockResolvedValue({ list: [], drawAt: "2027-01-10T18:00:00.000Z", drawn: false, mine: null });
  api.subscription.mockResolvedValue({ status: "disabled" });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  client?.clear();
  root = null;
  container = null;
  client = null;
  api.status.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("native /gift-event screen", () => {
  it("does not show the game when the status switch is off", async () => {
    api.status.mockResolvedValue({ enabled: false });
    const view = await show();
    expect(view.textContent).toContain("giftEvent.disabledTitle");
    expect(view.textContent).toContain("giftEvent.disabled");
    expect(view.querySelector("[data-gift-event-host]")).toBeNull();
    expect(view.querySelector("iframe")).toBeNull();
    expect(api.bootstrap).not.toHaveBeenCalled();
  });

  it("mounts the game in a shadow root with inlined CSS and navigates back to the profile", async () => {
    api.status.mockResolvedValue({ enabled: true });
    const view = await show();
    const host = view.querySelector<HTMLElement>("[data-gift-event-host]");
    expect(host).toBeTruthy();
    const shadow = host!.shadowRoot;
    expect(shadow).toBeTruthy();
    // The shadow carries its own inlined stylesheet; its content is pinned in
    // gift-event-css.test.ts (Vitest does not evaluate ?inline CSS strings).
    // Fonts come from document CSS (gift-event-font.css), not from here, and
    // the game's styles never become document-level rules. No iframe either.
    expect(shadow!.querySelectorAll("style")).toHaveLength(1);
    expect(shadow!.querySelector("link")).toBeNull();
    expect(shadow!.querySelector("iframe")).toBeNull();
    expect(document.querySelector(".gift-viewport")).toBeNull();
    expect(view.querySelector("iframe")).toBeNull();

    expect(api.status).toHaveBeenCalledTimes(1);
    expect(api.bootstrap).toHaveBeenCalledTimes(1);
    expect(shadow!.querySelector(".gift-viewport")?.getAttribute("lang")).toBe("ru");
    expect(shadow!.textContent).toContain("Волшебный шар");
    expect(shadow!.textContent).toContain("Подари подарок");

    const back = shadow!.querySelector<HTMLButtonElement>("[data-gift-back]");
    expect(back?.getAttribute("aria-label")).toBe("giftEvent.back");
    await act(async () => {
      back!.click();
    });
    await settle();
    expect(view.textContent).toContain("PROFILE PLACEHOLDER");
    expect(view.querySelector("[data-gift-event-host]")).toBeNull();
    expect(shadow!.childElementCount).toBe(0);
  });

  it("keeps the route closed on a status failure and opens after a successful retry", async () => {
    api.status.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ enabled: true });
    const view = await show();
    expect(view.textContent).toContain("giftEvent.loadError");
    expect(view.querySelector("[data-gift-event-host]")).toBeNull();
    expect(api.bootstrap).not.toHaveBeenCalled();

    const retry = [...view.querySelectorAll("button")].find((b) => b.textContent === "giftEvent.retry");
    expect(retry).toBeTruthy();
    await act(async () => {
      retry!.click();
    });
    await settle();
    expect(view.querySelector("[data-gift-event-host]")?.shadowRoot?.textContent).toContain("Подари подарок");
    expect(api.bootstrap).toHaveBeenCalledTimes(1);
  });
});
