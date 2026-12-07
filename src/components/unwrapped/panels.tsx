import { Link } from "@tanstack/react-router";
import { ArrowLeftIcon, RotateCcwIcon, Share2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { AuthImage } from "@/components/auth-image";
import { transportOf } from "@/components/event/transport";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Constellation,
  Heatmap,
  HourClock,
  MonthBars,
  TransportBars,
} from "@/components/unwrapped/charts";
import {
  BigNumber,
  CountUp,
  Headline,
  Kicker,
  NextButton,
  PhotoCard,
  Reveal,
  subtle,
} from "@/components/unwrapped/parts";
import { UserAvatar } from "@/components/user-avatar";
import { formatDay } from "@/lib/local-time";
import {
  distanceLine,
  formatDayOfYear,
  monthName,
  peakIndex,
  persona,
  plural,
  shareText,
  type UnwrappedYear,
} from "@/lib/unwrapped";
import { cn } from "@/lib/utils";

export type PanelProps = {
  seen: boolean;
  reduced: boolean;
  inverted: boolean;
  next?: () => void;
  restart: () => void;
};

// plain: the page's background. muted: a step back. inverted: primary, for
// the few panels that carry one big number.
export type Tone = "plain" | "muted" | "inverted";

export type Panel = {
  key: string;
  label: string;
  tone: Tone;
  render: (p: PanelProps) => ReactNode;
};

export const TONES: Record<Tone, string> = {
  plain: "bg-background text-foreground",
  muted: "bg-muted text-foreground",
  inverted: "bg-primary text-primary-foreground",
};

const Body = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn("relative z-10 w-full max-w-3xl", className)}>{children}</div>
);

const Stat = ({ value, label, inverted }: { value: number; label: string; inverted: boolean }) => (
  <div>
    <p className="font-serif text-3xl font-semibold tabular-nums sm:text-4xl">
      {value.toLocaleString()}
    </p>
    <p className={cn("text-sm", subtle(inverted))}>{label}</p>
  </div>
);

const SCATTER = [
  "top-[10%] left-[4%] -rotate-6 sm:left-[8%]",
  "top-[13%] right-[3%] rotate-4 sm:right-[10%]",
  "bottom-[11%] left-[6%] rotate-3 sm:left-[14%]",
  "right-[5%] bottom-[9%] -rotate-4 sm:right-[16%]",
];

const intro = (u: UnwrappedYear): Panel => ({
  key: "intro",
  label: "Your year",
  tone: "inverted",
  render: ({ seen, inverted, next }) => (
    <>
      {u.collage.slice(0, SCATTER.length).map((mediaId, i) => (
        <Reveal
          key={mediaId}
          seen={seen}
          delay={500 + i * 120}
          className={cn("absolute w-24 sm:w-36", SCATTER[i])}
        >
          <PhotoCard mediaId={mediaId} />
        </Reveal>
      ))}
      <Body className="text-center">
        <Reveal seen={seen}>
          <Kicker inverted={inverted}>Story-time</Kicker>
        </Reveal>
        <Reveal seen={seen} delay={150}>
          <h1 className="font-serif text-[clamp(5.5rem,30vw,15rem)] leading-none font-semibold tracking-tight">
            {u.year}
          </h1>
        </Reveal>
        <Reveal seen={seen} delay={350}>
          <p className={cn("font-serif text-2xl sm:text-4xl", subtle(inverted))}>
            Your year in stories, <em className="text-primary-foreground">unwrapped</em>.
          </p>
        </Reveal>
      </Body>
      <NextButton onClick={next} label="Start" />
    </>
  ),
});

