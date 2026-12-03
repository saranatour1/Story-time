/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import aggregateTest from "@convex-dev/aggregate/test";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { AGGREGATES } from "../lib/aggregates";
import { afterEach, expect, test } from "vite-plus/test";
import { internal } from "../_generated/api";
import schema from "../schema";

const modules = import.meta.glob(["../**/*.ts", "../**/*.js", "!../**/*.test.ts"]);
const args = { method: { name: "usernamePassword" as const, profile: {} } };

afterEach(() => {
  delete process.env.ALLOW_ANONYMOUS_SIGNIN;
  delete process.env.APP_URL;
});

test("guest sign-up is rejected unless the deployment allows it", async () => {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  for (const name of AGGREGATES) aggregateTest.register(t, name);
  await expect(t.mutation(internal.model.users.createGuestUser, args)).rejects.toThrow(
    "Guest sign-in is disabled.",
  );

  process.env.ALLOW_ANONYMOUS_SIGNIN = "true";
  await expect(t.mutation(internal.model.users.createGuestUser, args)).resolves.toBeTruthy();
});

test("guest sign-up needs every app origin to be local, not just the flag", async () => {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  for (const name of AGGREGATES) aggregateTest.register(t, name);
  process.env.ALLOW_ANONYMOUS_SIGNIN = "true";
  process.env.APP_URL = "https://story.example.com";
  await expect(t.mutation(internal.model.users.createGuestUser, args)).rejects.toThrow(
    "Guest sign-in is disabled.",
  );

  process.env.APP_URL = "http://localhost:3000, http://127.0.0.1:5173";
  await expect(t.mutation(internal.model.users.createGuestUser, args)).resolves.toBeTruthy();
});
