import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { giftRef } from "./links";
import { useTranslation } from "react-i18next";
import { Gift, LoaderCircle, Sparkles } from "lucide-react";

import { BackButton } from "@/components/ui/back-button";
import { useSafeBack } from "@/hooks/use-safe-back";
import { createGiftEventAdapter } from "./adapter";
// Document-level @font-face for the shadow game ("Gift Event Medeo").
import "./gift-event-font.css";
import {
  GIFT_EVENT_BACK_FALLBACK,
  giftEventStatusQueryOptions,
  isGiftEventEnabled,
} from "./queries";
import { mountGiftEvent } from "./ui/mount";
import { giftEventCss } from "./ui/styles";

/**
 * `/gift-event` — the Russian-language holiday game, embedded as a native
 * Reiwa screen. The game UI and all drawing live in a shadow root with the
 * stylesheet inlined, so no rule (or Tailwind preflight) leaks either way.
 */
export default function GiftEventPage() {
  const { t } = useTranslation();
  const goBack = useSafeBack(GIFT_EVENT_BACK_FALLBACK);
  const status = useQuery({
    ...giftEventStatusQueryOptions(),
    gcTime: 0,
    // A deep link must check the switch every time, not trust yesterday's entry.
    refetchOnMount: "always",
  });

  if (status.isPending) {
    return (
      <StatusScreen>
        <div className="grid size-16 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-[#d7adff] shadow-[0_0_50px_rgba(168,85,247,0.35)]">
          <Gift className="size-7" aria-hidden="true" />
        </div>
        <LoaderCircle className="size-6 motion-safe:animate-spin" aria-hidden="true" />
        <p role="status" className="text-sm text-white/65">
          {t("giftEvent.loading")}
        </p>
      </StatusScreen>
    );
  }

  if (status.isError) {
    return (
      <StatusScreen>
        <div className="grid size-16 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-[#d7adff] shadow-[0_0_50px_rgba(168,85,247,0.35)]">
          <Gift className="size-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {t("giftEvent.unavailableTitle")}
        </h1>
        <p role="alert" className="max-w-sm text-sm leading-relaxed text-white/65">
          {t("giftEvent.loadError")}
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => void status.refetch()}
            className="min-h-11 rounded-full bg-gradient-to-r from-[#c38dff] to-[#a855f7] px-5 text-sm font-semibold text-[#0a0a0a] shadow-[0_8px_28px_rgba(168,85,247,0.3)] motion-safe:transition-transform motion-safe:active:scale-[0.97]"
          >
            {t("giftEvent.retry")}
          </button>
          <button
            type="button"
            onClick={goBack}
            className="min-h-11 rounded-full border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-white motion-safe:transition-colors hover:bg-white/10"
          >
            {t("giftEvent.back")}
          </button>
        </div>
      </StatusScreen>
    );
  }

  if (!isGiftEventEnabled(status.data)) {
    return (
      <StatusScreen>
        <div className="grid size-16 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-[#d7adff] shadow-[0_0_50px_rgba(168,85,247,0.35)]">
          <Sparkles className="size-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {t("giftEvent.disabledTitle")}
        </h1>
        <p role="status" className="max-w-sm text-sm leading-relaxed text-white/65">
          {t("giftEvent.disabled")}
        </p>
        <button
          type="button"
          onClick={goBack}
          className="mt-1 min-h-11 rounded-full border border-white/15 bg-white/[0.06] px-5 text-sm font-medium text-white motion-safe:transition-colors hover:bg-white/10"
        >
          {t("giftEvent.backToProfile")}
        </button>
      </StatusScreen>
    );
  }

  return (
    <GiftEventStage
      onBack={goBack}
      backLabel={t("giftEvent.back")}
      regionLabel={t("giftEvent.title")}
    />
  );
}

function GiftEventStage({
  onBack,
  backLabel,
  regionLabel,
}: {
  onBack: () => void;
  backLabel: string;
  regionLabel: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { search } = useLocation();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    shadow.replaceChildren();

    const style = document.createElement("style");
    style.textContent = giftEventCss;
    const root = document.createElement("div");
    root.className = "gift-viewport";
    root.lang = "ru";
    root.dataset.giftRoot = "";
    shadow.append(style, root);

    const dispose = mountGiftEvent(root, createGiftEventAdapter(giftRef(search)), { onBack, backLabel });
    return () => {
      dispose();
      shadow.replaceChildren();
    };
  }, [onBack, backLabel, search]);

  return (
    <div
      ref={hostRef}
      data-gift-event-host=""
      role="region"
      aria-label={regionLabel}
      className="gift-event-host block h-dvh w-full overflow-hidden bg-[#0a0812]"
    />
  );
}

function StatusScreen({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div
      className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-[#0a0812] px-6 text-center text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_28%,rgba(94,45,148,0.72),transparent_64%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(circle,rgba(255,255,255,0.75)_1px,transparent_1.4px)] [background-size:83px_51px]" />
      <BackButton
        fallback={GIFT_EVENT_BACK_FALLBACK}
        label={t("giftEvent.back")}
        className="absolute top-[calc(env(safe-area-inset-top)+14px)] left-4 z-10"
      />
      <div className="relative grid min-w-0 justify-items-center gap-4">{children}</div>
    </div>
  );
}
