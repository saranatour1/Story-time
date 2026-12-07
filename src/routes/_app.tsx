import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppBreadcrumb } from "@/components/app-breadcrumb";
import { AppSidebar } from "@/components/app-sidebar";
import { LogoSplash } from "@/components/logo";
import { SignInScreen } from "@/components/sign-in-screen";
import { forgetSignOut, signedOutOnPurpose } from "@/hooks/use-sign-out";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { queries } from "@/lib/queries";
import { clearMediaCache } from "@/lib/use-media-url";

const AppLayout = () => {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const [wasSignedIn, setWasSignedIn] = useState(false);
  const lost = wasSignedIn && !isLoading && !isAuthenticated && !signedOutOnPurpose();
  useEffect(() => {
    if (isAuthenticated) {
      setWasSignedIn(true);
      forgetSignOut();
    }
  }, [isAuthenticated]);
  useEffect(() => {
    if (!lost) return;
    clearMediaCache();
    toast.info("You were signed out. Sign in to carry on.", { id: "signed-out" });
  }, [lost]);

  if (isLoading) return <LogoSplash />;
  if (!isAuthenticated) {
    // A session that ended by itself keeps this URL, so signing in comes
    // straight back to it. Only the Sign out button leaves for the start page.
    return wasSignedIn && signedOutOnPurpose() ? <Navigate to="/" replace /> : <SignInScreen />;
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="flex h-12 items-center gap-2 border-b px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <AppBreadcrumb />
        </header>
        <div className="flex flex-1 flex-col p-4 md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
};

export const Route = createFileRoute("/_app")({
  loader: ({ context: { prefetch } }) => {
    prefetch(queries.users.getCurrentUser());
    prefetch(queries.events.listMine());
  },
  component: AppLayout,
});
