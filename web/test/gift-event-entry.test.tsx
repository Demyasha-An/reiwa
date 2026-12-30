// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ status: vi.fn() }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "ru" } }),
}));
vi.mock("@/lib/api-client/gift-event", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client/gift-event")>()),
  getGiftEventStatus: api.status,
}));

import { GiftEventEntry } from "@/features/gift-event/gift-event-entry";

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let client: QueryClient | null = null;

async function settle() {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function show(enabled = true) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient();
  const onOpen = vi.fn();
  await act(async () => {
    root!.render(
      <QueryClientProvider client={client!}>
        <GiftEventEntry enabled={enabled} onOpen={onOpen} />
      </QueryClientProvider>,
    );
  });
  await settle();
  return { container, onOpen };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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

it("shows the profile row and opens the game only when the status is enabled", async () => {
  api.status.mockResolvedValue({ enabled: true });
  const view = await show();
  expect(view.container.querySelector("[data-gift-event-entry]")).toBeTruthy();
  expect(view.container.textContent).toContain("settings.groups.entertainment");
  expect(view.container.textContent).toContain("settings.giftEvent");
  expect(view.container.textContent).toContain("settings.giftEventSub");
  expect(api.status).toHaveBeenCalledTimes(1);

  act(() => view.container.querySelector<HTMLButtonElement>("[data-gift-event-entry]")!.click());
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it("renders no group and no dead entry while disabled, loading or failing", async () => {
  api.status.mockResolvedValueOnce({ enabled: false });
  const disabled = await show();
  expect(disabled.container.textContent).toBe("");
  expect(disabled.container.querySelector("button")).toBeNull();

  let resolveStatus!: (value: { enabled: boolean }) => void;
  api.status.mockReturnValueOnce(new Promise((resolve) => { resolveStatus = resolve; }));
  act(() => root!.unmount());
  container?.remove();
  client?.clear();
  const loading = await show();
  expect(loading.container.textContent).toBe("");
  act(() => resolveStatus({ enabled: true }));
  await settle();
  expect(loading.container.querySelector("[data-gift-event-entry]")).toBeTruthy();
});

it("hides the row after an error and never requests status for a blocked account", async () => {
  api.status.mockRejectedValueOnce(new Error("offline"));
  const failed = await show();
  expect(failed.container.textContent).toBe("");

  api.status.mockClear();
  act(() => root!.unmount());
  container?.remove();
  client?.clear();
  const blocked = await show(false);
  expect(blocked.container.textContent).toBe("");
  expect(api.status).not.toHaveBeenCalled();
});
