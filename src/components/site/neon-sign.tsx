import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * The neon sign on a night brick wall, from Asad's lab piece OPEN (ket-lab-open), in Lamp green.
 * First paint is the plain CSS sign (green tube lettering on the dark wall), which strikes on by
 * itself about a second in. The WebGL engine (src/lib/neon) loads only after the page has loaded
 * and the browser is idle, and is skipped on phones that ask for less data; wherever it is
 * missing the plain sign stays. Pull the chain (or press the switch) to turn it off and on.
 */

/** OPEN's "jade" gas: the one green in its set. */
const JADE: [number, number, number] = [0.02, 0.36, 0.12];

/** A photo of the lit sign, taken from the engine itself, shown wherever the engine is not running. */
export type NeonPoster = { wide: string; tall: string };

export function NeonSign({
  text,
  className,
  insetTop = 0,
  insetBottom = 0,
  poster,
  switchClassName,
}: {
  text: string;
  className?: string;
  /** Pixels at the top and bottom of the panel that the lettering keeps clear of (page text). */
  insetTop?: number;
  insetBottom?: number;
  poster?: NeonPoster;
  switchClassName?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"plain" | "gl">("plain");
  const [lit, setLit] = useState(true);
  const engineRef = useRef<{
    setLit(on: boolean): void;
    tug(): void;
    setInsets(top: number, bottom: number): void;
  } | null>(null);
  const insetsRef = useRef({ top: insetTop, bottom: insetBottom });
  insetsRef.current = { top: insetTop, bottom: insetBottom };
  useEffect(() => {
    engineRef.current?.setInsets(insetTop, insetBottom);
  }, [insetTop, insetBottom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dispose: (() => void) | null = null;
    let cancelled = false;
    let on = true;
    const mountedAt = performance.now();

    const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData;
    if (save) return;

    const boot = async () => {
      try {
        await Promise.race([
          document.fonts.load(`400 100px "Tilt Neon"`, text),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
        const { Engine } = await import("@/lib/neon/engine");
        if (cancelled) return;
        const engine = new Engine({
          canvas,
          calm,
          onPull: () => {
            on = !on;
            engine.setLit(on);
            setLit(on);
          },
          onLost: () => {
            setMode("plain");
            engineRef.current = null;
          },
        });
        engine.setGas(JADE, true);
        engine.setInsets(insetsRef.current.top, insetsRef.current.bottom);
        await engine.setName(text);
        if (cancelled) {
          engine.dispose();
          return;
        }
        engine.start();
        setMode("gl");
        engineRef.current = engine;
        // The sign strikes about a second after first paint, whichever version is showing then.
        const wait = calm ? 0 : Math.max(0, mountedAt + 1000 - performance.now());
        window.setTimeout(() => engine.setLit(on), wait);
        const ro = new ResizeObserver(() => engine.resize());
        ro.observe(canvas);
        // On the home deck the sign's panel goes inert while another panel is showing: stop drawing.
        const panel = canvas.closest(".lx-slide");
        const mo = new MutationObserver(() => {
          engine.offstage = !!panel?.hasAttribute("inert");
        });
        if (panel) mo.observe(panel, { attributes: true, attributeFilter: ["inert"] });
        dispose = () => {
          ro.disconnect();
          mo.disconnect();
          engine.dispose();
        };
      } catch (error) {
        console.info("[lamp] plain sign in use:", error);
        if (!cancelled) setMode("plain");
      }
    };

    // After the page has loaded and the browser is idle, so the sign never delays first paint.
    let idle = 0;
    const later = () => {
      const ric = (window as Window & { requestIdleCallback?: typeof requestIdleCallback })
        .requestIdleCallback;
      idle = ric
        ? ric(() => void boot(), { timeout: 2000 })
        : window.setTimeout(() => void boot(), 300);
    };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", later);
      window.cancelIdleCallback?.(idle);
      window.clearTimeout(idle);
      dispose?.();
      engineRef.current = null;
    };
  }, [text]);

  return (
    <div className={cn("relative isolate bg-[#07130e]", className)}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn("absolute inset-0 size-full touch-pan-y", mode === "gl" ? "" : "invisible")}
      />
      {mode === "plain" && poster && (
        <picture aria-hidden="true" className="absolute inset-0">
          <source media="(max-aspect-ratio: 1/1)" srcSet={poster.tall} />
          <img
            src={poster.wide}
            alt=""
            fetchPriority="high"
            decoding="async"
            className={cn(
              "lamp-strike size-full object-cover transition-[filter] duration-500",
              lit ? "" : "brightness-[0.32] saturate-50",
            )}
          />
        </picture>
      )}
      {mode === "plain" && !poster && (
        <div
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_50%_45%,rgb(53_242_143/0.16),transparent_62%)]"
        >
          <span
            className={cn(
              "lamp-strike font-['Tilt_Neon',system-ui,sans-serif] text-[min(28vw,11rem)] leading-none tracking-[0.035em] transition-opacity",
              lit ? "text-[#c9ffe2] opacity-100" : "text-[#35f28f] opacity-25",
            )}
            style={
              lit
                ? {
                    textShadow:
                      "0 0 6px #35f28f, 0 0 18px #35f28f, 0 0 48px rgb(53 242 143 / 0.7), 0 0 110px rgb(53 242 143 / 0.45)",
                  }
                : undefined
            }
          >
            {text}
          </span>
        </div>
      )}
      <span className="sr-only">
        A green neon sign that reads {text}, on a brick wall at night.
      </span>
      <button
        type="button"
        onClick={() => {
          const engine = engineRef.current;
          if (engine) engine.tug();
          else setLit((v) => !v);
        }}
        aria-pressed={lit}
        className={cn(
          "absolute bottom-4 right-4 z-10 min-h-11 rounded-full bg-black/45 px-4 font-mono text-[0.7rem] font-medium uppercase tracking-[0.13em] text-paper ring-1 ring-white/20 backdrop-blur-sm transition hover:ring-leaf",
          switchClassName,
        )}
      >
        {lit ? "Switch off" : "Switch on"}
      </button>
    </div>
  );
}
