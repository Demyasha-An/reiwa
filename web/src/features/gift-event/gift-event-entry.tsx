import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ChevronRight, Gift } from "lucide-react";

import { cn } from "@/lib/utils";
import { giftEventStatusQueryOptions, isGiftEventEnabled } from "./queries";

/**
 * The Profile/Settings row for the seasonal gift event.
 *
 * It renders the whole group, heading included, only while the status endpoint
 * answers `{ enabled: true }`. Before the answer and on any failure the group
 * is absent, so there is no dead entry to tap.
 */
export function GiftEventEntry({
  enabled,
  onOpen,
  tint,
}: {
  /** False for a signed-out or blocked account: no status request is made. */
  enabled: boolean;
  onOpen: () => void;
  /** Operator's icon tint, matching the other Profile rows. */
  tint?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const status = useQuery(giftEventStatusQueryOptions(enabled));
  if (!isGiftEventEnabled(status.data)) return null;

  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className="mb-2 px-1 text-[15px] font-semibold text-(--brand-foreground)"
      >
        {t("settings.groups.entertainment")}
      </h2>
      <div className="divide-y divide-(--color-border-soft) overflow-hidden rounded-[var(--radius-card)] border border-(--color-border-soft) bg-(--color-surface)">
        <button
          type="button"
          onClick={onOpen}
          data-gift-event-entry=""
          className="flex w-full items-center gap-3 px-4 py-3 transition-colors hover:bg-(--color-surface-high) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--brand-ink-text) active:bg-(--color-surface-high)"
        >
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              !tint && "bg-fuchsia-500/10 text-fuchsia-300",
            )}
            style={
              tint
                ? {
                    color: tint,
                    backgroundColor: `color-mix(in oklab, ${tint} 12%, transparent)`,
                  }
                : undefined
            }
          >
            <Gift className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 text-left">
            <p className="text-sm font-medium text-[color:var(--brand-foreground)]">
              {t("settings.giftEvent")}
            </p>
            <p className="text-xs text-[color:var(--brand-muted-foreground)]">
              {t("settings.giftEventSub")}
            </p>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[color:var(--brand-muted-foreground)]"
            aria-hidden="true"
          />
        </button>
      </div>
    </section>
  );
}
