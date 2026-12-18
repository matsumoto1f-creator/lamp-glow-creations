/** Fits a name into the space the wall gives it: picks the line breaks that make the letters
 *  as large as possible, then places every line and records where each letter sits. */

export interface TextBounds {
  width: number;
  ascent: number;
  descent: number;
}

/** Measures a string set at a font size of 1. */
export type Measure = (text: string) => TextBounds;

export interface SignLine {
  text: string;
  /** Left edge and baseline, in metres, origin at the centre of the sign. */
  x: number;
  baseline: number;
  width: number;
  /** x position of every letter boundary (length = letters + 1). */
  bands: number[];
  /** Index of this line's first letter among all letters of the sign. */
  first: number;
}

export interface SignLayout {
  lines: SignLine[];
  width: number;
  height: number;
  /** Size of one em in metres. */
  em: number;
  letters: number;
}

export interface FitBox {
  maxWidth: number;
  maxHeight: number;
  /** Largest allowed em, so short names do not become absurdly tall. */
  maxEm: number;
  /** Baseline-to-baseline distance in ems. */
  lineAdvance: number;
  maxLines: number;
}

/** Every way to cut a list of words into at most `maxLines` consecutive runs. */
export function splits(words: string[], maxLines: number): string[][] {
  const out: string[][] = [];
  const walk = (start: number, acc: string[]): void => {
    if (start === words.length) {
      out.push(acc);
      return;
    }
    if (acc.length === maxLines) return;
    for (let end = start + 1; end <= words.length; end += 1) {
      walk(end, [...acc, words.slice(start, end).join(" ")]);
    }
  };
  walk(0, []);
  return out;
}

export function layoutSign(text: string, measure: Measure, fit: FitBox): SignLayout {
  const words = text.split(" ").filter((w) => w.length > 0);
  const candidates = words.length > 0 ? splits(words, fit.maxLines) : [[""]];

  let best: { lines: string[]; bounds: TextBounds[]; em: number; w: number; h: number } | null =
    null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const lines of candidates) {
    const bounds = lines.map((line) => measure(line));
    const w = Math.max(1e-6, ...bounds.map((b) => b.width));
    const first = bounds[0] as TextBounds;
    const last = bounds[bounds.length - 1] as TextBounds;
    const h = Math.max(1e-6, first.ascent + (lines.length - 1) * fit.lineAdvance + last.descent);
    const em = Math.min(fit.maxWidth / w, fit.maxHeight / h, fit.maxEm);
    // Bigger letters win; on a near tie, fewer lines win.
    const score = em * (1 - 0.01 * (lines.length - 1));
    if (score > bestScore) {
      bestScore = score;
      best = { lines, bounds, em, w, h };
    }
  }
  if (!best) throw new Error("layoutSign: nothing to lay out");

  const { em } = best;
  const width = best.w * em;
  const height = best.h * em;
  const top = height / 2;
  const firstAscent = (best.bounds[0] as TextBounds).ascent * em;

  const lines: SignLine[] = [];
  let letterIndex = 0;
  best.lines.forEach((line, i) => {
    const lineWidth = (best.bounds[i] as TextBounds).width * em;
    const x = -lineWidth / 2;
    const chars = Array.from(line);
    const bands: number[] = [x];
    for (let k = 1; k <= chars.length; k += 1) {
      bands.push(x + measure(chars.slice(0, k).join("")).width * em);
    }
    lines.push({
      text: line,
      x,
      baseline: top - firstAscent - i * fit.lineAdvance * em,
      width: lineWidth,
      bands,
      first: letterIndex,
    });
    letterIndex += chars.length;
  });

  return { lines, width, height, em, letters: letterIndex };
}
