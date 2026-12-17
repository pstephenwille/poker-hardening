import { expect, test } from "vitest";
import { app } from "./app.ts";

const OTHER_SITE = "//evil.example";

async function redirectDestination(path: string) {
  const response = await app.request(path);
  return response.headers.get("location");
}

test("/continue sends the visitor to another site", async () => {
  expect(await redirectDestination(`/continue?next=${OTHER_SITE}`)).toBe(
    OTHER_SITE,
  );
});

test("/welcome turns away a full address but not one that starts with a slash", async () => {
  expect(await redirectDestination("/welcome?next=https://evil.example")).toBe(
    "/",
  );
  expect(await redirectDestination(`/welcome?next=${OTHER_SITE}`)).toBe(
    OTHER_SITE,
  );
});
