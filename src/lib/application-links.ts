// Application links: staff send a merchant a personal link to the full application; the merchant
// fills it in, signs on the page and submits without an account; the signed file lands with the
// rep who sent it. Shared by the browser (staff panel, the application page) and the server
// routes (application-links.server.ts). Pure functions and types only.
//
// Merchant copy: never the word "loan".
import { b64 } from "./funder-send.ts";
import { requestText } from "./request-amount.ts";

export const LINK_TTL_DAYS = 30;
/** Per request, so one click can't send hundreds of emails. */
export const MAX_RECIPIENTS = 50;
export const MAX_NOTE = 1000;
/** Bank statements and other files a merchant may add from the link, before they have an account. */
export const MAX_LINK_UPLOADS = 12;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_SIGNED_PDF_BYTES = 8 * 1024 * 1024;
export const UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic"];

/** Where the browser keeps the claim tokens of applications it submitted, until they're claimed. */
export const CLAIMS_KEY = "lamp.application.claims.v1";

export type Channel = "email" | "link";

/** One person in the staff Send panel: a lead from the list, or someone typed in. */
export type Recipient = {
  lead_id?: number | null;
  first_name?: string;
  last_name?: string;
  business_name?: string;
  email?: string;
  phone?: string;
  channel: Channel;
};

/**
 * What kind of email goes with the link, so the words match what the rep said on the call. Every
 * kind carries the same personal application link (a signed file still lands in the rep's files);
 * only the words, the button and the page it points to first change.
 *   apply   "Here's your application, as we discussed": they're ready to apply
 *   thanks  met or spoke with someone at the business, the owner or not: a thank-you and what
 *           Lamp is, with nothing asked of them (Asad, 2026-11-20: "a hey, thanks for giving us the
 *           time kind of email so we can get out there in front of people")
 *   later   not looking now, or wanted something else: what Lamp is, apply on their own time
 *   options want to see what's out there first: the full application, framed as how they see offers
 *   offer   already have an offer elsewhere: Offer Check, and the application if we can beat it
 */
export const EMAIL_KINDS = ["apply", "thanks", "later", "options", "offer"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];
export const isEmailKind = (v: unknown): v is EmailKind =>
  typeof v === "string" && (EMAIL_KINDS as readonly string[]).includes(v);

/**
 * For the staff picker: what each kind is for, in the rep's words. `short` is the button on a
 * lead's own page, where the rep picks the email right after the call.
 */
export const EMAIL_KIND_LABEL: Record<EmailKind, { label: string; when: string; short: string }> = {
  apply: {
    label: "The application, as we discussed",
    when: "They're ready to apply.",
    short: "The application",
  },
  thanks: {
    label: "Thanks for your time",
    when: "You met or spoke with someone at the business, the owner or not, and want Lamp in front of them. A short thank-you and what Lamp is. Nothing is asked of them.",
    short: "Thanks for your time",
  },
  later: {
    label: "Not right now: Lamp for later",
    short: "Not right now",
    when: "Wrong time, or they wanted something you don't have. A thank-you, what Lamp is, and the application whenever they're ready.",
  },
  options: {
    label: "Wants to see their options first",
    short: "Wants options first",
    when: "They want to see what's out there before committing. The full application, framed as the way to see real offers side by side.",
  },
  offer: {
    label: "Already has an offer",
    short: "Has an offer",
    when: "They have an offer from someone else. Offer Check shows what it really costs.",
  },
};

/** Days a personal link stays open: longer for the kinds that say "whenever you're ready". */
export const linkDays = (kind: EmailKind) => (kind === "apply" ? LINK_TTL_DAYS : 90);

export type SendRequest =
  | {
      action: "send";
      rep_slug?: string;
      note?: string;
      /** Which email; missing means "apply". */
      kind?: EmailKind;
      /** Sent from a lead's own page right after a call: it logs the conversation (Talked to). */
      after_call?: boolean;
      recipients: Recipient[];
    }
  | { action: "resend"; invite_id: string; channel: Channel; note?: string }
  | { action: "cancel"; invite_id: string };

export type SendResult = {
  /** Index into the request's recipients (send) or 0 (resend, cancel). */
  index: number;
  status: "sent" | "link" | "skipped" | "failed" | "cancelled";
  detail: string;
  invite_id?: string;
  /** Only for channel "link": the personal link to copy or text. Never returned for email. */
  url?: string;
  /** The kind of email this link went with, so copied text uses the same words. */
  kind?: EmailKind;
};

export type OpenState = "open" | "signed" | "expired" | "cancelled" | "not_found" | "unknown_rep";

export type OpenResponse = {
  state: OpenState;
  /** A personal link's invite id: the browser keys its saved draft by it, so a resent link
   *  (new token, same invite) opens the merchant's progress. Null for a rep's public link. */
  draft?: string | null;
  rep: { slug: string; name: string; title: string | null } | null;
  /** What the rep already knows, so the merchant doesn't type it twice. */
  prefill: {
    first_name: string;
    last_name: string;
    business_name: string;
    email: string;
    phone: string;
  } | null;
  /** Answers a rep filled in with the merchant on the phone (Start application), saved on the
   *  invite without SSNs or dates of birth, and when; the page opens them in any browser. */
  answers?: Record<string, unknown> | null;
  answers_step?: number | null;
  answers_saved_at?: string | null;
};

