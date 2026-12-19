/**
 * The home page as a deck of full-screen panels instead of a scrolling page (Asad, 2026-12-19:
 * "I didn't want it to be like a standard or traditional website").
 *
 * The window never scrolls. A wheel turn, a swipe, an arrow key or a dot on the rail moves to the
 * next panel: a neon tube strikes at the edge, sweeps across the screen and uncovers the next panel
 * on the same brick wall, the old panel falls back into the dark, and the new one flickers on.
 * A panel taller than the screen (a phone, a big text size) scrolls inside itself first, and the
 * same gesture moves on once it reaches its end.
 *
 * Without script the panels are plain sections on a normal page, so search engines, readers and
 * anyone with JavaScript off get the whole page. With reduced motion the panels still page, with a
 * short cross-fade and no tube, sweep or flicker.
 *
 * Plain DOM, so the preview page runs the same code. Styles: styles.css, "Deck".
 */

import { swipeStep, wheelGate } from "./deck-rules";

export type DeckOptions = {
  /**
   * Open on the panel the address names (/#how-it-works from another page). Off in the preview,
   * which uses the hash for its own pages. The deck never writes the hash: the router treats every
   * history change as a navigation and scrolls the named section into view.
   */
  hash?: boolean;
};

const EASE_SWEEP = "cubic-bezier(0.7, 0, 0.2, 1)";
const SWEEP_MS = 820;
const TOTAL_MS = 1250;