const totals = (u: UnwrappedYear): Panel => ({
  key: "moments",
  label: "Moments",
  tone: "plain",
  render: ({ seen, reduced, inverted, next }) => (
    <>
      <Body>
        <Reveal seen={seen}>
          <Kicker inverted={inverted}>This year you kept</Kicker>
        </Reveal>
        <Reveal seen={seen} delay={150}>
          <BigNumber>
            <CountUp value={u.totals.moments} run={seen} reduced={reduced} />
          </BigNumber>
          <p className="font-serif text-3xl sm:text-5xl">
            {u.totals.moments === 1 ? "moment" : "moments"}
          </p>
        </Reveal>
        <Reveal seen={seen} delay={700}>
          <p className={cn("mt-6 max-w-xl text-lg text-balance sm:text-xl", subtle(inverted))}>
            across {plural(u.totals.experiences, "experience")}
            {u.totals.mine > 0 && u.totals.mine < u.totals.moments
              ? `, ${u.totals.mine.toLocaleString()} of them added by you.`
              : "."}
          </p>
        </Reveal>
        <Reveal seen={seen} delay={1000}>
          <div className="mt-10 grid grid-cols-3 gap-4 border-t pt-6">
            <Stat
              value={u.totals.photos}
              label={u.totals.photos === 1 ? "photo" : "photos"}
              inverted={inverted}
            />
            <Stat
              value={u.totals.videos}
              label={u.totals.videos === 1 ? "video" : "videos"}
              inverted={inverted}
            />
            <Stat
              value={u.totals.stops}
              label={u.totals.stops === 1 ? "stop" : "stops"}
              inverted={inverted}
            />
          </div>
        </Reveal>
      </Body>
      <NextButton onClick={next} />
    </>
  ),
});

const calendar = (u: UnwrappedYear): Panel => ({
  key: "days",
  label: "Day by day",
  tone: "muted",
  render: ({ seen, reduced, inverted, next }) => (
    <>
      <Body>
        <Reveal seen={seen}>
          <Kicker inverted={inverted}>Day by day</Kicker>
          <Headline>
            You were out making memories on{" "}
            <CountUp value={u.totals.days} run={seen} reduced={reduced} ms={900} />{" "}
            {u.totals.days === 1 ? "day" : "days"}.
          </Headline>
        </Reveal>
        <Reveal seen={seen} delay={250} className="mt-10">
          <Heatmap year={u.year} days={u.days} seen={seen} />
        </Reveal>
        {u.streak.days >= 2 && (
          <Reveal seen={seen} delay={1100}>
            <p className={cn("mt-6 text-lg text-balance", subtle(inverted))}>
              Your longest run:{" "}
              <strong className="font-semibold text-foreground">
                {u.streak.days} days in a row
              </strong>
              , from {formatDayOfYear(u.year, u.streak.from)} to{" "}
              {formatDayOfYear(u.year, u.streak.from + u.streak.days - 1)}.
            </p>
          </Reveal>
        )}
      </Body>
      <NextButton onClick={next} />
    </>
  ),
});

