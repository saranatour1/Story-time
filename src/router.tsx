import { createRouter, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
  type FetchQueryOptions,
  type QueryKey,
} from "@tanstack/react-query";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { ConvexReactClient, useConvexAuth } from "convex/react";
import { ConvexAuthProvider, useAuthActions } from "@convex-dev/auth/react";
import { captureException } from "@databuddy/sdk";
import { useEffect } from "react";
import { authApi } from "@/lib/api";
import { signInGate } from "@/lib/queries";
import { routeTree } from "./routeTree.gen";
import { Logo, LogoSplash } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { errorKind, errorMessage } from "@/lib/errors";

export type RouterContext = {
  queryClient: QueryClient;
  prefetch: <T, K extends QueryKey>(query: FetchQueryOptions<T, Error, T, K>) => void;
};

export const getRouter = () => {
  const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);
  const convexQueries = new ConvexQueryClient(convex);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueries.hashFn(),
        queryFn: convexQueries.queryFn(),
        retry: false,
        throwOnError: true,
      },
    },
  });
  convexQueries.connect(queryClient);
  const gate = signInGate();
  const context: RouterContext = {
    queryClient,
    prefetch: (query) => gate.whenSignedIn(() => void queryClient.prefetchQuery(query)),
  };

  return createRouter({
    routeTree,
    context,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPendingComponent: LogoSplash,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    Wrap: ({ children }) => (
      <ConvexAuthProvider client={convex} api={authApi}>
        <QueryClientProvider client={queryClient}>
          <TrackSignIn onChange={gate.set} />
          {children}
        </QueryClientProvider>
      </ConvexAuthProvider>
    ),
  });
};

const TrackSignIn = ({ onChange }: { onChange: (signedIn: boolean) => void }) => {
  const { isLoading, isAuthenticated } = useConvexAuth();
  useEffect(() => {
    if (!isLoading) onChange(isAuthenticated);
  }, [isLoading, isAuthenticated, onChange]);
  return null;
};

const Message = ({ title, children }: { title: string; children: React.ReactNode }) => {
  return (
    <main className="mx-auto flex min-h-[calc(100svh-6rem)] max-w-md flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <Logo className="size-10" />
      <h1 className="font-display text-3xl tracking-tight text-balance">{title}</h1>
      {children}
    </main>
  );
};

const NotFound = () => {
  return (
    <Message title="This page doesn't exist">
      <p className="text-muted-foreground">The link may be mistyped, or the page has moved.</p>
      <Button variant="outline" asChild>
        <Link to="/">Go home</Link>
      </Button>
    </Message>
  );
};

const isErrored = (q: { state: { status: string } }) => q.state.status === "error";

// One screen for any error under a route. It says what happened when it can
// (no access, deleted, signed out), and "Try again" really retries: a query
// that failed stays failed in the cache, and react-query won't refetch it on
// the next mount once it has thrown, so the failed queries are reset first.
const RouteError = ({ error, reset }: ErrorComponentProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { signOut } = useAuthActions();
  const kind = errorKind(error);

  useEffect(() => {
    // Lost access and deleted things are states, not bugs.
    if (kind === "failed") captureException(error);
  }, [error, kind]);

  // Moving to another page also leaves this one fresh for when they come back.
  useEffect(() => () => void queryClient.resetQueries({ predicate: isErrored }), [queryClient]);

  const retry = () => {
    void queryClient.resetQueries({ predicate: isErrored });
    reset();
    void router.invalidate();
  };

  if (kind === "no-access") {
    return (
      <Message title="You no longer have access to this experience">
        <p className="text-muted-foreground">
          It may have been deleted, or its owner stopped sharing it with you.
        </p>
        <Button asChild>
          <Link to="/home">Your experiences</Link>
        </Button>
      </Message>
    );
  }
  if (kind === "signed-out") {
    return (
      <Message title="Sign in again">
        <p className="text-muted-foreground">Your session ended. Sign in to carry on.</p>
        <Button onClick={() => void signOut()}>Sign in</Button>
      </Message>
    );
  }
  return (
    <Message title={kind === "gone" ? "This is no longer here" : "Something went wrong"}>
      <p className="text-muted-foreground">{errorMessage(error)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>Try again</Button>
        <Button variant="outline" asChild>
          <Link to="/">Go home</Link>
        </Button>
      </div>
    </Message>
  );
};

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
