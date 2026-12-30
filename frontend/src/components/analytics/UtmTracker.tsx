"use client";

import { useEffect } from "react";
import { apiRequest } from "@/lib/api";
import { captureUtmFromUrl, saveUtmAttribution } from "@/lib/utm";

/**
 * Lightweight, non-blocking UTM tracker mounted in RootLayout.
 * Captures UTM parameters from URL, stores them in cookie/localStorage,
 * and sends a single deduplicated visit event per session & campaign.
 */
export function UtmTracker() {
  useEffect(() => {
    const captured = captureUtmFromUrl();
    if (!captured || !captured.shouldTrack) return;

    const { attribution, sessionKey } = captured;
    apiRequest<{ recorded: boolean; first_visit_at?: string }>(
      "/orders/track-visit/",
      {
        method: "POST",
        auth: false,
        body: {
          visitor_id: attribution.ad_visitor_id,
          session_key: sessionKey,
          utm_source: attribution.utm_source,
          utm_medium: attribution.utm_medium,
          utm_campaign: attribution.utm_campaign,
          utm_content: attribution.utm_content,
          utm_term: attribution.utm_term,
          landing_path: window.location.pathname.slice(0, 255),
          referrer: (document.referrer || "").slice(0, 500),
        },
      }
    )
      .then((res) => {
        if (res?.first_visit_at) {
          saveUtmAttribution({
            ...attribution,
            ad_first_visit_at: res.first_visit_at,
          });
        }
      })
      .catch(() => {
        // Never disrupt user browsing if tracking request fails
      });
  }, []);

  return null;
}
