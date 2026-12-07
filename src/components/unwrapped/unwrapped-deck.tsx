import { Link } from "@tanstack/react-router";
import { XIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "@/components/landing/paper";
import { Button } from "@/components/ui/button";
import { panelsFor, TONES } from "@/components/unwrapped/panels";
import type { UnwrappedYear } from "@/lib/unwrapped";
import { cn } from "@/lib/utils";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);

// One full-screen panel after another, snapping as you scroll, with a bar of
// segments on top like a story. Arrow keys, Space and Page keys move a panel.
export const UnwrappedDeck = ({ data }: { data: UnwrappedYear }) => {
  const reduced = useReducedMotion();
  const panels = useMemo(() => panelsFor(data), [data]);
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set([0]));

  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    // The panel crossing the middle of the screen is the one being read.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.panel);
          setActive(i);
          setSeen((prev) => (prev.has(i) ? prev : new Set(prev).add(i)));
        }
      },
      { root, rootMargin: "-50% 0px -50% 0px" },
    );
    for (const el of root.querySelectorAll("[data-panel]")) io.observe(el);
    return () => io.disconnect();
  }, [panels]);

  const go = useCallback(
    (i: number) => {
      const target = scroller.current?.querySelector(`[data-panel="${i}"]`);
      target?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    },
    [reduced],
  );

  useEffect(() => {
    scroller.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || typing(e.target)) return;
      const forward =
        e.key === "ArrowDown" ||
        e.key === "PageDown" ||
        e.key === "j" ||
        (e.key === " " && !e.shiftKey);
      const back =
        e.key === "ArrowUp" || e.key === "PageUp" || e.key === "k" || (e.key === " " && e.shiftKey);
      const target = forward
        ? Math.min(panels.length - 1, active + 1)
        : back
          ? Math.max(0, active - 1)
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? panels.length - 1
              : undefined;
      if (target === undefined) return;
      e.preventDefault();
      if (target !== active) go(target);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, go, panels.length]);

  const tone = panels[active]?.tone ?? "plain";

  return (
    <div className="fixed inset-0 bg-background text-foreground">
      <div
        ref={scroller}
        tabIndex={-1}
        aria-label={`Your ${data.year}, unwrapped`}
        className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none"
      >
        {panels.map((panel, i) => (
          <section
            key={panel.key}
            data-panel={i}
            aria-label={panel.label}
            className={cn(
              "relative flex min-h-svh snap-start snap-always flex-col items-center justify-center overflow-hidden px-6 pt-24 pb-24 sm:px-10",
              TONES[panel.tone],
            )}
          >
            {panel.render({
              seen: reduced || seen.has(i),
              reduced,
              inverted: panel.tone === "inverted",
              next: i < panels.length - 1 ? () => go(i + 1) : undefined,
              restart: () => go(0),
            })}
          </section>
        ))}
      </div>

      <header
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-20 transition-colors duration-500",
          tone === "inverted" ? "text-primary-foreground" : "text-foreground",
        )}
      >
        {panels.length > 1 && (
          <nav aria-label="Panels" className="mx-auto flex max-w-3xl gap-1 px-4 pt-2">
            {panels.map((panel, i) => (
              <button
                key={panel.key}
                type="button"
                aria-label={panel.label}
                aria-current={i === active ? "step" : undefined}
                onClick={() => go(i)}
                className="pointer-events-auto flex-1 py-2"
              >
                <span className="block h-1 overflow-hidden rounded-full bg-current/20">
                  <span
                    className={cn(
                      "block h-full origin-left rounded-full bg-current transition-transform duration-500 motion-reduce:transition-none",
                      i <= active ? "scale-x-100" : "scale-x-0",
                    )}
                  />
                </span>
              </button>
            ))}
          </nav>
        )}
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4">
          <p className="text-xs font-medium tracking-wider uppercase">{data.year} · Unwrapped</p>
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="pointer-events-auto text-current hover:bg-current/10 hover:text-current dark:hover:bg-current/10"
          >
            <Link to="/home" aria-label="Close">
              <XIcon />
            </Link>
          </Button>
        </div>
      </header>
    </div>
  );
};
