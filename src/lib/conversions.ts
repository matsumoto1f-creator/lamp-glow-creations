// Conversion events for ads and analytics tools added later. conversion() sends only an event
// name and a plain label (never a name, phone, email, SSN or any form answer) to
// window.dataLayer and as a "lamp:conversion" DOM event. Nothing leaves the browser today: no ad
// pixel is installed. Lamp's own counts (page views, application steps, Offer Check actions) are
// separate and unchanged: src/lib/track.ts.
//
// Adding a pixel later: listen for "lamp:conversion" (or read window.dataLayer) in that pixel's
// own loader, load it on the marketing pages only (the rule in src/lib/metricool.ts), and check
// it against the vault page "Lamp Legal & Compliance" first: a pixel on pages that collect SSNs
// and bank statements invites wiretap claims.

export type ConversionEvent =
  | "apply_click" // a "Check my options" button was pressed
  | "offer_check_started" // the application's contact step was saved
  | "offer_check_submitted"; // the application was signed and sent

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

export function conversion(event: ConversionEvent, props: { from?: string; form?: string } = {}) {
  if (typeof window === "undefined") return;
  try {
    (window.dataLayer ??= []).push({ event, ...props });
    window.dispatchEvent(new CustomEvent("lamp:conversion", { detail: { event, ...props } }));
  } catch {
    // never breaks the page
  }
}
