// deno test --node-modules-dir=none tests/docusign-signature.test.ts
// Stevie (2026-12-14): "do it exactly how DocuSign does its format". Asad (2026-12-15) picked the
// DocuSign look: on page 1 a blue bracket with "Signed by:", the signer's name in a script face
// on the line and a signature ID under it. What the signer drew is kept on the signature record
// page with the same ID. Without the script face the drawing goes on the line as before.
// The builder imports through "@/", which deno can't resolve, so these read the source as text;
// the rendered page was checked by eye with made-up names (PR description).
import { assert, assertEquals } from "jsr:@std/assert@1";
import pdf from "../src/lib/application-pdf.ts" with { type: "text" };
import ofl from "../public/fonts/DancingScript-OFL.txt" with { type: "text" };

const fn = (name: string) => {
  const at = pdf.indexOf(`function ${name}(`);
  assert(at >= 0, `${name} exists`);
  const next = pdf.indexOf("\nfunction ", at + 10);
  const nextAsync = pdf.indexOf("\nasync function ", at + 10);
  const nextExport = pdf.indexOf("\nexport ", at + 10);
  const ends = [next, nextAsync, nextExport].filter((n) => n > 0);
  return pdf.slice(at, ends.length ? Math.min(...ends) : undefined);
};

Deno.test("the script face ships with its license and is fetched with the others", () => {
  assert(pdf.includes('script: "/fonts/DancingScript-Regular.ttf"'));
  assert(ofl.includes("SIL Open Font License, Version 1.1"));
  assert(ofl.includes("Dancing Script"));
  const bytes = fn("applicationPdfBytes");
  assert(bytes.includes("fetch(PDF_FONT_URLS.script)"), "the script face is fetched");
  assert(/script\?\.ok \? \{ script:/.test(bytes), "a failed fetch leaves it out, not the PDF");
});

Deno.test("page 1 draws the DocuSign block: bracket, Signed by:, name, ID", () => {
  const block = fn("drawSignedBy");
  assert(block.includes('"Signed by:"'));
  assertEquals(
    (block.match(/page\.drawLine\(/g) ?? []).length,
    3,
    "bracket: one upright, two ticks",
  );
  assert(block.includes("font: fonts.script"), "the name is in the script face");
  assert(block.includes("page.drawText(id,"), "the ID prints under the line");
});

Deno.test("the signature ID is a SHA-256 of who, when, where and which consent", () => {
  const id = pdf.slice(pdf.indexOf("export async function signatureId"));
  assert(id.includes('crypto.subtle.digest("SHA-256"'));
  for (const part of ["a.signedAt", 'a.ip ?? ""', 'a.consentVersion ?? ""', "owner"]) {
    assert(id.slice(0, 600).includes(part), `the ID covers ${part}`);
  }
  assert(id.slice(0, 700).includes("hash.slice(0, 8)"), "16 hex digits");
});

Deno.test("the script block wins; the drawing and the /s/ line stay as fallbacks", () => {
  const build = pdf.slice(pdf.indexOf("export async function buildApplicationPdf"));
  const a = build.indexOf("drawSignedBy(page, box, name, id");
  const b = build.indexOf("drawSignature(page, box, sig)");
  const c = build.indexOf("(signed electronically)");
  assert(a > 0 && b > a && c > b, "script name, then the drawing, then the typed line");
  assert(build.includes("canWrite(script, name)"), "a name the face can't spell uses the drawing");
});

Deno.test("the record keeps the drawing and the same ID", () => {
  const rec = fn("signatureRecord");
  assert(rec.includes('label: "Signature ID"'));
  assert(rec.includes('"SIGNATURE AS DRAWN"'));
  assert(rec.includes("s.page.drawImage(img"));
  assert(pdf.includes("addSchedulePages(doc, { regular: font, bold }, clean, values, marks)"));
});