const isField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function startDeck(deck: HTMLElement, opts: DeckOptions = {}): () => void {
  if (typeof window === "undefined") return () => {};
  const slides = [...deck.querySelectorAll<HTMLElement>(":scope > .lx-slide")];
  if (slides.length < 2) return () => {};
  const keepHash = opts.hash !== false;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const header = document.querySelector<HTMLElement>("header");
  const titles = slides.map((s, i) => s.dataset["title"] || `Panel ${i + 1}`);
  const ids = slides.map((s) => s.id || s.querySelector<HTMLElement>("section[id]")?.id || "");

  const indexFor = (hash: string) => {
    const h = decodeURIComponent(hash.replace(/^#/, ""));
    if (!h) return -1;
    return slides.findIndex((s, i) => ids[i] === h || s.querySelector(`#${CSS.escape(h)}`));
  };

  let cur = Math.max(0, keepHash ? indexFor(location.hash) : 0);
  let busy = false;
  let running: Animation[] = [];

  // ---- chrome: the tube that sweeps, the rail of dots, the next button, a polite announcer ----
  const sweep = document.createElement("div");
  sweep.className = "lx-deck-sweep";
  sweep.setAttribute("aria-hidden", "true");
  sweep.innerHTML = '<span class="lx-deck-tube"></span><span class="lx-deck-wash"></span>';
  const tube = sweep.firstElementChild as HTMLElement;
  const wash = sweep.lastElementChild as HTMLElement;

  const rail = document.createElement("nav");
  rail.className = "lx-deck-rail";
  rail.setAttribute("aria-label", "Sections");
  const dots = titles.map((t, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lx-deck-dot";
    b.setAttribute("aria-label", `${i + 1} of ${titles.length}: ${t}`);
    b.title = t;
    b.addEventListener("click", () => go(i, true));
    rail.appendChild(b);
    return b;
  });

  const next = document.createElement("button");
  next.type = "button";
  next.className = "lx-deck-next";
  next.innerHTML =
    '<span class="lx-deck-next-label"></span><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 5v14m-6-6 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const nextLabel = next.firstElementChild as HTMLElement;
  next.addEventListener("click", () => go(cur + 1, true));

  const live = document.createElement("p");
  live.className = "sr-only";
  live.setAttribute("aria-live", "polite");

  deck.append(sweep, rail, next, live);

  // ---- layout ----
  const measure = () => {
    root.style.setProperty("--lx-head", `${header ? header.offsetHeight : 0}px`);
    slides.forEach((s) => s.classList.toggle("is-tall", s.scrollHeight > s.clientHeight + 2));
  };

  const paint = () => {
    slides.forEach((s, i) => {
      const on = i === cur;
      s.toggleAttribute("inert", !on);
      s.toggleAttribute("data-active", on);
      s.setAttribute("aria-hidden", on ? "false" : "true");
    });
    dots.forEach((d, i) => d.toggleAttribute("aria-current", i === cur));
    deck.dataset["at"] = String(cur);
    const last = cur === slides.length - 1;
    next.hidden = last;
    nextLabel.textContent = last ? "" : `Next: ${titles[cur + 1]}`;
    next.setAttribute("aria-label", last ? "" : `Next section: ${titles[cur + 1]}`);
  };

  root.classList.add("lx-deck-root");
  deck.classList.add("lx-deck-on");
  slides.forEach((s) => s.setAttribute("tabindex", "-1"));
  paint();
  slides[cur]!.setAttribute("data-lit", "");
  measure();
  requestAnimationFrame(measure);

  // ---- moving between panels ----
  const canScroll = (el: HTMLElement, dir: number) =>
    dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 1;

  function go(target: number, focus = false) {
    const to = Math.max(0, Math.min(slides.length - 1, target));
    if (to === cur || busy) return;
    const dir = to > cur ? 1 : -1;
    const a = slides[cur]!;
    const b = slides[to]!;
    cur = to;
    busy = true;
    b.removeAttribute("data-lit");
    b.setAttribute("data-entering", "");
    a.setAttribute("data-leaving", "");
    paint();
    // keep the old panel on screen under the new one until the sweep has covered it
    a.removeAttribute("inert");

    live.textContent = `${to + 1} of ${slides.length}: ${titles[to]}`;
    // arrive at the top of the panel, or at its bottom when going back up
    b.scrollTop = dir > 0 ? 0 : b.scrollHeight;

    const done = () => {
      running.forEach((x) => x.cancel());
      running = [];
      a.removeAttribute("data-leaving");
      a.removeAttribute("data-lit");
      a.setAttribute("inert", "");
      b.removeAttribute("data-entering");
      b.setAttribute("data-lit", "");
      busy = false;
      measure();
      if (focus) b.focus({ preventScroll: true });
    };

    if (reduce) {
      const fade = b.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 260,
        easing: "ease-out",
      });
      running = [fade];
      fade.finished.then(done, done);
      return;
    }

    const h = window.innerHeight;
    const from = dir > 0 ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)";
    const startY = dir > 0 ? h : 0;
    const endY = dir > 0 ? 0 : h;
    const content = b.querySelector<HTMLElement>(":scope > .lx-slide-in") ?? b;

    running = [
      // the old panel loses its light and drops back
      a.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 0.55, offset: 0.08 },
          { opacity: 0.9, offset: 0.13 },
          { opacity: 0.18, transform: `translateY(${-dir * 6}vh) scale(0.94)` },
        ],
        { duration: SWEEP_MS + 120, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "forwards" },
      ),
      // the tube strikes at the edge (two flickers), then carries the light across
      tube.animate(
        [
          { transform: `translateY(${startY}px)`, opacity: 0 },
          { transform: `translateY(${startY}px)`, opacity: 1, offset: 0.05 },
          { transform: `translateY(${startY}px)`, opacity: 0.25, offset: 0.09 },
          { transform: `translateY(${startY}px)`, opacity: 1, offset: 0.14 },
          { transform: `translateY(${endY}px)`, opacity: 1, offset: 0.86 },
          { transform: `translateY(${endY}px)`, opacity: 0 },
        ],
        { duration: SWEEP_MS + 160, easing: EASE_SWEEP },
      ),
      // a breath of green over everything as the light passes
      wash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], {
        duration: SWEEP_MS + 160,
      }),
      // the new panel is uncovered right behind the tube
      b.animate(
        [{ clipPath: from }, { clipPath: from, offset: 0.14 }, { clipPath: "inset(0 0 0 0)" }],
        {
          duration: SWEEP_MS + 160,
          easing: EASE_SWEEP,
        },
      ),
    ];
    // and the new panel switches on once the light has reached it: dim, a stutter, then full
    const lightUp = content.animate(
      [
        { opacity: 0.12, transform: `translateY(${dir * 18}px)` },
        { opacity: 0.12, offset: 0.55 },
        { opacity: 0.85, offset: 0.62 },
        { opacity: 0.3, offset: 0.66 },
        { opacity: 1, offset: 0.72 },
        { opacity: 0.7, offset: 0.76 },
        { opacity: 1, transform: "none" },
      ],
      { duration: TOTAL_MS, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    running.push(lightUp);
    lightUp.finished.then(done, done);
  }

  // ---- input ----
  const gate = wheelGate();
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    const dir = Math.sign(e.deltaY);
    const step = gate(performance.now(), e.deltaY, canScroll(slides[cur]!, dir), busy);
    if (step === "native") return;
    e.preventDefault();
    if (step !== "hold") go(cur + step);
  };

  let t0: { x: number; y: number; end: boolean; start: boolean } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1 || isField(e.target)) {
      t0 = null;
      return;
    }
    const s = slides[cur]!;
    const p = e.touches[0]!;
    t0 = { x: p.clientX, y: p.clientY, end: !canScroll(s, 1), start: !canScroll(s, -1) };
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (!t0 || busy) return;
    const p = e.changedTouches[0]!;
    const dy = t0.y - p.clientY;
    const dx = t0.x - p.clientX;
    const s = slides[cur]!;
    const step = swipeStep(dx, dy, {
      endBefore: t0.end,
      startBefore: t0.start,
      endNow: !canScroll(s, 1),
      startNow: !canScroll(s, -1),
    });
    if (step) go(cur + step);
    t0 = null;
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isField(e.target)) return;
    const onControl = e.target instanceof HTMLElement && e.target.closest("a, button, summary");
    let dir = 0;
    if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) dir = 1;
    else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) dir = -1;
    else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      go(e.key === "Home" ? 0 : slides.length - 1, true);
      return;
    } else return;
    if (e.key === " " && onControl) return;
    e.preventDefault();
    const s = slides[cur]!;
    if (canScroll(s, dir)) {
      const step = e.key.startsWith("Arrow") ? 80 : s.clientHeight * 0.85;
      s.scrollBy({ top: dir * step, behavior: reduce ? "auto" : "smooth" });
      return;
    }
    go(cur + dir, true);
  };

  // A link to a panel on this page (the header's "How it works") moves the deck instead.
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
    if (!(a instanceof HTMLAnchorElement) || !a.hash) return;
    if (a.pathname !== location.pathname || a.origin !== location.origin) return;
    const i = indexFor(a.hash);
    if (i < 0) return;
    e.preventDefault();
    e.stopPropagation();
    go(i, true);
  };
  const onHash = () => {
    const i = indexFor(location.hash);
    if (i >= 0) go(i);
  };

  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("touchstart", onTouchStart, { passive: true });
  window.addEventListener("touchend", onTouchEnd, { passive: true });
  window.addEventListener("keydown", onKey);
  window.addEventListener("resize", measure);
  window.addEventListener("hashchange", onHash);
  document.addEventListener("click", onClick, true);

  return () => {
    running.forEach((x) => x.cancel());
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchstart", onTouchStart);
    window.removeEventListener("touchend", onTouchEnd);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", measure);
    window.removeEventListener("hashchange", onHash);
    document.removeEventListener("click", onClick, true);
    sweep.remove();
    rail.remove();
    next.remove();
    live.remove();
    root.classList.remove("lx-deck-root");
    root.style.removeProperty("--lx-head");
    deck.classList.remove("lx-deck-on");
    delete deck.dataset["at"];
    slides.forEach((s) => {
      [
        "inert",
        "data-active",
        "data-lit",
        "data-entering",
        "data-leaving",
        "aria-hidden",
        "tabindex",
      ].forEach((n) => s.removeAttribute(n));
      s.classList.remove("is-tall");
    });
  };
}