const months = (u: UnwrappedYear): Panel => {
  const peak = peakIndex(u.months);
  return {
    key: "months",
    label: "Month by month",
    tone: "plain",
    render: ({ seen, inverted, next }) => (
      <>
        <Body>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Month by month</Kicker>
            <Headline>{monthName(peak)} was your month.</Headline>
            <p className={cn("mt-4 text-lg", subtle(inverted))}>
              {plural(u.months[peak] ?? 0, "moment")} in {monthName(peak)} alone.
            </p>
          </Reveal>
          <Reveal seen={seen} delay={200} className="mt-10">
            <MonthBars months={u.months} seen={seen} />
          </Reveal>
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const Cover = ({
  mediaId,
  title,
  className,
}: {
  mediaId?: string;
  title: string;
  className?: string;
}) =>
  mediaId ? (
    <AuthImage
      mediaId={mediaId}
      alt=""
      className={cn("aspect-square shrink-0 rounded-lg", className)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        "grid aspect-square shrink-0 place-items-center rounded-lg bg-muted font-serif text-muted-foreground",
        className,
      )}
    >
      {Array.from(title.trim())[0]?.toUpperCase()}
    </span>
  );

const experiences = (u: UnwrappedYear): Panel => {
  const [top, ...rest] = u.experiences;
  return {
    key: "experiences",
    label: "Experiences",
    tone: "muted",
    render: ({ seen, inverted, next }) => (
      <>
        <Body>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Your experiences</Kicker>
            <Headline>
              {u.totals.experiences === 1
                ? "One experience to remember."
                : `${u.totals.experiences} experiences, one year.`}
            </Headline>
          </Reveal>
          {top && (
            <Reveal seen={seen} delay={250} className="mt-8">
              <Card className="relative flex-row items-center gap-4 px-4 transition-shadow hover:shadow-md sm:gap-6">
                <Cover
                  mediaId={top.coverMediaId}
                  title={top.title}
                  className="w-24 text-4xl sm:w-36"
                />
                <CardHeader className="min-w-0 flex-1 px-0">
                  <CardDescription>#1</CardDescription>
                  <CardTitle className="font-serif text-2xl font-semibold text-balance break-words sm:text-4xl">
                    <Link
                      to="/e/$id/story"
                      params={{ id: top.id }}
                      search={{ step: 0 }}
                      className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                      {top.title}
                    </Link>
                  </CardTitle>
                  <CardDescription>
                    {plural(top.moments, "moment")} · {plural(top.days, "day")}
                    {top.photos > 0 && ` · ${plural(top.photos, "photo")}`}
                  </CardDescription>
                </CardHeader>
              </Card>
            </Reveal>
          )}
          {rest.length > 0 && (
            <ol className="mt-3 space-y-1">
              {rest.slice(0, 4).map((e, i) => (
                <li key={e.id}>
                  <Reveal seen={seen} delay={450 + i * 120}>
                    <Link
                      to="/e/$id/story"
                      params={{ id: e.id }}
                      search={{ step: 0 }}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-background"
                    >
                      <span className="w-6 text-sm text-muted-foreground">#{i + 2}</span>
                      <Cover mediaId={e.coverMediaId} title={e.title} className="w-10 text-lg" />
                      <span className="min-w-0 flex-1 truncate font-medium">{e.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {plural(e.moments, "moment")}
                      </span>
                    </Link>
                  </Reveal>
                </li>
              ))}
            </ol>
          )}
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const distance = (u: UnwrappedYear): Panel => {
  const main = u.transports.find((t) => t.transport !== "unknown");
  const phrase =
    main && main.transport !== "unknown" ? transportOf(main.transport)?.phrase : undefined;
  return {
    key: "distance",
    label: "Distance",
    tone: "inverted",
    render: ({ seen, reduced, inverted, next }) => (
      <>
        <Body>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>On the move</Kicker>
            <BigNumber>
              <CountUp value={u.distanceKm} run={seen} reduced={reduced} />
              <span className="ml-2 text-[0.4em] tracking-normal">km</span>
            </BigNumber>
          </Reveal>
          <Reveal seen={seen} delay={500}>
            <p
              className={cn("mt-4 font-serif text-2xl text-balance sm:text-3xl", subtle(inverted))}
            >
              {distanceLine(u.distanceKm)}
              {phrase && ` Mostly ${phrase.toLocaleLowerCase()}.`}
            </p>
          </Reveal>
          {u.transports.length > 0 && (
            <Reveal seen={seen} delay={800} className="mt-10">
              <TransportBars transports={u.transports} seen={seen} />
            </Reveal>
          )}
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const places = (u: UnwrappedYear): Panel => {
  const [top, ...rest] = u.places;
  return {
    key: "places",
    label: "Places",
    tone: "plain",
    render: ({ seen, reduced, inverted, next }) => (
      <>
        <Body>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Your places</Kicker>
            <Headline>
              <CountUp value={u.totals.places} run={seen} reduced={reduced} ms={900} />{" "}
              {u.totals.places === 1 ? "place" : "places"} on the map.
            </Headline>
          </Reveal>
          {top && (
            <Reveal seen={seen} delay={300} className="mt-8 flex items-center gap-5">
              {top.mediaId && (
                <PhotoCard mediaId={top.mediaId} className="w-32 shrink-0 -rotate-2 sm:w-44" />
              )}
              <div className="min-w-0">
                <p className={cn("text-sm font-medium", subtle(inverted))}>Most visited</p>
                <p className="font-serif text-4xl leading-tight font-semibold break-words sm:text-6xl">
                  {top.name}
                </p>
                <p className={cn("mt-1", subtle(inverted))}>{plural(top.visits, "stop")}</p>
              </div>
            </Reveal>
          )}
          {rest.length > 0 && (
            <ol className="mt-8 divide-y border-y">
              {rest.map((p, i) => (
                <li key={p.name}>
                  <Reveal
                    seen={seen}
                    delay={600 + i * 120}
                    className="flex items-baseline gap-4 py-3"
                  >
                    <span className="w-6 font-serif text-2xl font-semibold text-muted-foreground">
                      {i + 2}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-serif text-2xl">{p.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {plural(p.visits, "stop")}
                    </span>
                  </Reveal>
                </li>
              ))}
            </ol>
          )}
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const sky = (u: UnwrappedYear): Panel => ({
  key: "sky",
  label: "From above",
  tone: "inverted",
  render: ({ seen, inverted, next }) => (
    <>
      <Body className="text-center">
        <Reveal seen={seen}>
          <Kicker inverted={inverted}>From above</Kicker>
          <Headline>Every stop, as a constellation.</Headline>
        </Reveal>
        <div className="mt-8 flex justify-center">
          <Constellation points={u.points} seen={seen} />
        </div>
        <Reveal seen={seen} delay={1600}>
          <p className={cn("mt-4", subtle(inverted))}>
            {plural(u.points.length, "spot")} you stood on in {u.year}.
          </p>
        </Reveal>
      </Body>
      <NextButton onClick={next} />
    </>
  ),
});

const bigDay = (u: UnwrappedYear, day: NonNullable<UnwrappedYear["busiestDay"]>): Panel => ({
  key: "big-day",
  label: "Your biggest day",
  tone: "plain",
  render: ({ seen, inverted, next }) => (
    <>
      <Body className="grid items-center gap-8 sm:grid-cols-[1fr_auto]">
        <div>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Your biggest day</Kicker>
            <Headline>
              {formatDayOfYear(u.year, day.day, { weekday: "long", day: "numeric", month: "long" })}
            </Headline>
          </Reveal>
          <Reveal seen={seen} delay={300}>
            <p className="mt-5 text-xl text-balance sm:text-2xl">
              {plural(day.moments, "moment")}
              {day.photos > 0 && ` and ${plural(day.photos, "photo")}`}
              {day.place && (
                <>
                  {" "}
                  in <strong className="font-semibold">{day.place}</strong>
                </>
              )}
              .
            </p>
            {day.title && <p className={cn("mt-2", subtle(inverted))}>From {day.title}.</p>}
          </Reveal>
        </div>
        {day.mediaId && (
          <Reveal seen={seen} delay={500} className="justify-self-center">
            <PhotoCard
              mediaId={day.mediaId}
              caption={formatDay(day.startsAt, day.tz, { day: "numeric", month: "short" })}
              className="w-56 rotate-2 sm:w-64"
            />
          </Reveal>
        )}
      </Body>
      <NextButton onClick={next} />
    </>
  ),
});

const clock = (u: UnwrappedYear): Panel => {
  const who = persona(u.hours);
  return {
    key: "clock",
    label: "Time of day",
    tone: "muted",
    render: ({ seen, inverted, next }) => (
      <>
        <Body className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Your time of day</Kicker>
            <Headline>You're a {who.name.toLocaleLowerCase()}.</Headline>
            <p className={cn("mt-4 text-lg sm:text-xl", subtle(inverted))}>{who.line}</p>
          </Reveal>
          <Reveal seen={seen} delay={200} className="justify-self-center">
            <HourClock hours={u.hours} peak={who.peak} seen={seen} />
          </Reveal>
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const people = (u: UnwrappedYear): Panel => {
  const [top, ...rest] = u.people;
  return {
    key: "people",
    label: "Your people",
    tone: "plain",
    render: ({ seen, inverted, next }) => (
      <>
        <Body>
          <Reveal seen={seen}>
            <Kicker inverted={inverted}>Your people</Kicker>
            <Headline>Who you made memories with.</Headline>
          </Reveal>
          {top && (
            <Reveal seen={seen} delay={250} className="mt-8 flex items-center gap-5">
              <UserAvatar
                mediaId={top.imageMediaId}
                imageUrl={top.imageUrl}
                name={top.name}
                className="size-24 rounded-2xl text-3xl *:rounded-2xl after:rounded-2xl sm:size-32"
              />
              <div className="min-w-0">
                <p className="font-serif text-3xl leading-tight font-semibold break-words sm:text-5xl">
                  {top.name ?? "Someone"}
                </p>
                <p className={cn("mt-1", subtle(inverted))}>
                  On {plural(top.moments, "moment")} with you.
                </p>
              </div>
            </Reveal>
          )}
          {rest.length > 0 && (
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {rest.map((p, i) => (
                <li key={p.userId}>
                  <Reveal seen={seen} delay={500 + i * 120}>
                    <Card size="sm" className="flex-row items-center gap-3 px-3">
                      <UserAvatar
                        mediaId={p.imageMediaId}
                        imageUrl={p.imageUrl}
                        name={p.name}
                        className="size-10 after:rounded-lg"
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">
                        {p.name ?? "Someone"}
                      </span>
                      <span className="text-muted-foreground">{plural(p.moments, "moment")}</span>
                    </Card>
                  </Reveal>
                </li>
              ))}
            </ul>
          )}
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const WORDS_PER_PAGE = 250;

const words = (u: UnwrappedYear): Panel => {
  const [mood, ...moods] = u.moods;
  return {
    key: "words",
    label: "In your words",
    tone: "inverted",
    render: ({ seen, reduced, inverted, next }) => (
      <>
        <Body>
          {u.totals.words > 0 && (
            <Reveal seen={seen}>
              <Kicker inverted={inverted}>In your words</Kicker>
              <BigNumber>
                <CountUp value={u.totals.words} run={seen} reduced={reduced} />
              </BigNumber>
              <p className="font-serif text-3xl sm:text-4xl">
                {u.totals.words === 1 ? "word" : "words"} written down
                {u.totals.words >= WORDS_PER_PAGE * 2 &&
                  `, about ${Math.round(u.totals.words / WORDS_PER_PAGE)} pages of a paperback`}
                .
              </p>
            </Reveal>
          )}
          {mood && (
            <Reveal seen={seen} delay={600} className="mt-12 flex flex-wrap items-end gap-6">
              <div>
                <p className={cn("text-sm font-medium", subtle(inverted))}>
                  How it felt, most of all
                </p>
                <p
                  className="text-8xl leading-none sm:text-9xl"
                  role="img"
                  aria-label={`Mood ${mood.mood}`}
                >
                  {mood.mood}
                </p>
              </div>
              {moods.map((m) => (
                <p key={m.mood} className="text-center">
                  <span className="block text-5xl">{m.mood}</span>
                  <span className={cn("text-sm", subtle(inverted))}>×{m.count}</span>
                </p>
              ))}
            </Reveal>
          )}
        </Body>
        <NextButton onClick={next} />
      </>
    ),
  };
};

const Bookend = ({ label, end }: { label: string; end: NonNullable<UnwrappedYear["first"]> }) => (
  <div className="flex flex-col items-start gap-4">
    {end.mediaId ? (
      <PhotoCard mediaId={end.mediaId} className="w-40 sm:w-52" />
    ) : (
      <span
        aria-hidden
        className="aspect-square w-40 rounded-xl bg-background ring-1 ring-foreground/10 sm:w-52"
      />
    )}
    <div>
      <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{label}</p>
      <p className="font-serif text-2xl font-semibold sm:text-3xl">
        {formatDay(end.startsAt, end.tz, { day: "numeric", month: "long" })}
      </p>
      <p className="text-muted-foreground">{[end.place, end.title].filter(Boolean).join(" · ")}</p>
    </div>
  </div>
);

const bookends = (
  first: NonNullable<UnwrappedYear["first"]>,
  last: NonNullable<UnwrappedYear["last"]>,
): Panel => ({
  key: "bookends",
  label: "First and last",
  tone: "muted",
  render: ({ seen, inverted, next }) => (
    <>
      <Body>
        <Reveal seen={seen}>
          <Kicker inverted={inverted}>First and last</Kicker>
          <Headline>How the year began, and where it ended up.</Headline>
        </Reveal>
        <div className="mt-10 grid grid-cols-2 gap-6 sm:gap-12">
          <Reveal seen={seen} delay={250}>
            <Bookend label="It started" end={first} />
          </Reveal>
          <Reveal seen={seen} delay={550}>
            <Bookend label="Most recently" end={last} />
          </Reveal>
        </div>
      </Body>
      <NextButton onClick={next} />
    </>
  ),
});

const share = async (u: UnwrappedYear) => {
  const text = shareText(u);
  try {
    if (navigator.share) {
      await navigator.share({ title: `My ${u.year} on Story-time`, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    toast.success("Copied your year to the clipboard");
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return;
    toast.error("Couldn't share that. Try again.");
  }
};

const outro = (u: UnwrappedYear): Panel => {
  const top = u.experiences[0];
  const place = u.places[0];
  const who = persona(u.hours);
  const stats: Array<[string, number]> = [
    ["Moments", u.totals.moments],
    ["Photos", u.totals.photos],
    ["Experiences", u.totals.experiences],
    ["Days out", u.totals.days],
    ["Places", u.totals.places],
    ["Kilometres", u.distanceKm],
  ];
  return {
    key: "outro",
    label: "Your year, in short",
    tone: "plain",
    render: ({ seen, restart }) => (
      <Body className="flex flex-col items-center">
        <Reveal seen={seen} className="w-full max-w-md">
          <Card className="shadow-lg">
            <CardHeader>
              <CardDescription className="text-xs font-medium tracking-wider uppercase">
                Story-time · Unwrapped
              </CardDescription>
              <CardTitle className="font-serif text-6xl leading-none font-semibold tracking-tight">
                {u.year}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                {stats.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="font-serif text-3xl font-semibold tabular-nums">
                      {value.toLocaleString()}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
            <CardFooter className="flex-col items-start gap-1 text-sm">
              {top && (
                <p>
                  <span className="text-muted-foreground">Top experience </span>
                  <span className="font-medium">{top.title}</span>
                </p>
              )}
              {place && (
                <p>
                  <span className="text-muted-foreground">Top place </span>
                  <span className="font-medium">{place.name}</span>
                </p>
              )}
              <p>
                <span className="text-muted-foreground">You're a </span>
                <span className="font-medium">{who.name.toLocaleLowerCase()}</span>
              </p>
            </CardFooter>
          </Card>
        </Reveal>
        <Reveal seen={seen} delay={300} className="mt-8 flex flex-wrap justify-center gap-2">
          <Button size="lg" onClick={() => void share(u)}>
            <Share2Icon /> Share my year
          </Button>
          <Button size="lg" variant="outline" onClick={restart}>
            <RotateCcwIcon /> Watch again
          </Button>
          <Button size="lg" variant="ghost" asChild>
            <Link to="/home">
              <ArrowLeftIcon /> Experiences
            </Link>
          </Button>
        </Reveal>
      </Body>
    ),
  };
};

const empty = (year: number): Panel => ({
  key: "empty",
  label: "Nothing yet",
  tone: "plain",
  render: ({ seen, inverted }) => (
    <Body className="text-center">
      <Reveal seen={seen}>
        <Kicker inverted={inverted}>Story-time · Unwrapped</Kicker>
        <BigNumber>{year}</BigNumber>
        <p className="mx-auto mt-4 max-w-md text-lg text-balance text-muted-foreground">
          Nothing to unwrap yet. Add a few moments to an experience from {year} and your year will
          be waiting here.
        </p>
      </Reveal>
      <Reveal seen={seen} delay={300} className="mt-8 flex flex-wrap justify-center gap-2">
        <Button size="lg" asChild>
          <Link to="/home">
            <ArrowLeftIcon /> Experiences
          </Link>
        </Button>
        <Button size="lg" variant="outline" asChild>
          <Link to="/unwrapped" search={{ year: year - 1 }}>
            See {year - 1}
          </Link>
        </Button>
      </Reveal>
    </Body>
  ),
});

// The panels a year has something to say in, in the order they play.
export const panelsFor = (u: UnwrappedYear): Panel[] => {
  if (u.totals.moments === 0) return [empty(u.year)];
  const panels: Panel[] = [intro(u), totals(u), calendar(u)];
  if (u.totals.moments >= 3) panels.push(months(u));
  if (u.experiences.length > 0) panels.push(experiences(u));
  if (u.distanceKm > 0) panels.push(distance(u));
  if (u.places.length > 0) panels.push(places(u));
  if (u.points.length >= 3) panels.push(sky(u));
  if (u.busiestDay && u.busiestDay.moments >= 2) panels.push(bigDay(u, u.busiestDay));
  panels.push(clock(u));
  if (u.people.length > 0) panels.push(people(u));
  if (u.totals.words > 0 || u.moods.length > 0) panels.push(words(u));
  if (u.first && u.last) panels.push(bookends(u.first, u.last));
  panels.push(outro(u));
  return panels;
};
