import { components, internal } from "./_generated/api";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupGithub } from "@convex-dev/auth/methods/github/server";
import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";
import { appOrigins } from "./lib/appUrl";

const DAY_SECONDS = 24 * 60 * 60;

const core = setupConvexAuth({
  component: components.auth,
  accessTokenTtlSeconds: 15 * 60,
  refreshInactivityTimeoutSeconds: 30 * DAY_SECONDS,
  sessionMaxLifetimeSeconds: 365 * DAY_SECONDS,
});
export const { signOut, refreshSession, isAuthenticated } = core;

const allowedRedirectOrigins = appOrigins();

export const { startSignInWithGithub, completeSignInWithGithub } = setupGithub(core, {
  component: components.authGithub,
  allowedRedirectOrigins,
}).attachUserCallbacks({
  createUser: internal.model.users.createGithubUser,
  onSignIn: internal.model.users.saveOauthProfile,
});

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(core, {
  component: components.authGoogle,
  allowedRedirectOrigins,
}).attachUserCallbacks({
  createUser: internal.model.users.createGoogleUser,
  onSignIn: internal.model.users.saveOauthProfile,
});

export const { signUpWithUsernamePassword } = setupUsernamePassword(core, {
  component: components.authPassword,
  usernameComponent: components.authUsername,
}).attachUserCallbacks({ createUser: internal.model.users.createGuestUser });
