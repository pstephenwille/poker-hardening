import { describe, expect, test } from "vitest";
import {
  componentOf,
  PLANTED_IN_FRONTEND,
} from "../planted/practice-frontend-cases.ts";
import { routeOf, routesAnswered } from "../planted/right-answers.ts";
import { practiceAppCandidates } from "../testing/practice-app.ts";
import { practiceFrontendCandidates } from "../testing/practice-frontend.ts";
import { temporaryFolder } from "../testing/temporary-folder.ts";
import { findCandidates } from "./find-candidates.ts";

describe("The candidates found in the practice app", () => {
  test("the practice app has exactly the planted candidates", () => {
    const routes = practiceAppCandidates().map(routeOf);

    expect(routes.sort()).toEqual(routesAnswered("finding", "cleared").sort());
  });

  test("a path runs from the source to the sink through a check in another file", () => {
    const candidate = practiceAppCandidates().find(
      (found) => routeOf(found) === "/account",
    );

    expect(candidate?.path[0]).toEqual(candidate?.source);
    expect(candidate?.path.at(-1)).toEqual(candidate?.sink);
    expect(candidate?.path.map((place) => place.file)).toContain(
      "src/same-app-path.ts",
    );
  });
});

describe("A candidate that can be reached by several paths", () => {
  test("the path shown is the shortest one", () => {
    const place = (name: string, line: number) =>
      `${name}\tmain.ts\t${line}\t1\t${line}\t2\n`;
    const folder = temporaryFolder({
      "node.facts": ["input", "detour", "more", "destination"]
        .map((name, index) => place(name, index + 1))
        .join(""),
      "flow.facts":
        "input\tdetour\ndetour\tmore\nmore\tdestination\ninput\tdestination\n",
      "source.facts": "input\n",
      "sink.facts": "destination\topen-redirect\n",
      "cookieWrite.facts": "",
      "cookieRead.facts": "",
      "recognizedSanitizer.facts": "",
      "callArgument.facts": "",
      "callResult.facts": "",
    });

    const [candidate] = findCandidates(folder, folder);

    expect(candidate?.path.map((step) => step.id)).toEqual([
      "input",
      "destination",
    ]);
  });
});

describe("A browser navigation that a query string value reaches", () => {
  test("is a candidate of each kind of its sink", () => {
    const place = (name: string, line: number) =>
      `${name}\tmain.ts\t${line}\t1\t${line}\t2\n`;
    const folder = temporaryFolder({
      "node.facts": place("input", 1) + place("navigation", 2),
      "flow.facts": "input\tnavigation\n",
      "source.facts": "input\n",
      "sink.facts": "navigation\topen-redirect\nnavigation\txss\n",
      "cookieWrite.facts": "",
      "cookieRead.facts": "",
      "recognizedSanitizer.facts": "",
      "callArgument.facts": "",
      "callResult.facts": "",
    });

    const candidates = findCandidates(folder, folder);

    expect(
      candidates.map(({ kind, path }) => [
        kind,
        path.map((step) => step.id).join(" → "),
      ]),
    ).toEqual([
      ["open-redirect", "input → navigation"],
      ["xss", "input → navigation"],
    ]);
  });
});

describe("The candidates found in the practice frontend", () => {
  test("HTML written from the page's URL is a candidate only where it was planted, and text isn't", () => {
    const components = practiceFrontendCandidates()
      .filter((candidate) => candidate.kind === "xss")
      .map((candidate) => componentOf(candidate.source));

    expect(components).toEqual(
      expect.arrayContaining(["EscapedNote", "PhotoCaption", "SectionTitle"]),
    );
    expect(components).not.toContain("Greeting");
    expect(components).not.toContain("ThemeLabel");
  });
  test("a navigation from the page's URL is a candidate of both kinds, and a link isn't a candidate", () => {
    const cases = practiceFrontendCandidates().map(
      (candidate) => `${componentOf(candidate.source)} ${candidate.kind}`,
    );

    expect(cases).toEqual(
      expect.arrayContaining([
        "ContinueButton open-redirect",
        "ContinueButton xss",
        "ReturnButton open-redirect",
        "ReturnButton xss",
        "StayInApp open-redirect",
        "StayInApp xss",
      ]),
    );
    expect(cases.join("\n")).not.toContain("ExternalLink");
  });
  test("a value passed to a component that writes it as HTML is a candidate, through the prop", () => {
    const profileBio = practiceFrontendCandidates().find(
      (candidate) => componentOf(candidate.source) === "ProfileBio",
    );

    expect(profileBio?.kind).toBe("xss");
    expect(profileBio?.path.map((place) => place.file)).toEqual(
      expect.arrayContaining(["src/profile-bio.tsx", "src/banner.tsx"]),
    );
  });
  test("the practice frontend has exactly the planted candidates", () => {
    const cases = new Set(
      practiceFrontendCandidates().map(
        (candidate) => `${componentOf(candidate.source)} ${candidate.kind}`,
      ),
    );
    const planted = PLANTED_IN_FRONTEND.filter(({ answer }) =>
      ["finding", "cleared"].includes(answer),
    ).map(({ component, kind }) => `${component} ${kind}`);

    expect([...cases].sort()).toEqual(planted.sort());
  });
});
