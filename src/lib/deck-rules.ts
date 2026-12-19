// The home deck's gesture rules (src/lib/deck.ts), kept free of the DOM so tests can run them.

/**
 * The wheel rule. A trackpad keeps sending wheel events for a second after the fingers lift, so one
 * gesture (events less than 220 ms apart) moves one panel at most; a gesture that scrolled a tall
 * panel is spent too, so its tail never flips the panel the reader was still reading. Answers
 * "native" (let the panel scroll itself), "hold" (swallow the event) or the step to move.
 */
export function wheelGate() {
  let last = Number.NEGATIVE_INFINITY;
  let spent = false;
  let acc = 0;
  return (now: number, deltaY: number, innerCanScroll: boolean, busy: boolean) => {
    if (now - last > 220) {
      spent = false;
      acc = 0;
    }
    last = now;
    if (!busy && innerCanScroll) {
      spent = true;
      return "native" as const;
    }
    if (busy || spent || !deltaY) return "hold" as const;
    acc += deltaY;
    if (Math.abs(acc) < 24) return "hold" as const;
    spent = true;
    return deltaY > 0 ? 1 : -1;
  };
}

/**
 * The swipe rule: a mostly vertical swipe of 48 px or more moves a panel, but only if the panel was
 * already at that end when the finger went down and still is, so a swipe that scrolls a tall panel
 * to its end stops there and the next swipe moves on. Answers the step, or 0.
 */
export function swipeStep(
  dx: number,
  dy: number,
  edges: { endBefore: boolean; startBefore: boolean; endNow: boolean; startNow: boolean },
): -1 | 0 | 1 {
  if (Math.abs(dy) <= 48 || Math.abs(dy) <= Math.abs(dx) * 1.3) return 0;
  if (dy > 0) return edges.endBefore && edges.endNow ? 1 : 0;
  return edges.startBefore && edges.startNow ? -1 : 0;
}
