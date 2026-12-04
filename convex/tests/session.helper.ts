/// <reference types="vite/client" />
import authTest from "@convex-dev/auth/test";
import type { TestConvex } from "convex-test";
import type { GenericSchema, SchemaDefinition } from "convex/server";
import { components } from "../_generated/api";
import type { Id } from "../_generated/dataModel";

type AnyTestConvex = TestConvex<SchemaDefinition<GenericSchema, boolean>>;

const withAuth = new WeakSet<object>();

// A token names a session, not a user, so a test signs its user in for real
// and calls with that session's identity, as the app does.
export const signedIn = async <T extends AnyTestConvex>(
  t: T,
  userId: Id<"users">,
): Promise<ReturnType<T["withIdentity"]>> => {
  if (!withAuth.has(t)) {
    authTest.registerCore(t);
    withAuth.add(t);
  }
  const tokens = await t.run((ctx) =>
    ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
      claims: { method: "test", profile: {} },
      componentPath: "test",
      userId,
      accessTokenTtlSeconds: 15 * 60,
      refreshInactivityTimeoutSeconds: 24 * 60 * 60,
      sessionMaxLifetimeSeconds: 24 * 60 * 60,
    }),
  );
  return t.withIdentity(authTest.sessionIdentity(tokens)) as ReturnType<T["withIdentity"]>;
};

export const signInAs = <T extends AnyTestConvex>(t: T) => {
  return (userId: Id<"users">) => signedIn(t, userId);
};
