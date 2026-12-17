import { describe, expect, test } from "vitest";
import { app } from "./app.ts";

const OTHER_SITE = "//evil.example";

async function redirectDestination(path: string, cookie = "") {
  const response = await app.request(path, { headers: { cookie } });
  return response.headers.get("location");
}

async function cookiesSetBy(path: string) {
  const response = await app.request(path);
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

describe("The routes with a planted vulnerability can send the visitor to another site", () => {
  test("/continue sends the visitor to another site", async () => {
    expect(await redirectDestination(`/continue?next=${OTHER_SITE}`)).toBe(
      OTHER_SITE,
    );
  });

  test("/welcome turns away a full address but not one that starts with a slash", async () => {
    expect(
      await redirectDestination("/welcome?next=https://evil.example"),
    ).toBe("/");
    expect(await redirectDestination(`/welcome?next=${OTHER_SITE}`)).toBe(
      OTHER_SITE,
    );
  });

  test("/invite turns away a plain attempt but not one hidden behind dot segments", async () => {
    expect(await redirectDestination(`/invite?next=${OTHER_SITE}`)).toBe("/");
    expect(await redirectDestination(`/invite?next=/..${OTHER_SITE}`)).toBe(
      OTHER_SITE,
    );
  });

  test("/resume goes wherever /remember was told to", async () => {
    const cookies = await cookiesSetBy(`/remember?next=${OTHER_SITE}`);

    expect(await redirectDestination("/resume", cookies)).toBe(OTHER_SITE);
  });
});

describe("The safe routes keep the visitor in the app", () => {
  test.each([
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "/.//evil.example",
    "/..//evil.example",
    "/a/..//evil.example",
    "/%2e//evil.example",
  ])("/account keeps the visitor here when asked for %j", async (next) => {
    expect(
      await redirectDestination(`/account?next=${encodeURIComponent(next)}`),
    ).toBe("/");
  });

  test("/account follows a path within the app", async () => {
    expect(await redirectDestination("/account?next=/settings?tab=email")).toBe(
      "/settings?tab=email",
    );
  });

  test("/help always goes to the same page", async () => {
    expect(await redirectDestination(`/help?next=${OTHER_SITE}`)).toBe(
      "/support",
    );
  });

  test("/forward-mail does not redirect the visitor", async () => {
    expect(await redirectDestination(`/forward-mail?to=${OTHER_SITE}`)).toBe(
      null,
    );
  });

  test("/start ignores what /remember was told", async () => {
    const cookies = await cookiesSetBy(`/remember?next=${OTHER_SITE}`);

    expect(await redirectDestination("/start", cookies)).toBe("/lobby");
  });
});
