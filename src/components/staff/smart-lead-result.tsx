import { RESULT_WORDS, fitText, type ResultLine } from "@/lib/smart-lead-result";

/**
 * The Smart lead card's result block, under the opener: the one line to say after the owner answers,
 * and what Lamp has that gets it. When the lead's advance is new there's no line for this call, only
 * the one for the call back, shown apart so it can't be read out by mistake. The words are in
 * src/lib/smart-lead-result.ts.
 */
export function SmartLeadResult({ result }: { result: ResultLine }) {
  return (
    <div className="mt-5" data-smart-result={result.key}>
      <p className="text-xs font-semibold uppercase tracking-wide text-smoke">
        {RESULT_WORDS.heading}
      </p>
      {result.say !== null && (
        <p
          className="mt-1.5 rounded-xl bg-white p-3 leading-relaxed ring-1 ring-line"
          data-smart-result-line
        >
          &ldquo;{result.say}&rdquo;
        </p>
      )}
      {result.later !== null && (
        <>
          <p className="mt-1.5">{RESULT_WORDS.notYet}</p>
          <p
            className="mt-1.5 rounded-xl border border-dashed border-line p-3 leading-relaxed text-smoke"
            data-smart-result-later
          >
            &ldquo;{result.later}&rdquo;
          </p>
        </>
      )}
      <p className="mt-1.5 text-xs text-smoke">
        <span className="font-semibold text-ink">{RESULT_WORDS.has} </span>
        {result.fits.map(fitText).join(" · ")}
      </p>
      {result.careful && <p className="mt-1 text-xs text-smoke">{result.careful}</p>}
    </div>
  );
}