/**
 * POST /api/application/draft, signed-in staff only, for a personal link they own: "save" keeps
 * the answers typed with the merchant on the phone; "email" sends that same link to the merchant
 * to check, add their SSN and date of birth, and sign.
 */
export type DraftRequest =
  | { action: "save"; token: string; draft: Record<string, unknown>; step: number }
  | { action: "email"; token: string; to?: string };

export type SubmitResponse = {
  application_id: string;
  claim_token: string;
  rep_name: string;
  email: string;
  /** What the database stamped, for the signed PDF's signature record. */
  signed_at: string;
  signer_ip: string | null;
};

/**
 * What the page sends to /api/application/upload as "kind": bank statements (several), or the
 * signed application PDF it builds after submit with the database's signed_at and IP (one).
 */
export type UploadKind = "bank_statement" | "funder_application";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const cleanEmail = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** 32 random bytes as base64url: the secret part of a personal link or a claim. */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return b64(bytes, false).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isToken = (s: unknown): s is string =>
  typeof s === "string" && /^[A-Za-z0-9_-]{40,64}$/.test(s);

/** sha256 hex of the token's UTF-8 bytes; the database stores only this. */
export async function hashToken(token: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** The rep's public link, or a personal one when there's a token. */
export function applicationUrl(site: string, repSlug: string, token?: string | null): string {
  const base = `${site.replace(/\/$/, "")}/application/${encodeURIComponent(repSlug)}`;
  return token ? `${base}?i=${token}` : base;
}

/**
 * The rep's PDF link, getlamp.app/application/<rep>/pdf: the whole one-page form, filled in and
 * signed on the page. Tested against applicationUrl (A/B); both count opens as page views and
 * signed files as .../signed (see recordSigned).
 */
export function applicationPdfUrl(site: string, repSlug: string): string {
  return `${applicationUrl(site, repSlug)}/pdf`;
}

/**
 * The blank fillable form, for "Prefer paper? Download the PDF": the template with a field over
 * every box, made by
 * buildApplicationPdf(template, { text: {}, checked: {} }, "all", Inter). Rebuild it when the
 * template in public/forms changes.
 */
export const BLANK_APPLICATION_PDF = "/forms/lamp-application.pdf";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The site and rep a personal link belongs to: https://getlamp.app/application/<rep>?i=... */
function linkParts(url: string): { site: string; rep: string } {
  const m = /^(https?:\/\/[^/]+)\/application\/([^/?#]+)/.exec(url);
  return m ? { site: m[1]!, rep: m[2]! } : { site: "https://getlamp.app", rep: "" };
}

/** The site a link is on, for the "Website" word under the rep's name; getlamp.app when unsure. */
function siteOf(url: string): string {
  const m = /^(https?:\/\/[^/?#]+)/.exec(url);
  return m ? m[1]! : "https://getlamp.app";
}

/** The other pages a softer email points to first, for the rep the link belongs to. */
export function kindLinks(url: string) {
  const { site } = linkParts(url);
  return {
    site,
    howItWorks: `${site}/how-it-works`,
    offerCheck: `${site}/offer-check`,
  };
}

type EmailWords = {
  subject: string;
  /** The opening line, unless the rep wrote their own note. */
  opener: string;
  body: string[];
  button: { label: string; url: string };
  /** A line under the button that names the personal application link, when the button goes elsewhere. */
  appLine: string | null;
};

/** The words for each kind. Facts here come from the site's own pages; never the word "loan". */
export function emailWords(
  kind: EmailKind,
  o: { businessName: string; url: string; filled?: boolean },
): EmailWords {
  const biz = o.businessName.trim();
  const forBiz = biz ? ` for ${biz}` : "";
  const l = kindLinks(o.url);
  if (o.filled)
    return {
      subject: `Your Lamp application${forBiz}: ready to sign`,
      opener: `Here's the application${forBiz} we filled in together on the phone.`,
      body: [
        "Open it, check everything over, and add your SSN and date of birth (we don't save those for you). Then sign right on the page, on your phone or computer, and it comes straight to me.",
        "If you have your last four months of business bank statements handy, you can add them before you sign. If not, you can send them later.",
      ],
      button: { label: "Check and sign", url: o.url },
      appLine: null,
    };
  if (kind === "thanks")
    return {
      subject: "Thanks for your time today",
      opener: "Thanks for giving me a few minutes today. I appreciate it.",
      body: [
        // Asad, 2026-11-20: "we are a business financing brokerage and have an assortment of
        // different private financing and standard commercial products"
        "Lamp is a business financing brokerage. We work with private funders and standard commercial programs, so one conversation covers working capital, lines of credit, equipment financing, invoice factoring, SBA and term funding.",
        `If financing ever comes up${biz ? ` at ${biz}` : ""}, reply to this email and it comes straight to me. There's nothing you need to do until then.`,
      ],
      button: { label: "See how Lamp works", url: l.howItWorks },
      appLine: "The application, if it's ever useful",
    };
  if (kind === "later")
    return {
      subject: "Thanks for taking my call",
      opener:
        "Thanks for taking the time to talk today. I know it wasn't the right time, so I'll keep this short.",
      body: [
        "Lamp helps businesses find funding: working capital, equipment financing, invoice factoring, SBA and term funding. We work with a group of funders, so when you're ready you see what's actually available to you and what it costs in plain numbers, before you commit to anything.",
        `Whenever it suits you, you can make an account on getlamp.app with just your email, and fill in your application${forBiz} on your own time. It takes about ten minutes, and any offers show up in your account as they come in.`,
      ],
      button: { label: "See how Lamp works", url: l.howItWorks },
      appLine: "Your application, ready whenever you are",
    };
  if (kind === "options")
    return {
      subject: `Your options${forBiz}`,
      opener:
        "Thanks for talking with me. You wanted to see what's out there before committing to anything, which makes sense.",
      body: [
        "The application is how funders tell us what they can actually offer you. It takes about ten minutes, and you sign right on the page.",
        "When offers come in, you see them side by side in your account: what lands in your account, what you pay each time, and the total cost. You're never obligated to take any offer.",
      ],
      button: { label: "Open my application", url: o.url },
      appLine: null,
    };
  if (kind === "offer")
    return {
      subject: "A quick way to check the offer you have",
      opener:
        "Thanks for talking with me. Since you already have an offer in hand, here's a quick way to see what it really costs before you sign anything.",
      body: [
        "Enter the amount, the payback and the term, and Offer Check shows the real cost in dollars, an estimated yearly rate, and how much it takes out of your deposits each week. You can compare up to three offers side by side.",
        `If you'd like us to try to beat it, your application${forBiz} is below. It takes about ten minutes, and you're never obligated to take any offer.`,
      ],
      button: { label: "Check my offer", url: l.offerCheck },
      appLine: "Your application, if you'd like us to try to beat it",
    };
  return {
    subject: `Your Lamp application${forBiz}`,
    opener: `Here's your funding application${forBiz}, as we discussed.`,
    body: [
      "It takes about ten minutes. You sign it right on the page, on your phone or computer, and it comes straight to me.",
      "If you have your last four months of business bank statements handy, you can add them at the end. If not, you can send them later.",
    ],
    button: { label: "Open my application", url: o.url },
    appLine: null,
  };
}

/** The email a merchant gets. Plain text and a simple branded HTML version of the same words. */
export function inviteEmail(opts: {
  firstName: string;
  businessName: string;
  repName: string;
  note: string;
  url: string;
  legalName: string;
  address: string;
  /** Filled in with them on the phone: they only check it, add the private numbers and sign. */
  filled?: boolean;
  /** Which words; missing means "apply". */
  kind?: EmailKind;
  /** The rep's number for the sign-off, when Lamp has one. */
  repPhone?: string | null;
  /** The application email only: the amount talked about (left out unless it is a real request). */
  amount?: unknown;
  /** The application email only: the rep's title and own address for the signature. */
  repTitle?: string | null;
  repEmail?: string | null;
  /** The application email only: a second send of the same link, where "Good talking with you
   * today" would be untrue. */
  resend?: boolean;
}): { subject: string; text: string; html: string } {
  const firstName = plainCaps(opts.firstName);
  const businessName = plainCaps(opts.businessName);
  if ((opts.kind ?? "apply") === "apply")
    return applicationEmail({ ...opts, firstName, businessName });
  const hi = firstName ? `Hi ${firstName},` : "Hi,";
  const w = emailWords(opts.kind ?? "apply", {
    businessName,
    url: opts.url,
    ...(opts.filled ? { filled: true } : {}),
  });
  const subject = w.subject;
  const note = opts.note.trim();
  const body = [note || w.opener, ...w.body];
  const footer = [
    `You're getting this because you spoke with ${opts.repName} at Lamp. Not interested? Reply "stop" and we won't email you again.`,
    [opts.legalName, opts.address].filter(Boolean).join(" · "),
  ].filter(Boolean);
  const textButton =
    w.button.url === opts.url
      ? `${opts.filled ? "Check and sign your application" : "Open your application"}: ${opts.url}`
      : `${w.button.label}: ${w.button.url}`;
  return renderEmail({
    hi,
    subject,
    body,
    textButton,
    button: w.button,
    appLine: w.appLine ? { label: w.appLine, url: opts.url } : null,
    repName: opts.repName,
    phone: opts.repPhone ?? null,
    footer,
  });
}

/**
 * For a file that came in through the website's quick questions only: asks the merchant to finish
 * the full application on their own account, so it lands on that same file (no second file). The
 * button opens getlamp.app/account; they sign in with their email, no password.
 */
export function finishEmail(opts: {
  firstName: string;
  businessName: string;
  repName: string;
  repPhone?: string | null;
  site: string;
  legalName: string;
  address: string;
}): { subject: string; text: string; html: string } {
  const biz = plainCaps(opts.businessName);
  const forBiz = biz ? ` for ${biz}` : "";
  const url = `${opts.site.replace(/\/$/, "")}/account`;
  return renderEmail({
    hi: plainCaps(opts.firstName) ? `Hi ${plainCaps(opts.firstName)},` : "Hi,",
    subject: `Finish your Lamp application${forBiz}`,
    body: [
      `Thanks for checking your options with Lamp. To get you real offers, funders need the full application${forBiz}: the business and owner details, and your signature.`,
      "It takes about ten minutes, and your answers so far are already saved. Sign in to your account with this email address (we'll email you a secure sign-in link, no password needed) and press Start my application.",
      "If you have your last three months of business bank statements handy, you can add them there too.",
    ],
    textButton: `Finish my application: ${url}`,
    button: { label: "Finish my application", url },
    appLine: null,
    repName: opts.repName,
    phone: opts.repPhone ?? null,
    footer: [
      `You're getting this because you checked your options on getlamp.app. Not interested? Reply "stop" and we won't email you again.`,
      [opts.legalName, opts.address].filter(Boolean).join(" · "),
    ].filter(Boolean),
  });
}

/**
 * The "finish your application" reminder (finish-reminders.ts says when): to someone who started
 * on a rep's link, the website's application, or a personal link, and left before signing. The
 * button opens the same application; on the phone or computer they started on, it picks up where
 * they left off (the answers are kept in that browser), so the email never claims more than that.
 * n is 1 (an hour later) or 2 (the next morning, the last one).
 */
export function reminderEmail(opts: {
  n: 1 | 2;
  firstName: string;
  businessName: string;
  /** The rep whose link it was; null for the website's own application. */
  repName: string | null;
  url: string;
  stopUrl: string;
  legalName: string;
  address: string;
}): { subject: string; text: string; html: string } {
  const biz = plainCaps(opts.businessName);
  const forBiz = biz ? ` for ${biz}` : "";
  const first = plainCaps(opts.firstName);
  const body =
    opts.n === 1
      ? [
          "You're most of the way there. Funders need the full application to make you a real offer.",
          "It takes about ten more minutes. On the phone or computer you started on, it picks up where you left off.",
          "If you have your last three months of business bank statements handy, you can add them as you go.",
        ]
      : [
          `Your application${forBiz} is still open. Funders need it finished and signed to make you a real offer, and it takes about ten minutes.`,
          "This is the last reminder we'll send.",
        ];
  return renderEmail({
    hi: first ? `Hi ${first},` : "Hi,",
    subject:
      opts.n === 1
        ? `Finish your Lamp application${forBiz}`
        : `Your Lamp application${forBiz} is still open`,
    body,
    textButton: `Finish my application: ${opts.url}`,
    button: { label: "Finish my application", url: opts.url },
    appLine: null,
    repName: opts.repName ?? "The Lamp team",
    footer: [
      `You're getting this because you started an application on getlamp.app${opts.repName ? ` from ${opts.repName}'s link` : ""}.`,
      [opts.legalName, opts.address].filter(Boolean).join(" · "),
    ].filter(Boolean),
    footerLink: { text: "Don't want reminders?", label: "Stop them", url: opts.stopUrl },
  });
}

/** Words kept in capitals when an all-caps name is put back into normal capitals. */
const KEEP_CAPS = new Set([
  "LLC",
  "LLP",
  "LP",
  "PLLC",
  "PC",
  "DBA",
  "USA",
  "II",
  "III",
  "IV",
  "CPA",
  "MD",
  "DDS",
]);

/**
 * "THE PETCLUB MIRAMAR LLC" as "The Petclub Miramar LLC" (Stevie, 2026-12-17: "Show the business
 * name in normal capitals, not all caps"). Only a name typed all in capitals changes; "McDonald's
 * of NJ" stays as it was typed.
 */
export function plainCaps(raw: string | null | undefined): string {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!/[A-Z]/.test(s) || s !== s.toUpperCase()) return s;
  return s
    .split(" ")
    .map((w) => {
      if (KEEP_CAPS.has(w.replace(/[^A-Z]/g, "")) || /\d/.test(w)) return w;
      return w
        .toLowerCase()
        .replace(/(^|[-'’/&(.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
    })
    .join(" ");
}

/** Lamp's calling line (Google Voice, Asad 2026-11-20): shown when the rep has no number of their own. */
export const LAMP_PHONE = "908-765-8526";

type Bit = [text: string, bold: boolean];

/**
 * The application email, rebuilt to Stevie's standard (2026-12-17, lamp-application-email-example.html):
 * the Lamp mark, a headline, the business and the amount talked about, one button, what happens
 * next, where their information goes, and the rep's full signature. Tables and inline styles only,
 * so it holds up in Gmail, Outlook and Apple Mail. No amount: the amount box and the amount words
 * are left out, never a blank. No rep number: Lamp's line, never a made-up one.
 */
function applicationEmail(o: {
  firstName: string;
  businessName: string;
  repName: string;
  note: string;
  url: string;
  legalName: string;
  address: string;
  filled?: boolean;
  repPhone?: string | null;
  amount?: unknown;
  repTitle?: string | null;
  repEmail?: string | null;
  resend?: boolean;
}): { subject: string; text: string; html: string } {
  const first = o.firstName;
  const biz = o.businessName;
  const amt = requestText(o.amount);
  const rep = o.repName.replace(/\s+/g, " ").trim() || "The Lamp team";
  const repFirst = rep.split(" ")[0];
  const ownPhone = fmtPhone(o.repPhone);
  const phone = ownPhone || LAMP_PHONE;
  const tel = phone.replace(/\D/g, "");
  const mail = (o.repEmail ?? "").trim().toLowerCase() || DIRECT_EMAIL;
  const title = (o.repTitle ?? "").replace(/\s+/g, " ").trim();
  const role = title ? `${title}, Lamp Capital Group` : "Lamp Capital Group";
  const forBiz = biz ? ` for ${biz}` : "";
  const bizBits: Bit[] = biz
    ? [
        [" for ", false],
        [biz, true],
      ]
    : [];

  const subject = o.filled
    ? `Your Lamp application${forBiz}: ready to sign`
    : `Your Lamp application${forBiz}`;
  const your = first ? `${first}, your` : "Your";
  const headline = o.filled
    ? `${your} application is filled in and ready to sign.`
    : `${your} application is ready to sign.`;
  const preheader = `Ten minutes, signed right on the page. It comes straight to ${repFirst}.`;
  // the opening as parts, so the text and the HTML say the same thing
  const opening: Bit[] = o.note.trim()
    ? [[o.note.trim(), false]]
    : o.filled
      ? [
          ["Here is the application", false],
          ...bizBits,
          [
            " we filled in together on the phone. Check everything over and add your SSN and date of birth (we don't save those for you), then sign.",
            false,
          ],
        ]
      : [
          [
            o.resend
              ? "Here is the application"
              : "Good talking with you today. Here is the application",
            false,
          ],
          ...bizBits,
          ...(amt
            ? ([
                [", so I can get you options on the ", false],
                [amt, true],
                [" we talked about.", false],
              ] as Bit[])
            : ([[", so I can get you options.", false]] as Bit[])),
        ];
  const button = o.filled ? "Check and sign" : "Open my application";
  const steps: [string, string][] = [
    o.filled
      ? [
          "Check it over and sign on the page.",
          "Add your SSN and date of birth first. No printing, no scanning.",
        ]
      : ["Fill it in and sign on the page.", "No printing, no scanning."],
    [
      "Add your last four months of business bank statements.",
      o.filled
        ? "Upload them before you sign, or reply to this email with them later."
        : "Upload them at the end, or reply to this email with them later.",
    ],
    ["It comes straight to me.", "I go through it and call you with your options."],
  ];
  const privacy = "Your information goes only to Lamp and the funders we match you with.";
  const stuck = ownPhone
    ? "Stuck on anything? Call or text me, or just reply to this email."
    : "Stuck on anything? Call us, or just reply to this email.";
  const stop = `You're getting this because you spoke with ${repFirst} at Lamp. Not interested? Reply "stop" and we won't email you again.`;
  const legal = [o.legalName, o.address].filter(Boolean).join(" · ");

  const text = [
    headline,
    "",
    opening.map(([t]) => t).join(""),
    "",
    ...(biz || amt
      ? [
          [biz && `Business: ${biz}`, amt && `Amount discussed: ${amt}`]
            .filter(Boolean)
            .join("\r\n"),
          "",
        ]
      : []),
    `${o.filled ? "Check and sign your application" : "Open your application"}: ${o.url}`,
    "About ten minutes, on your phone or computer.",
    "",
    "What to expect",
    ...steps.map(([a, b], i) => `${i + 1}. ${a} ${b}`),
    "",
    privacy,
    "",
    stuck,
    "",
    rep,
    role,
    `${phone} · ${mail}`,
    "",
    stop,
    [legal, "getlamp.app"].filter(Boolean).join(" · "),
  ].join("\r\n");

  const F = "Arial,Helvetica,sans-serif";
  const SERIF = "Georgia,'Times New Roman',serif";
  const strong = (t: string) => `<strong style="color:#0e1711;">${esc(t)}</strong>`;
  const openHtml = opening.map(([t, b]) => (b ? strong(t) : esc(t))).join("");
  const cell = (label: string, value: string, divider: boolean) =>
    `<td class="lamp-col" width="50%" valign="top" style="padding:18px 20px;${divider ? "border-right:1px solid #dfe8db;" : ""}">
<p style="margin:0 0 4px 0;font-family:${F};font-size:11px;line-height:16px;color:#6b7a70;letter-spacing:1.4px;text-transform:uppercase;">${label}</p>
<p style="margin:0;font-family:${F};font-size:16px;line-height:22px;color:#0e1711;font-weight:bold;">${esc(value)}</p>
</td>`;
  const summary =
    biz || amt
      ? `<tr><td class="lamp-pad" style="padding:28px 40px 0 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f8f3;border:1px solid #dfe8db;border-radius:12px;"><tr>
${[biz ? cell("Business", biz, !!amt) : "", amt ? cell("Amount discussed", amt, false) : ""].join("")}
</tr></table>
</td></tr>`
      : "";
  const dot = (n: number, last: boolean) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="30" height="30" style="width:30px;height:30px;border-radius:15px;background-color:${last ? "#2f7d42" : "#0e1711"};font-family:${F};font-size:14px;line-height:30px;color:#ffffff;font-weight:bold;">${n}</td></tr></table>`;
  const stepRows = steps
    .map(([a, b], i) => {
      const last = i === steps.length - 1;
      const pad = last ? "" : "padding:0 0 18px 0;";
      return `<tr><td width="44" valign="top" style="${pad}">${dot(i + 1, last)}</td>
<td valign="top" style="${pad}font-family:${F};font-size:15px;line-height:23px;color:#33403a;">${strong(a)}<br>${esc(b)}</td></tr>`;
    })
    .join("\n");
  const link = "color:#2f7d42;text-decoration:none;font-weight:bold;";
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<style>@media only screen and (max-width:520px){.lamp-pad{padding-left:22px!important;padding-right:22px!important}.lamp-col{display:block!important;width:auto!important;border-right:0!important}.lamp-h1{font-size:26px!important;line-height:33px!important}}</style>
</head>
<body style="margin:0;padding:0;background-color:#eef1ec;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#eef1ec;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef1ec;"><tr><td align="center" style="padding:36px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #dfe5dc;">
<tr><td class="lamp-pad" style="background-color:#0e1711;padding:26px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font-family:${SERIF};font-size:24px;line-height:28px;color:#ffffff;letter-spacing:0.2px;"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#4fa35f;vertical-align:middle;margin-right:10px;"></span><span style="vertical-align:middle;">Lamp<span style="color:#4fa35f;">.</span></span></td>
<td align="right" style="font-family:${F};font-size:11px;line-height:16px;color:#9fb3a4;letter-spacing:1.6px;text-transform:uppercase;">Funding application</td>
</tr></table></td></tr>
<tr><td style="height:3px;line-height:3px;font-size:0;background-color:#4fa35f;">&nbsp;</td></tr>
<tr><td class="lamp-pad" style="padding:40px 40px 0 40px;">
<p style="margin:0 0 10px 0;font-family:${F};font-size:12px;line-height:16px;color:#3f8a4e;letter-spacing:1.6px;text-transform:uppercase;font-weight:bold;">Ready when you are</p>
<h1 class="lamp-h1" style="margin:0;font-family:${SERIF};font-size:30px;line-height:38px;color:#0e1711;font-weight:normal;">${esc(headline)}</h1>
</td></tr>
<tr><td class="lamp-pad" style="padding:20px 40px 0 40px;font-family:${F};font-size:16px;line-height:26px;color:#33403a;">${openHtml}</td></tr>
${summary}
<tr><td align="center" class="lamp-pad" style="padding:30px 40px 0 40px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#2f7d42" style="border-radius:10px;">
<a href="${esc(o.url)}" style="display:inline-block;padding:17px 44px;font-family:${F};font-size:17px;line-height:20px;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:10px;">${esc(button)} &rarr;</a>
</td></tr></table>
<p style="margin:12px 0 0 0;font-family:${F};font-size:13px;line-height:18px;color:#6b7a70;">About ten minutes, on your phone or computer.</p>
</td></tr>
<tr><td class="lamp-pad" style="padding:36px 40px 0 40px;">
<p style="margin:0 0 16px 0;font-family:${F};font-size:12px;line-height:16px;color:#6b7a70;letter-spacing:1.6px;text-transform:uppercase;font-weight:bold;">What to expect</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${stepRows}
</table></td></tr>
<tr><td class="lamp-pad" style="padding:28px 40px 0 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:3px solid #4fa35f;"><tr>
<td style="padding:4px 0 4px 16px;font-family:${F};font-size:14px;line-height:22px;color:#4a5850;">${esc(privacy)}</td>
</tr></table></td></tr>
<tr><td class="lamp-pad" style="padding:34px 40px 0 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e6ebe3;"><tr><td style="padding:26px 0 0 0;">
<p style="margin:0 0 16px 0;font-family:${F};font-size:15px;line-height:23px;color:#33403a;">${esc(stuck)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" width="64"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="50" height="50" style="width:50px;height:50px;border-radius:25px;background-color:#0e1711;font-family:${SERIF};font-size:20px;line-height:50px;color:#ffffff;">${esc(rep.charAt(0).toUpperCase())}</td></tr></table></td>
<td valign="top" style="font-family:${F};">
<p style="margin:0;font-size:16px;line-height:22px;color:#0e1711;font-weight:bold;">${esc(rep)}</p>
<p style="margin:0;font-size:13px;line-height:20px;color:#6b7a70;">${esc(role)}</p>
<p style="margin:6px 0 0 0;font-size:14px;line-height:22px;color:#33403a;"><a href="tel:+1${tel}" style="${link}">${esc(phone)}</a> &nbsp;&middot;&nbsp; <a href="mailto:${esc(mail)}" style="${link}">${esc(mail)}</a></p>
</td></tr></table>
</td></tr></table></td></tr>
<tr><td style="height:40px;line-height:40px;font-size:0;">&nbsp;</td></tr>
<tr><td class="lamp-pad" style="background-color:#f7f9f6;border-top:1px solid #e6ebe3;padding:24px 40px;font-family:${F};font-size:12px;line-height:19px;color:#7b877f;">
${esc(stop)}<br>
${legal ? `${esc(legal)} &middot; ` : ""}<a href="https://getlamp.app" style="color:#4a5850;text-decoration:underline;">getlamp.app</a><br>
Button not working? <a href="${esc(o.url)}" style="color:#4a5850;text-decoration:underline;">Open it here</a>.
</td></tr>
</table>
</td></tr></table>
</body></html>`;
  return { subject, text, html };
}

/** The mailbox Lamp's emails come from; merchants are told they can write to it directly. */
export const DIRECT_EMAIL = "partners@getlamp.app";

/** "908-765-8526" from however a ten-digit US number was typed; "" when it isn't one. */
export function fmtPhone(raw: string | null | undefined): string {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : "";
}

/**
 * The line before the sign-off (Asad, 2026-11-23: "my phone number should be in there and
 * encourage them to email us directly too"). Three ways to reach a person: reply, write to the
 * mailbox, or call or text the rep when Lamp has their number.
 */
export const contactLine = (phone: string) =>
  phone
    ? `Questions? Reply to this email, email us directly at ${DIRECT_EMAIL}, or call or text me at ${phone}.`
    : `Questions? Reply to this email, or email us directly at ${DIRECT_EMAIL}.`;

/** The plain-text and branded HTML versions of one Lamp email, from its parts. */
function renderEmail(o: {
  hi: string;
  subject: string;
  body: string[];
  textButton: string;
  button: { label: string; url: string };
  appLine: { label: string; url: string } | null;
  repName: string;
  /** The rep's own number, when Lamp has one for them: it goes in the sign-off. */
  phone?: string | null;
  footer: string[];
  /** A link in the small print (the reminders' stop link): a line of its own in the text. */
  footerLink?: { text: string; label: string; url: string };
}): { subject: string; text: string; html: string } {
  const { hi, subject, body, footer } = o;
  const fl = o.footerLink;
  const phone = fmtPhone(o.phone);
  const tel = phone.replace(/\D/g, "");
  const text = [
    hi,
    "",
    ...body.flatMap((p) => [p, ""]),
    o.textButton,
    ...(o.appLine ? ["", `${o.appLine.label}: ${o.appLine.url}`] : []),
    "",
    contactLine(phone),
    "",
    o.repName,
    phone ? `Lamp · ${phone} · getlamp.app` : "Lamp · getlamp.app",
    "",
    ...(fl ? [`${fl.text} ${fl.label}: ${fl.url}`] : []),
    ...footer,
  ].join("\r\n");

  // The HTML part types out no address (Asad, 2026-11-20: "our website in a tight, neat little
  // clickable word that says website"): every link is a word or the button. The text part above
  // keeps its addresses, because plain text has no other way to carry a link.
  const p = (s: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1f2a24">${esc(s)}</p>`;
  const appLink = o.appLine
    ? `<p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#1f2a24">${esc(o.appLine.label)}: <a href="${esc(o.appLine.url)}" style="color:#2f6f43;font-weight:700">open my application</a></p>\n`
    : "";
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#eef2ee">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ee;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<tr><td style="background:#0f1f17;padding:22px 28px">
<span style="display:inline-block;width:14px;height:14px;border-radius:7px;background:#4a985e;box-shadow:0 0 12px 3px rgba(74,152,94,.7);vertical-align:middle"></span>
<span style="font-size:20px;font-weight:700;color:#f3f6f2;vertical-align:middle;margin-left:10px;letter-spacing:-.3px">Lamp<span style="color:#4a985e">.</span></span>
</td></tr>
<tr><td style="padding:30px 28px 8px">
${p(hi)}
${body.map(p).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:999px;background:#4a985e">
<a href="${esc(o.button.url)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:700;color:#0f1f17;text-decoration:none;border-radius:999px">${esc(o.button.label)}</a>
</td></tr></table>
${appLink}<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#1f2a24">Questions? Reply to this email, email us directly at <a href="mailto:${DIRECT_EMAIL}" style="color:#2f6f43;font-weight:700">${DIRECT_EMAIL}</a>${phone ? `, or call or text me at <a href="tel:+1${tel}" style="color:#2f6f43;font-weight:700">${esc(phone)}</a>` : ""}.</p>
<p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#1f2a24">${esc(o.repName)}</p>
<p style="margin:0 0 28px;font-size:14px;color:#5b6b61">Lamp · ${phone ? `<a href="tel:+1${tel}" style="color:#2f6f43;font-weight:700">${esc(phone)}</a> · ` : ""}<a href="${esc(siteOf(o.button.url))}" style="color:#2f6f43;font-weight:700">Website</a></p>
</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e3e9e4">
${fl ? `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#7a887f">${esc(fl.text)} <a href="${esc(fl.url)}" style="color:#2f6f43">${esc(fl.label)}</a></p>\n` : ""}${footer.map((f) => `<p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:#7a887f">${esc(f)}</p>`).join("\n")}
<p style="margin:0;font-size:12px;line-height:1.5;color:#7a887f">Button not working? <a href="${esc(o.button.url)}" style="color:#2f6f43">Open it here</a>.</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
  return { subject, text, html };
}

/** The text a rep pastes into a text message, in the same words as the email kind. */
export function inviteSms(
  firstName: string,
  repName: string,
  url: string,
  kind: EmailKind = "apply",
): string {
  const hi = firstName.trim() ? `Hi ${firstName.trim()}, ` : "";
  const l = kindLinks(url);
  if (kind === "thanks")
    return `${hi}it's ${repName} at Lamp. Thanks for your time today. Lamp is a business financing brokerage; here's how it works: ${l.howItWorks}. If financing ever comes up, your application is here: ${url}`;
  if (kind === "later")
    return `${hi}it's ${repName} at Lamp. Thanks for talking today. No rush at all: here's how Lamp works (${l.howItWorks}) and your application, for whenever you're ready: ${url}`;
  if (kind === "options")
    return `${hi}it's ${repName} at Lamp. Here's your application, so funders can show you real offers side by side. It takes about 10 minutes and you're never obligated to take one: ${url}`;
  if (kind === "offer")
    return `${hi}it's ${repName} at Lamp. Here's where you can see what your current offer really costs: ${l.offerCheck}. If you'd like us to try to beat it, your application is here: ${url}`;
  return `${hi}it's ${repName} at Lamp. Here's your application. It takes about 10 minutes and you sign right on the page: ${url}`;
}

/** A multipart/alternative message (text and HTML) with an optional Reply-To. */
export function buildAltMime(opts: {
  from: string;
  to: string;
  replyTo?: string | null;
  /** Copied in: the person the sending rep reports to. */
  cc?: string | null;
  subject: string;
  text: string;
  html?: string | null;
  boundary?: string;
}): string {
  for (const v of [opts.from, opts.to, opts.replyTo ?? "", opts.cc ?? ""]) {
    if (/[\r\n]/.test(v)) throw new Error("bad address");
  }
  const boundary = opts.boundary ?? `lamp-${crypto.randomUUID()}`;
  const subject = opts.subject.replace(/[\r\n]+/g, " ");
  const head = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    ...(opts.cc ? [`Cc: ${opts.cc}`] : []),
    ...(opts.replyTo ? [`Reply-To: ${opts.replyTo}`] : []),
    `Subject: ${/^[\x20-\x7e]*$/.test(subject) ? subject : `=?UTF-8?B?${b64(new TextEncoder().encode(subject), false)}?=`}`,
    "MIME-Version: 1.0",
  ];
  const part = (type: string, body: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset="UTF-8"`,
      "Content-Transfer-Encoding: base64",
      "",
      b64(new TextEncoder().encode(body)),
    ].join("\r\n");
  if (!opts.html) {
    return [
      ...head,
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      b64(new TextEncoder().encode(opts.text)),
      "",
    ].join("\r\n");
  }
  return `${head.join("\r\n")}\r\nContent-Type: multipart/alternative; boundary="${boundary}"\r\n\r\n${part("text/plain", opts.text)}\r\n${part("text/html", opts.html)}\r\n--${boundary}--\r\n`;
}

/**
 * Display name for a From header. Drops only what could break the header (quotes, backslashes,
 * control characters, CR/LF among them); plain ASCII is quoted, anything else (José, O’Neil) is
 * RFC 2047 encoded, like the Subject.
 */
export const fromName = (s: string) => {
  const n = s.replace(/["\\\p{Cc}]/gu, "").trim() || "Lamp";
  return /^[\x20-\x7e]*$/.test(n)
    ? `"${n}"`
    : `=?UTF-8?B?${b64(new TextEncoder().encode(n), false)}?=`;
};

// ---------- Browser: claim tokens kept after submitting ----------

export function loadClaims(): string[] {
  try {
    const raw = window.localStorage.getItem(CLAIMS_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter(isToken).slice(-20) : [];
  } catch {
    return [];
  }
}

export function saveClaim(token: string) {
  try {
    const next = [...loadClaims().filter((t) => t !== token), token].slice(-20);
    window.localStorage.setItem(CLAIMS_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the emailed-link rule can still match them */
  }
}

export function clearClaims() {
  try {
    window.localStorage.removeItem(CLAIMS_KEY);
  } catch {
    /* ignore */
  }
}
