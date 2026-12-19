/**
 * Scenes: each home section waits in the dark until it scrolls into view. Then the neon tube on its
 * top edge flickers on, the brick behind it picks up the glow, and the panel lights up under it
 * (styles.css, "Scenes"). Plain DOM so the preview page can run the same code.
 *
 * - Runs once per section: a lit panel stays lit, so reading back up never replays it.
 * - Sections already on screen when the page loads are lit at once, with no flicker and no flash.
 * - With reduced motion, or without IntersectionObserver, nothing is dimmed and nothing moves.
 * - Before this runs (server render, slow script) every section is plainly visible.
 */
export function startScenes(root: ParentNode = document): () => void {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) return () => {};
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const scenes = [...root.querySelectorAll<HTMLElement>(".lx-scene")];
  const seen = new WeakSet<Element>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (!seen.has(el)) {
          // first report: on screen now means lit already; below the fold means wait in the dark
          seen.add(el);
          if (e.isIntersecting) {
            el.setAttribute("data-scene", "lit");
            io.unobserve(el);
          } else {
            el.setAttribute("data-scene", "dark");
          }
          continue;
        }
        if (e.isIntersecting) {
          el.setAttribute("data-scene", "on");
          io.unobserve(el);
        }
      }
    },
    // light it once its top is about a fifth of the way up the screen
    { rootMargin: "0px 0px -18% 0px", threshold: 0 },
  );
  scenes.forEach((s) => io.observe(s));
  return () => {
    io.disconnect();
    scenes.forEach((s) => s.removeAttribute("data-scene"));
  };
}
