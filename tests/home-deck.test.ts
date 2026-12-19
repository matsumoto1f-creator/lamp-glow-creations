// deno test --node-modules-dir=none tests/home-deck.test.ts
// The home page is a deck of full-screen panels (src/lib/deck.ts, rules in src/lib/deck-rules.ts): one wheel gesture or one swipe
// moves one panel, and a panel taller than the screen scrolls to its end before the deck moves on.
import { assertEquals } from "jsr:@std/assert@1";
import { swipeStep, wheelGate } from "../src/lib/deck-rules.ts";

Deno.test("deck: one trackpad gesture moves one panel, however long its tail", () => {
  const gate = wheelGate();
  const got = [];
  // a flick: 30 events 16 ms apart, the deck busy moving for most of them
  for (let i = 0; i < 30; i++) got.push(gate(i * 16, 40, false, i > 0 && i < 20));
  assertEquals(got.filter((g) => g === 1).length, 1);
  assertEquals(got[0], 1);
  // the next gesture, after a pause, moves again
  assertEquals(gate(30 * 16 + 400, 40, false, false), 1);
});

Deno.test("deck: small wheel nudges add up before moving, in either direction", () => {
  const gate = wheelGate();
  assertEquals(gate(0, 10, false, false), "hold");
  assertEquals(gate(16, 10, false, false), "hold");
  assertEquals(gate(32, 10, false, false), 1);
  const back = wheelGate();
  assertEquals(back(0, -30, false, false), -1);
});

Deno.test("deck: a tall panel scrolls itself first, and that gesture never flips the panel", () => {
  const gate = wheelGate();
  assertEquals(gate(0, 60, true, false), "native");
  assertEquals(gate(16, 60, true, false), "native");
  // the panel reaches its end mid-gesture: the rest of the gesture is spent
  assertEquals(gate(32, 60, false, false), "hold");
  assertEquals(gate(48, 60, false, false), "hold");
  // a fresh gesture at the end moves on
  assertEquals(gate(600, 60, false, false), 1);
});

Deno.test("deck: a swipe moves only from the end the panel was already at", () => {
  const atBoth = { endBefore: true, startBefore: true, endNow: true, startNow: true };
  assertEquals(swipeStep(0, 120, atBoth), 1); // finger up: next panel
  assertEquals(swipeStep(0, -120, atBoth), -1); // finger down: previous panel
  assertEquals(swipeStep(0, 30, atBoth), 0); // too short
  assertEquals(swipeStep(200, 90, atBoth), 0); // mostly sideways (the amount buttons, a slider)
  // a tall panel scrolled to its end by this swipe stops there; the next swipe moves on
  assertEquals(
    swipeStep(0, 300, { endBefore: false, startBefore: true, endNow: true, startNow: false }),
    0,
  );
  assertEquals(
    swipeStep(0, 120, { endBefore: true, startBefore: false, endNow: true, startNow: false }),
    1,
  );
});
