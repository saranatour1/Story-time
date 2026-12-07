import { ConvexError } from "convex/values";
import { describe, expect, test } from "vite-plus/test";
import { errorCode, errorKind, errorMessage } from "@/lib/errors";

describe("errorKind tells the error screen what happened", () => {
  test("a lost experience reads as no access", () => {
    const e = new ConvexError({ code: "NOT_FOUND", message: "Experience not found" });
    expect(errorKind(e)).toBe("no-access");
    expect(errorCode(e)).toBe("NOT_FOUND");
  });

  test("anything else not found reads as gone, with its own message", () => {
    const e = new ConvexError({ code: "NOT_FOUND", message: "Moment not found" });
    expect(errorKind(e)).toBe("gone");
    expect(errorMessage(e)).toBe("Moment not found");
  });

  test("an ended session reads as signed out", () => {
    expect(
      errorKind(new ConvexError({ code: "UNAUTHENTICATED", message: "Sign in to carry on." })),
    ).toBe("signed-out");
  });

  test("plain errors and other codes are failures with a generic message", () => {
    expect(errorKind(new Error("Server Error"))).toBe("failed");
    expect(errorKind(new ConvexError({ code: "RATE_LIMITED", message: "Slow down" }))).toBe(
      "failed",
    );
    expect(errorKind(new ConvexError("Just a string"))).toBe("failed");
    expect(errorCode(new ConvexError("Just a string"))).toBeUndefined();
    expect(errorMessage(new Error("Server Error"))).toBe("Something went wrong. Please try again.");
  });
});
