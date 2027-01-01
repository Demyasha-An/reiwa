export const CHANNEL = "https://t.me/d3mvpn";
export const CABINET = "/dashboard";
const INVITE = "https://reiwa.d3mshop.site/gift-event?ref=";
const KEY = "gift-event:pending-ref";

export function validGiftRef(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

export function safeInvite(value: string) {
  return value?.startsWith(INVITE) && validGiftRef(value.slice(INVITE.length)) ? value : "";
}

// `next` carries the original URL through the normal sign-in flow. Preserve
// just the invitation in this tab if an auth step loses the destination.
export function giftRef(search: string) {
  const refs = new URLSearchParams(search).getAll("ref");
  if (refs.length) return refs.length === 1 && validGiftRef(refs[0]) ? refs[0] : undefined;
  try {
    const saved = sessionStorage.getItem(KEY);
    if (validGiftRef(saved)) return saved;
  } catch { /* Storage is optional in private webviews. */ }
  return undefined;
}

export function rememberGiftRef(search: string) {
  if (!new URLSearchParams(search).has("ref")) return;
  const ref = giftRef(search);
  try {
    if (ref) sessionStorage.setItem(KEY, ref);
    else sessionStorage.removeItem(KEY);
  } catch { /* The original URL still works. */ }
}

export function consumeGiftRef(ref: string) {
  try {
    if (sessionStorage.getItem(KEY) === ref) sessionStorage.removeItem(KEY);
  } catch { /* Nothing persisted. */ }
}
