import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { parsePublicRepoUrl } from "../../src/github";

/** Reserved owner names (Requirement 18.11), matched case-insensitively by the parser. */
const RESERVED_OWNERS = [
  "orgs",
  "settings",
  "marketplace",
  "explore",
  "topics",
  "features",
  "login",
  "about",
  "sponsors",
  "apps",
];

/**
 * Valid owner (Requirement 18.7): 1–39 of `[A-Za-z0-9-]`, no leading or
 * trailing `-`, no `--`, and not a reserved name in any case.
 */
const ownerArb = fc
  .stringMatching(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/)
  .filter((o) => !o.includes("--") && !RESERVED_OWNERS.includes(o.toLowerCase()));

/**
 * Valid repo (Requirement 18.7): 1–100 of `[A-Za-z0-9._-]`, not `.` or `..`.
 * Names ending in `.git` are excluded because Requirement 18.3 strips that
 * suffix, so they cannot round-trip by design.
 */
const repoArb = fc
  .stringMatching(/^[A-Za-z0-9._-]{1,100}$/)
  .filter((r) => r !== "." && r !== ".." && !r.endsWith(".git"));

describe("parsePublicRepoUrl (property)", () => {
  // Feature: core-parser-engine, Property 14: Repo URL round-trip
  // **Validates: Requirements 18.14**
  it("parsing the canonical URL returns the same owner and repo with empty extraPath", () => {
    fc.assert(
      fc.property(ownerArb, repoArb, (owner, repo) => {
        const canonical = `https://github.com/${owner}/${repo}`;
        const result = parsePublicRepoUrl(canonical);

        expect(result).toEqual({
          ok: true,
          owner,
          repo,
          canonicalUrl: canonical,
          extraPath: "",
        });

        // Re-parsing the returned canonical URL is stable.
        if (result.ok) {
          expect(parsePublicRepoUrl(result.canonicalUrl)).toEqual(result);
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: core-parser-engine, Property 14: Repo URL round-trip
  // **Validates: Requirements 18.14**
  it("decorated canonical URLs (.git, trailing /, query, fragment) yield the same owner and repo", () => {
    const decorationArb = fc.record({
      git: fc.boolean(),
      slash: fc.boolean(),
      query: fc.option(fc.string({ maxLength: 20 }), { nil: undefined }),
      fragment: fc.option(fc.string({ maxLength: 20 }), { nil: undefined }),
    });

    fc.assert(
      fc.property(ownerArb, repoArb, decorationArb, (owner, repo, d) => {
        const canonical = `https://github.com/${owner}/${repo}`;
        const url =
          canonical +
          (d.git ? ".git" : "") +
          (d.slash ? "/" : "") +
          (d.query !== undefined ? `?${d.query}` : "") +
          (d.fragment !== undefined ? `#${d.fragment}` : "");

        // Trim (Requirement 18.1) could eat trailing whitespace from the
        // query/fragment, but that text is discarded anyway.
        const result = parsePublicRepoUrl(url);

        expect(result).toEqual({
          ok: true,
          owner,
          repo,
          canonicalUrl: canonical,
          extraPath: "",
        });
      }),
      { numRuns: 100 },
    );
  });
});
