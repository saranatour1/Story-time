import { ChevronDownIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AuthImage } from "@/components/auth-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Slides up into place once its panel has been reached. Reduced motion skips it.
export const Reveal = ({
  seen,
  delay = 0,
  className,
  children,
}: {
  seen: boolean;
  delay?: number;
  className?: string;
  children: ReactNode;
}) => {
  return (
    <div
      className={cn(
        "transition-[opacity,translate] duration-700 ease-out motion-reduce:transition-none",
        seen ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0",
        className,
      )}
      style={{ transitionDelay: seen ? `${delay}ms` : "0ms" }}
    >
      {children}
    </div>
  );
};

const useCountUp = (value: number, run: boolean, reduced: boolean, ms: number): number => {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!run || reduced) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, run, reduced, ms]);
  return reduced ? value : shown;
};

export const CountUp = ({
  value,
  run,
  reduced,
  ms = 1400,
  className,
}: {
  value: number;
  run: boolean;
  reduced: boolean;
  ms?: number;
  className?: string;
}) => {
  const shown = useCountUp(value, run, reduced, ms);
  return (
    <span className={cn("tabular-nums", className)}>
      <span aria-hidden>{shown.toLocaleString()}</span>
      <span className="sr-only">{value.toLocaleString()}</span>
    </span>
  );
};

// Secondary text that reads on a plain panel and on an inverted one.
export const subtle = (inverted: boolean) =>
  inverted ? "text-primary-foreground/70" : "text-muted-foreground";

export const Kicker = ({ inverted, children }: { inverted: boolean; children: ReactNode }) => {
  return (
    <p className={cn("text-xs font-medium tracking-wider uppercase", subtle(inverted))}>
      {children}
    </p>
  );
};

export const Headline = ({ children, className }: { children: ReactNode; className?: string }) => {
  return (
    <h2
      className={cn(
        "mt-2 font-serif text-4xl leading-tight font-semibold tracking-tight text-balance sm:text-6xl",
        className,
      )}
    >
      {children}
    </h2>
  );
};

export const BigNumber = ({ children, className }: { children: ReactNode; className?: string }) => {
  return (
    <p
      className={cn(
        "mt-2 font-serif text-[clamp(4.5rem,22vw,11rem)] leading-none font-semibold tracking-tight",
        className,
      )}
    >
      {children}
    </p>
  );
};

export const NextButton = ({
  onClick,
  label = "Next",
}: {
  onClick?: () => void;
  label?: string;
}) => {
  if (!onClick) return null;
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      onClick={onClick}
      aria-label={label}
      className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full text-current hover:bg-current/10 hover:text-current dark:hover:bg-current/10"
    >
      <ChevronDownIcon className="size-5 motion-safe:animate-bounce" />
    </Button>
  );
};

export const PhotoCard = ({
  mediaId,
  className,
  style,
  caption,
}: {
  mediaId: string;
  className?: string;
  style?: CSSProperties;
  caption?: string;
}) => {
  return (
    <figure
      className={cn(
        "rounded-xl bg-card p-1.5 text-card-foreground shadow-lg ring-1 ring-foreground/10",
        className,
      )}
      style={style}
    >
      <AuthImage mediaId={mediaId} alt="" className="aspect-square rounded-lg" />
      {caption && (
        <figcaption className="px-1 pt-1.5 pb-0.5 text-xs text-muted-foreground">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};
