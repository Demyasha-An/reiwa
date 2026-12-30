import { openExternalUrl } from "@/lib/utils";
import {
  getGiftEventBootstrap,
  getGiftEventLeaderboard,
  getGiftEventPrizes,
  getGiftEventSubscription,
  sendGiftEvent,
} from "@/lib/api-client/gift-event";
import type { GameAdapter } from "./types";

const SHARE_TITLE = "Подари подарок";

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission or an insecure context: try the legacy path below.
  }
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  } catch {
    return false;
  }
}

/**
 * The game screen talks to Reiwa only through this adapter. Every request uses
 * the cabinet's cookie session; there is no token in storage, no Telegram
 * initData and no dev identity.
 */
export function createGiftEventAdapter(): GameAdapter {
  return {
    kind: "reiwa",
    bootstrap: () => getGiftEventBootstrap(),
    send: (event) => sendGiftEvent(event),
    leaderboard: () => getGiftEventLeaderboard(),
    prizes: () => getGiftEventPrizes(),
    subscription: () => getGiftEventSubscription(),
    share(text, url) {
      const share = (navigator as Navigator & {
        share?: (data: { title: string; text: string; url: string }) => Promise<void>;
      }).share;
      if (typeof share === "function") {
        void share.call(navigator, { title: SHARE_TITLE, text, url }).catch(() => {});
        return;
      }
      void copyText(`${text} ${url}`);
    },
    openUrl(url) {
      if (url) openExternalUrl(url);
    },
  };
}
