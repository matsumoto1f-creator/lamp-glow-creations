// deno test --node-modules-dir=none tests/talked-to.test.ts
//
// Asad, 2026-12-07: "We need to be able to clearly see who we've talked to, not just have
// everything get lost in the automated stuff if we had real conversations", and "I need to know
// what states I'm calling because none of the ones showing up here are open at this time on the
// east coast". Also: the deals loaded from Stevie's sheet on 11-25 read as "quick applications"
// and could be sent the finish email, which says they checked their options on getlamp.app.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { localTime, openWord, STATE_ZONE, zoneOf } from "../src/lib/local-time.ts";
import { conversationInsert, OUTCOMES, sourceLine } from "../src/lib/conversations.ts";
import { isSheetImport } from "../src/lib/sheet-import.ts";
import migration from "../supabase/migrations/20261207120000_conversations.sql" with { type: "text" };
import server from "../src/lib/application-links.server.ts" with { type: "text" };
import sendPanel from "../src/components/staff/send-applications.tsx" with { type: "text" };
import leads from "../src/components/staff/engine-leads.tsx" with { type: "text" };
import cameIn from "../src/components/staff/came-in.tsx" with { type: "text" };
import fileView from "../src/components/staff/file-view.tsx" with { type: "text" };
import staff from "../src/routes/staff.tsx" with { type: "text" };

// Monday 2026-12-07, 8:50 in New York (13:50 UTC): Asad's screenshot
const MON_850_ET = new Date("2026-12-07T13:50:00Z");

Deno.test("local time: 8:50 in New York is 6:50 in Colorado and 7:50 in Texas, none open", () => {
  const co = localTime("CO", MON_850_ET)!;
  const tx = localTime("tx", MON_850_ET)!;
  const ny = localTime("NY", MON_850_ET)!;
  assert(co.label.startsWith("6:50 AM"), co.label);
  assert(tx.label.startsWith("7:50 AM"), tx.label);
  assert(ny.label.startsWith("8:50 AM"), ny.label);
  for (const t of [co, tx, ny]) assert(!t.open);
  assertEquals(openWord(co), "Opens in 2 h 10 m");
  assertEquals(openWord(ny), "Opens in 10 m");
});

Deno.test("local time: open is weekdays 9 to 5 on their own clock", () => {
  const at = (iso: string, st: string) => localTime(st, new Date(iso))!;
  assert(at("2026-12-07T14:00:00Z", "NY").open); // 9:00 ET
  assert(!at("2026-12-07T22:00:00Z", "NY").open); // 17:00 ET, closed
  assert(at("2026-12-07T22:00:00Z", "CA").open); // 14:00 PT
  assert(!at("2026-12-05T17:00:00Z", "NY").open); // Saturday noon
  assertEquals(openWord(at("2026-12-05T17:00:00Z", "NY")), "Closed");
  assert(at("2026-12-05T17:00:00Z", "NY").label.startsWith("Sat "));
  // Arizona keeps standard time all year: 7:00 AM there at 14:00 UTC in July
  assert(at("2026-07-06T14:00:00Z", "AZ").label.startsWith("7:00 AM"));
});

Deno.test("local time: every state and DC has a zone; unknown states show nothing", () => {
  assertEquals(Object.keys(STATE_ZONE).length, 52); // 50 states, DC and Puerto Rico
  assertEquals(zoneOf(" nj "), "America/New_York");
  assertEquals(localTime("", MON_850_ET), null);
  assertEquals(localTime("XX", MON_850_ET), null);
});

Deno.test("engine leads: each row shows their time, and Open now filters on it", () => {
  assert(leads.includes("<TheirTime state={r.state} now={now} />"));
  assert(leads.includes("byKind.filter((r) => localTime(r.state, now)?.open === true)"));
  assert(leads.includes("data-open-now"));
});

