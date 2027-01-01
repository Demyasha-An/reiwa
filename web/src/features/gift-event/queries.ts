import { queryOptions, useQuery } from "@tanstack/react-query";
import { getGiftEventStatus } from "@/lib/api-client/gift-event";

export const GIFT_EVENT_ROUTE = "/gift-event";
export const GIFT_EVENT_BACK_FALLBACK = "/settings";
export const GIFT_EVENT_STATUS_QUERY_KEY = ["gift-event", "status"] as const;

/**
 * The single switch that decides whether the event is visible. Both the entry
 * row in Profile/Settings and the deep-linked screen read this same query, so
 * they can never disagree about whether the game is on.
 */
export function giftEventStatusQueryOptions(enabled = true) {
  return queryOptions({
    queryKey: GIFT_EVENT_STATUS_QUERY_KEY,
    queryFn: ({ signal }) => getGiftEventStatus({ signal }),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

export function isGiftEventEnabled(status: { enabled?: unknown } | null | undefined): boolean {
  return status?.enabled === true;
}

/** A disabled observer or a failed refetch may still carry an old positive result. */
export function useGiftEventAvailable(enabled: boolean) {
  const status = useQuery(giftEventStatusQueryOptions(enabled));
  return enabled && status.isSuccess && isGiftEventEnabled(status.data);
}
