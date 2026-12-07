import { transportOf } from "@/components/event/transport";
import {
  formatDayOfYear,
  heatLevel,
  heatmapCells,
  hourName,
  monthName,
  plural,
  type UnwrappedYear,
} from "@/lib/unwrapped";
import { cn } from "@/lib/utils";

const HEAT = [
  "bg-current/10",
  "bg-current/30",
  "bg-current/50",
  "bg-current/75",
  "bg-current",
] as const;

export const Heatmap = ({ year, days, seen }: { year: number; days: number[]; seen: boolean }) => {
  const cells = heatmapCells(year, days);
  const lead = cells.length - days.length;
  const weeks = Math.ceil(cells.length / 7);
  const max = Math.max(...days);
  const columns = { gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` };
  const monthStarts = Array.from({ length: 12 }, (_, month) => {
    const day = (Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
    return { month, column: Math.floor((lead + day) / 7) };
  });

  return (
    <figure className="w-full">
      <div aria-hidden className="mb-1.5 grid text-[10px] opacity-60" style={columns}>
        {monthStarts.map(({ month, column }) => (
          <span key={month} style={{ gridColumnStart: column + 1 }} className="whitespace-nowrap">
            {monthName(month, "short")}
          </span>
        ))}
      </div>
      <div
        role="img"
        aria-label={`${plural(days.filter((n) => n > 0).length, "day")} with moments in ${year}`}
        className="grid grid-flow-col grid-rows-7 gap-[2px] sm:gap-[3px]"
        style={columns}
      >
        {cells.map((n, i) =>
          n === null ? (
            <span key={i} />
          ) : (
            <span
              key={i}
              title={`${plural(n, "moment")} on ${formatDayOfYear(year, i - lead)}`}
              className={cn(
                "aspect-square rounded-[2px] transition-[opacity,scale] duration-500 motion-reduce:transition-none",
                HEAT[heatLevel(n, max)],
                seen ? "scale-100 opacity-100" : "scale-50 opacity-0",
              )}
              style={{ transitionDelay: seen ? `${Math.floor(i / 7) * 14}ms` : "0ms" }}
            />
          ),
        )}
      </div>
      <figcaption className="mt-3 flex items-center justify-end gap-1.5 text-[11px] opacity-60">
        Less
        {HEAT.map((c) => (
          <span key={c} aria-hidden className={cn("size-2.5 rounded-[2px]", c)} />
        ))}
        More
      </figcaption>
    </figure>
  );
};

export const MonthBars = ({ months, seen }: { months: number[]; seen: boolean }) => {
  const max = Math.max(1, ...months);
  const peak = months.indexOf(Math.max(...months));
  return (
    <figure className="w-full">
      <div
        role="img"
        aria-label={months.map((n, m) => `${monthName(m)}: ${n}`).join(", ")}
        className="flex h-48 items-end gap-1.5 sm:h-64 sm:gap-3"
      >
        {months.map((n, m) => (
          <div key={m} className="flex h-full flex-1 flex-col justify-end">
            <span
              aria-hidden
              className={cn(
                "mb-1 text-center text-[11px] font-semibold tabular-nums transition-opacity duration-500",
                seen && m === peak ? "opacity-100" : "opacity-0",
              )}
              style={{ transitionDelay: seen ? "900ms" : "0ms" }}
            >
              {n}
            </span>
            <span
              aria-hidden
              className={cn(
                "block origin-bottom rounded-t-md transition-transform duration-700 ease-out motion-reduce:transition-none",
                m === peak ? "bg-current" : "bg-current/20",
                seen ? "scale-y-100" : "scale-y-0",
              )}
              style={{
                height: `${Math.max(n > 0 ? 4 : 1, (n / max) * 100)}%`,
                transitionDelay: seen ? `${m * 50}ms` : "0ms",
              }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex gap-1.5 text-center text-xs opacity-60 sm:gap-3">
        {months.map((_, m) => (
          <span key={m} className={cn("flex-1", m === peak && "font-bold opacity-100")}>
            {monthName(m, "narrow")}
          </span>
        ))}
      </div>
    </figure>
  );
};

const CLOCK = 150;
const INNER = 40;
const REACH = 72;

export const HourClock = ({
  hours,
  peak,
  seen,
}: {
  hours: number[];
  peak: number;
  seen: boolean;
}) => {
  const max = Math.max(1, ...hours);
  const at = (h: number, r: number): [number, number] => {
    const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
    return [CLOCK + Math.cos(a) * r, CLOCK + Math.sin(a) * r];
  };
  return (
    <svg
      viewBox={`0 0 ${CLOCK * 2} ${CLOCK * 2}`}
      role="img"
      aria-label={`Most moments around ${hourName(peak)}`}
      className="size-64 sm:size-80"
    >
      <circle cx={CLOCK} cy={CLOCK} r={INNER - 6} className="fill-current opacity-10" />
      {hours.map((n, h) => {
        const [x1, y1] = at(h, INNER);
        const [x2, y2] = at(h, INNER + Math.max(3, (n / max) * REACH));
        return (
          <line
            key={h}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            strokeWidth={h === peak ? 10 : 7}
            strokeLinecap="round"
            className={cn(
              "stroke-current transition-opacity duration-500",
              seen
                ? h === peak
                  ? "opacity-100"
                  : n > 0
                    ? "opacity-45"
                    : "opacity-10"
                : "opacity-0",
            )}
            style={{ transitionDelay: seen ? `${h * 35}ms` : "0ms" }}
          />
        );
      })}
      {[0, 6, 12, 18].map((h) => {
        const [x, y] = at(h, INNER + REACH + 16);
        return (
          <text
            key={h}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            className="fill-current text-[11px] font-medium opacity-60"
          >
            {hourName(h)}
          </text>
        );
      })}
    </svg>
  );
};

const SKY_W = 400;
const SKY_H = 260;
const SKY_PAD = 24;

export const Constellation = ({
  points,
  seen,
}: {
  points: UnwrappedYear["points"];
  seen: boolean;
}) => {
  const k = Math.cos(((points.reduce((n, p) => n + p.lat, 0) / points.length) * Math.PI) / 180);
  const xs = points.map((p) => p.lng * k);
  const ys = points.map((p) => -p.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, ((y1 - y0) * SKY_W) / SKY_H, 1e-3);
  const scale = (SKY_W - 2 * SKY_PAD) / span;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  return (
    <svg
      viewBox={`0 0 ${SKY_W} ${SKY_H}`}
      role="img"
      aria-label={`${plural(points.length, "spot")} you stopped at, seen from above`}
      className="max-h-[50svh] w-full max-w-3xl"
    >
      <defs>
        <radialGradient id="unwrapped-star">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.5" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {xs.map((x, i) => {
        const px = SKY_W / 2 + (x - cx) * scale;
        const py = SKY_H / 2 + ((ys[i] ?? 0) - cy) * scale;
        return (
          <g
            key={i}
            className={cn(
              "transition-opacity duration-700 motion-reduce:transition-none",
              seen ? "opacity-100" : "opacity-0",
            )}
            style={{ transitionDelay: seen ? `${(i * 37) % 1500}ms` : "0ms" }}
          >
            <circle cx={px} cy={py} r={7} fill="url(#unwrapped-star)" />
            <circle cx={px} cy={py} r={1.6} className="fill-current" />
          </g>
        );
      })}
    </svg>
  );
};

export const TransportBars = ({
  transports,
  seen,
}: {
  transports: UnwrappedYear["transports"];
  seen: boolean;
}) => {
  const max = Math.max(1, ...transports.map((t) => t.km));
  return (
    <ul className="w-full space-y-3">
      {transports.slice(0, 5).map((t, i) => {
        const known = t.transport === "unknown" ? undefined : transportOf(t.transport);
        const Icon = known?.icon;
        return (
          <li key={t.transport} className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-current/10">
              {Icon ? (
                <Icon className="size-4" />
              ) : (
                <span className="size-1.5 rounded-full bg-current" />
              )}
            </span>
            <span className="w-28 shrink-0 text-sm font-medium">{known?.label ?? "Unsaid"}</span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-current/15">
              <span
                className={cn(
                  "block h-full origin-left rounded-full bg-current transition-transform duration-700 ease-out motion-reduce:transition-none",
                  seen ? "scale-x-100" : "scale-x-0",
                )}
                style={{
                  width: `${Math.max(2, (t.km / max) * 100)}%`,
                  transitionDelay: seen ? `${300 + i * 120}ms` : "0ms",
                }}
              />
            </span>
            <span className="w-20 shrink-0 text-right text-sm tabular-nums">
              {t.km.toLocaleString()} km
            </span>
          </li>
        );
      })}
    </ul>
  );
};
