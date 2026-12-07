import { ConvexError } from "convex/values";

const dataOf = (error: unknown): unknown => (error instanceof ConvexError ? error.data : undefined);

export const errorMessage = (error: unknown): string => {
  const data = dataOf(error);
  if (typeof data === "string") return data;
  if (typeof data === "object" && data !== null && "message" in data) {
    return String((data as { message: unknown }).message);
  }
  return "Something went wrong. Please try again.";
};

export const errorCode = (error: unknown): string | undefined => {
  const data = dataOf(error);
  return typeof data === "object" &&
    data !== null &&
    "code" in data &&
    typeof data.code === "string"
    ? data.code
    : undefined;
};

// What an error means for the person looking, so the screen can say so
// instead of "Something went wrong". Convex sends these codes from
// convex/lib/access.ts.
export type ErrorKind = "no-access" | "gone" | "signed-out" | "failed";

export const errorKind = (error: unknown): ErrorKind => {
  switch (errorCode(error)) {
    case "UNAUTHENTICATED":
      return "signed-out";
    case "NOT_FOUND":
      return errorMessage(error) === "Experience not found" ? "no-access" : "gone";
    default:
      return "failed";
  }
};
