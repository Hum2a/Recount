/**
 * Pure URL helpers for the popup "current tab" summary, extracted from
 * popup.js so they can be unit-tested without a browser.
 */

/** @param {{ url?: string, pendingUrl?: string } | null | undefined} tab */
export function tabUrlForPopup(tab) {
  if (!tab) return null;
  return tab.pendingUrl || tab.url || null;
}

/** @param {string | null | undefined} url */
export function shouldSkipUrlPopup(url) {
  if (!url) return true;
  if (url.startsWith("chrome://") || url.startsWith("chrome-extension://") || url.startsWith("about:")) return true;
  try {
    const u = new URL(url);
    return u.protocol !== "http:" && u.protocol !== "https:";
  } catch {
    return true;
  }
}

/** @param {string} url */
export function domainFromUrlPopup(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, "") || null;
  } catch {
    return null;
  }
}

/**
 * @param {string | null | undefined} hostname
 * @param {string[]} blocked
 */
export function isBlockedPopup(hostname, blocked) {
  const h = (hostname || "").toLowerCase();
  return blocked.some((b) => h === b || h.endsWith(`.${b}`));
}
