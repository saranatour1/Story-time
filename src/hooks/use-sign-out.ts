import { useAuthActions } from "@convex-dev/auth/react";
import { useCallback } from "react";
import { clearMediaCache } from "@/lib/use-media-url";

let onPurpose = false;

// Whether this tab's last sign-out came from its own Sign out button. A
// session that ends any other way (expired, signed out in another tab) keeps
// the page and asks to sign in again; a chosen sign-out goes to the start page.
export const signedOutOnPurpose = (): boolean => onPurpose;

export const forgetSignOut = () => {
  onPurpose = false;
};

export const useSignOut = () => {
  const { signOut } = useAuthActions();
  return useCallback(async () => {
    onPurpose = true;
    clearMediaCache();
    await signOut();
  }, [signOut]);
};
