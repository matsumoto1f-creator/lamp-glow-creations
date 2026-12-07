// Files loaded from Stevie's "Lamp" Google Sheet on 2026-11-25 (utm.source = "sheet_import"). They
// are Lamp's existing deals, not merchants who used a link or the website, so the portal never
// calls them a "quick application" and never emails them "to finish" one (that email says the
// merchant checked their options on getlamp.app, which isn't true for them).

export const SHEET_IMPORT = "sheet_import";

export function isSheetImport(utm: unknown): boolean {
  return (
    !!utm && typeof utm === "object" && (utm as Record<string, unknown>)["source"] === SHEET_IMPORT
  );
}
