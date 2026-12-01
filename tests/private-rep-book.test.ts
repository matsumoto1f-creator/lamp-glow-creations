// deno test --node-modules-dir=none tests/private-rep-book.test.ts
//
// 2026-12-01, Asad: "make sure stevie can only see leads that arent assigned to me" (leads only,
// from every other admin). The rule itself was run twice on a scratch Postgres: Asad sees all,
// Stevie sees everything but Asad's, Zeus only his own, a merchant unchanged, and Stevie can't edit
// or delete Asad's leads. These hold the migration's shape so a later edit can't quietly widen it.
import { assert, assertEquals } from "jsr:@std/assert@1";
import sql from "../supabase/migrations/20261201120000_private_rep_book.sql" with { type: "text" };

Deno.test("private book: on the four lead tables, and not on files", () => {
  assert(sql.includes("array['engine_leads', 'leads', 'application_invites', 'calendar_items']"));
  for (const files of ["applications", "documents", "offers", "application_details"])
    assert(!new RegExp(`'${files}'`).test(sql), files);
});

Deno.test("private book: restrictive, so it can only take rows away", () => {
  assertEquals(sql.match(/as restrictive for (select|update|delete)/g)?.length, 3);
  assert(!/as permissive/.test(sql));
  assert(!/for insert/.test(sql));
});

Deno.test("private book: hides only from other staff, never from the rep or a merchant", () => {
  assert(sql.includes("and public.is_staff()"));
  assert(sql.includes("r.user_id is distinct from auth.uid()"));
  assert(sql.includes("select _rep is not null"));
});

Deno.test("private book: the function can't be called by visitors", () => {
  assert(sql.includes("revoke all on function public.rep_book_hidden(text) from public, anon;"));
  assert(sql.includes("security definer\nset search_path = public"));
});

Deno.test("private book: on for Asad only, and safe to run twice", () => {
  assert(sql.includes("update public.reps set private_book = true where slug = 'asad';"));
  assert(sql.includes("add column if not exists private_book boolean not null default false"));
  assertEquals((sql.match(/drop policy if exists/g) ?? []).length, 3);
});
