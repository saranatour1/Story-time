import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useConvexAuth } from "convex/react";
import { lazy, Suspense } from "react";
import { z } from "zod";
import { Logo } from "@/components/logo";
import { SignInScreen } from "@/components/sign-in-screen";
import { useDocumentTitle } from "@/hooks/use-document-title";
import { queries } from "@/lib/queries";
import { seasonYear } from "@/lib/unwrapped";

const UnwrappedDeck = lazy(() =>
  import("@/components/unwrapped/unwrapped-deck").then((m) => ({ default: m.UnwrappedDeck })),
);

const search = z.object({
  year: z.number().int().min(1970).max(9999).optional().catch(undefined),
});

const Unwrapping = ({ year }: { year: number }) => {
  return (
    <main className="fixed inset-0 grid place-items-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-4 text-center">
        <Logo className="size-10 motion-safe:animate-pulse" />
        <p className="font-serif text-2xl text-muted-foreground">Unwrapping your {year}…</p>
      </div>
    </main>
  );
};

const UnwrappedPage = () => {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { year: picked } = Route.useSearch();
  const year = picked ?? seasonYear(new Date());
  const { data } = useQuery(queries.unwrapped.year(isAuthenticated ? { year } : "skip"));
  useDocumentTitle(`${year} Unwrapped · Story-time`);

  if (isLoading) return <Unwrapping year={year} />;
  if (!isAuthenticated || data === null) return <SignInScreen />;
  if (data === undefined) return <Unwrapping year={year} />;
  return (
    <Suspense fallback={<Unwrapping year={year} />}>
      <UnwrappedDeck key={year} data={data} />
    </Suspense>
  );
};

export const Route = createFileRoute("/unwrapped")({
  validateSearch: search,
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: ({ context: { prefetch }, deps }) => {
    prefetch(queries.unwrapped.year({ year: deps.year ?? seasonYear(new Date()) }));
  },
  component: UnwrappedPage,
});
