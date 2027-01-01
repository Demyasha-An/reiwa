// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BottomNav } from "@/components/layout/bottom-nav";
import { SideNav } from "@/components/layout/side-nav";
import { GiftEventEntry } from "@/features/gift-event/gift-event-entry";
import { GIFT_EVENT_STATUS_QUERY_KEY } from "@/features/gift-event/queries";
import { ru } from "@/i18n/ru";
import { en } from "@/i18n/en";

const state = vi.hoisted(() => ({
  status: vi.fn(),
  blocked: false,
  mode: "classic",
  language: "ru",
}));
vi.mock("@/lib/api-client/gift-event", () => ({ getGiftEventStatus: state.status }));
vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({ session: { id: "player", isBlocked: state.blocked } }),
}));
vi.mock("@/hooks/use-partner-status", () => ({ usePartnerStatus: () => ({ status: { isActive: false } }) }));
vi.mock("@/hooks/use-support-unread", () => ({ useSupportUnread: () => 3 }));
vi.mock("@/features/auth/use-sign-out", () => ({ useSignOut: () => ({}) }));
vi.mock("@/components/layout/profile-avatar", () => ({ ProfileNavIcon: () => <svg /> }));
vi.mock("@/lib/branding-provider", () => ({
  useBranding: () => ({
    branding: {
      navMode: state.mode,
      navGap: 16,
      navItems: ["plans", "settings", "support", "subscriptions", "devices"].map(id => ({ id, visible: true })),
    },
  }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key === "bottomNav.giftEvent"
      ? (state.language === "ru" ? ru : en).bottomNav.giftEvent : key,
  }),
}));

let client: QueryClient;
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  client = new QueryClient();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  state.status.mockReset();
  state.blocked = false;
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
  host.remove();
  vi.unstubAllGlobals();
});

async function renderNav() {
  await act(async () => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/dashboard"]}>
        <BottomNav />
        <SideNav />
        <GiftEventEntry enabled={!state.blocked} onOpen={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  ));
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}

it.each([["classic", "ru", "Игра"], ["dynamic", "en", "Game"]])(
  "keeps all configured destinations and one game link per nav in %s mode (%s)",
  async (mode, language, label) => {
    state.mode = mode;
    state.language = language;
    state.status.mockResolvedValue({ enabled: true });
    await renderNav();
    expect(state.status).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[data-gift-event-entry]")).toBeTruthy();
    expect(host.querySelectorAll("nav")).toHaveLength(2);
    for (const nav of host.querySelectorAll("nav")) {
      expect([...nav.querySelectorAll("a")].map(link => link.pathname)).toEqual([
        "/plans", "/gift-event", "/settings", "/support", "/dashboard", "/subscription/devices",
      ]);
      const link = nav.querySelector<HTMLAnchorElement>('a[href="/gift-event"]')!;
      expect(link.querySelector("svg.lucide-gift")).toBeTruthy();
      expect(link.getAttribute("aria-label") ?? link.textContent).toBe(label);
      act(() => link.click());
      expect(link.getAttribute("aria-current")).toBe("page");
    }
    state.status.mockRejectedValue(new Error("offline"));
    await act(async () => { await client.invalidateQueries({ queryKey: GIFT_EVENT_STATUS_QUERY_KEY }); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(host.querySelector('a[href="/gift-event"], [data-gift-event-entry]')).toBeNull();
  },
);

it("hides the game while pending, disabled or blocked with a cached positive status", async () => {
  let resolve!: (value: { enabled: boolean }) => void;
  state.status.mockReturnValue(new Promise(done => { resolve = done; }));
  await renderNav();
  expect(host.querySelector('a[href="/gift-event"]')).toBeNull();
  await act(async () => { resolve({ enabled: false }); });
  await renderNav();
  expect(host.querySelector('a[href="/gift-event"]')).toBeNull();
  state.blocked = true;
  client.setQueryData(GIFT_EVENT_STATUS_QUERY_KEY, { enabled: true });
  await renderNav();
  expect(host.querySelector('a[href="/gift-event"], [data-gift-event-entry]')).toBeNull();
  expect(state.status).toHaveBeenCalledTimes(1);
});
