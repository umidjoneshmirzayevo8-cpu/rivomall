/**
 * Privacy-safe UTM Advertising Attribution & Visitor Tracking helper.
 * Persists campaign parameters in both a 30-day cookie and localStorage so
 * attribution survives navigation, refreshes, login, and delayed checkout.
 */

export interface UtmAttribution {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  ad_visitor_id: string;
  ad_first_visit_at: string;
}

const UTM_COOKIE_KEY = "rivomall_utm";
const UTM_STORAGE_KEY = "rivomall_utm_attribution";
const VISITOR_KEY = "rivomall_ad_visitor_id";
const SESSION_KEY = "rivomall_ad_session_key";
const SENT_PREFIX = "rivomall_utm_sent:";
const COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(
    value
  )}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

export function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "";
  try {
    let vid = localStorage.getItem(VISITOR_KEY) || readCookie(VISITOR_KEY) || "";
    if (!vid) {
      vid = generateId();
    }
    localStorage.setItem(VISITOR_KEY, vid);
    writeCookie(VISITOR_KEY, vid, 365 * 24 * 60 * 60);
    return vid;
  } catch {
    return generateId();
  }
}

export function getOrCreateSessionKey(): string {
  if (typeof window === "undefined") return "";
  try {
    let skey = sessionStorage.getItem(SESSION_KEY) || "";
    if (!skey) {
      skey = generateId();
      sessionStorage.setItem(SESSION_KEY, skey);
    }
    return skey;
  } catch {
    return generateId();
  }
}

export function getStoredUtmAttribution(): UtmAttribution | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      localStorage.getItem(UTM_STORAGE_KEY) || readCookie(UTM_COOKIE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UtmAttribution>;
    if (!parsed?.utm_source || !parsed?.utm_campaign) return null;
    return {
      utm_source: String(parsed.utm_source),
      utm_medium: String(parsed.utm_medium || ""),
      utm_campaign: String(parsed.utm_campaign),
      utm_content: String(parsed.utm_content || ""),
      utm_term: String(parsed.utm_term || ""),
      ad_visitor_id: String(parsed.ad_visitor_id || getOrCreateVisitorId()),
      ad_first_visit_at: String(
        parsed.ad_first_visit_at || new Date().toISOString()
      ),
    };
  } catch {
    return null;
  }
}

export function saveUtmAttribution(attr: UtmAttribution): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(attr);
    localStorage.setItem(UTM_STORAGE_KEY, serialized);
    writeCookie(UTM_COOKIE_KEY, serialized, COOKIE_MAX_AGE_SECONDS);
  } catch {
    // Ignore storage errors (private browsing, quota)
  }
}

export function captureUtmFromUrl(): {
  attribution: UtmAttribution;
  sessionKey: string;
  shouldTrack: boolean;
} | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const utmSource = (params.get("utm_source") || "").trim().toLowerCase();
  const utmCampaign = (params.get("utm_campaign") || "").trim().toLowerCase();

  if (!utmSource && !utmCampaign) return null;

  const utmMedium = (params.get("utm_medium") || "").trim().toLowerCase();
  const utmContent = (params.get("utm_content") || "").trim();
  const utmTerm = (params.get("utm_term") || "").trim();

  const visitorId = getOrCreateVisitorId();
  const sessionKey = getOrCreateSessionKey();
  const existing = getStoredUtmAttribution();

  const sameCampaign =
    existing &&
    existing.utm_source === (utmSource || "unknown") &&
    existing.utm_campaign === (utmCampaign || "unknown") &&
    existing.utm_content === utmContent;

  const attribution: UtmAttribution = {
    utm_source: utmSource || "unknown",
    utm_medium: utmMedium,
    utm_campaign: utmCampaign || "unknown",
    utm_content: utmContent,
    utm_term: utmTerm,
    ad_visitor_id: visitorId,
    ad_first_visit_at: sameCampaign
      ? existing.ad_first_visit_at
      : new Date().toISOString(),
  };

  saveUtmAttribution(attribution);

  const sentFlagKey = `${SENT_PREFIX}${sessionKey}:${attribution.utm_source}:${attribution.utm_campaign}:${attribution.utm_content}`;
  let alreadySent = false;
  try {
    alreadySent = sessionStorage.getItem(sentFlagKey) === "1";
    if (!alreadySent) {
      sessionStorage.setItem(sentFlagKey, "1");
    }
  } catch {
    alreadySent = false;
  }

  return { attribution, sessionKey, shouldTrack: !alreadySent };
}