Deno.test("conversation insert: only what the rep typed; the database stamps who and when", () => {
  const row = conversationInsert({
    leadId: 7,
    spokeWith: "owner",
    personName: "  Tess  ",
    outcome: "callback",
    note: " wants 50k ",
    callbackOn: "2026-12-09",
  });
  assertEquals(row, {
    engine_lead_id: 7,
    spoke_with: "owner",
    person_name: "Tess",
    outcome: "callback",
    note: "wants 50k",
    callback_on: "2026-12-09",
    source: "logged",
  });
  // a callback date only goes with Call back
  assertEquals(
    conversationInsert({
      fileId: "f",
      spokeWith: null,
      personName: "",
      outcome: "interested",
      note: "",
      callbackOn: "2026-12-09",
    }).callback_on,
    null,
  );
  assertEquals(
    sourceLine({ source: "backfill", email_kind: null }),
    "From the lead's notes, before this log",
  );
});

Deno.test("migration: the outcomes match the app's", () => {
  for (const o of OUTCOMES) assert(migration.includes(`'${o}'`), o);
});

Deno.test("migration: merchants read nothing; staff read only what they can already see", () => {
  const read = migration.slice(migration.indexOf('create policy "Staff read conversations'));
  assert(read.includes("(select public.is_staff())"));
  // visibility comes from the lead's and the file's own rules, run as the caller
  assert(read.includes("exists (select 1 from public.engine_leads l where l.id = engine_lead_id)"));
  assert(read.includes("exists (select 1 from public.applications a where a.id = application_id)"));
  assert(migration.includes("revoke all on public.conversations from anon, authenticated;"));
  // no update for staff: a conversation is kept as it was logged
  assert(
    migration.includes("grant select, insert, delete on public.conversations to authenticated;"),
  );
  assert(!/grant[^;]*update[^;]*conversations to authenticated/.test(migration));
});

Deno.test(
  "migration: staff log only their own, as 'logged', never an email or a backdated claim",
  () => {
    const ins = migration.slice(
      migration.indexOf('create policy "Staff log their own conversations"'),
      migration.indexOf('drop policy if exists "Admins remove conversations"'),
    );
    assert(ins.includes("logged_by = (select auth.uid())"));
    assert(ins.includes("source = 'logged'"));
    assert(ins.includes("email_kind is null") && ins.includes("invite_id is null"));
    assert(migration.includes("new.happened_at < now() - interval '7 days'"));
  },
);

Deno.test("migration: the backfill can run twice without copying twice", () => {
  assertEquals(migration.match(/and not exists \(/g)?.length, 2);
  assert(migration.includes("where c.invite_id = i.id"));
  assert(migration.includes("c.source = 'backfill' and c.invite_id is null"));
});

Deno.test(
  "server: an email or Start application logs a conversation only from a lead's own page",
  () => {
    assert(
      server.includes("const afterCall = body.after_call === true && recipients.length === 1;"),
    );
    assertEquals(server.match(/if \(afterCall && lead\)/g)?.length, 2);
    assert(server.includes('source: "start_application"') && server.includes('source: "email"'));
    // the bulk Send panel never says after_call; the lead page's panel (startKind) does
    assert(
      sendPanel.includes("...(startKind && recipients.length === 1 ? { after_call: true } : {}),"),
    );
    assert(leads.includes("after_call: true,"));
    // a failed log never fails the send
    const log = server.slice(server.indexOf("export async function logConversation("));
    assert(log.slice(0, log.indexOf("\n}\n")).includes("} catch {"));
  },
);

Deno.test(
  "sheet imports: labelled as imported, no finish button, and the server refuses it",
  () => {
    assert(isSheetImport({ source: "sheet_import" }));
    assert(!isSheetImport({ source: "website_application" }));
    assert(!isSheetImport(null));
    assert(cameIn.includes("Imported from Stevie's sheet"));
    // the check comes before the fall-through to "The website's quick application"
    assert(
      cameIn.indexOf("isSheetImport(utm)") < cameIn.indexOf("The website's quick application"),
    );
    assert(fileView.includes("{full === null && !isSheetImport(file.utm) && ("));
    assert(server.includes("if (isSheetImport((app as { utm?: unknown }).utm))"));
  },
);

Deno.test("staff: Talked to is a tab, and files and leads show their conversations", () => {
  assert(staff.includes('talked: "Talked to",'));
  assert(staff.includes("<TalkedTo isAdmin={access.isAdmin} reps={reps} />"));
  assert(fileView.includes("<Conversations fileId={file.id}"));
  assert(leads.includes("<Conversations"));
});
