import { describe, expect, it } from "vitest";
import { parsePublicRepoUrl } from "../../src/github";
import type { RepoUrlErrorCode, RepoUrlResult } from "../../src/github";

/** Asserts success and returns the narrowed result. */
function expectOk(input: string): Extract<RepoUrlResult, { ok: true }> {
  const result = parsePublicRepoUrl(input);
  if (!result.ok) {
    throw new Error(`expected ok for ${JSON.stringify(input)}, got ${result.error.code}`);
  }
  return result;
}

/** Asserts failure with `code` and a non-empty message that does not echo the input. */
function expectError(input: string, code: RepoUrlErrorCode): void {
  const result = parsePublicRepoUrl(input);
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.error.code).toBe(code);
  expect(typeof result.error.message).toBe("string");
  expect(result.error.message.length).toBeGreaterThan(0);
  const trimmed = input.trim();
  if (trimmed.length > 0) expect(result.error.message).not.toContain(trimmed);
}

describe("parsePublicRepoUrl: accepted URLs (Requirement 18.2)", () => {
  it("parses a plain repo URL", () => {
    expect(parsePublicRepoUrl("https://github.com/octo/hello")).toEqual({
      ok: true,
      owner: "octo",
      repo: "hello",
      canonicalUrl: "https://github.com/octo/hello",
      extraPath: "",
    });
  });

  it("accepts www.github.com and canonicalizes to github.com", () => {
    expect(expectOk("https://www.github.com/octo/hello").canonicalUrl).toBe(
      "https://github.com/octo/hello",
    );
  });

  it("matches scheme and host case-insensitively but preserves owner/repo case", () => {
    const r = expectOk("HTTPS://WWW.GitHub.COM/OctoCat/Hello-World");
    expect(r.owner).toBe("OctoCat");
    expect(r.repo).toBe("Hello-World");
    expect(r.canonicalUrl).toBe("https://github.com/OctoCat/Hello-World");
  });

  it("trims leading and trailing whitespace (Requirement 18.1)", () => {
    const r = expectOk("  \t\n https://github.com/a/b \r\n\t ");
    expect(r.canonicalUrl).toBe("https://github.com/a/b");
  });
});

describe("parsePublicRepoUrl: .git suffix (Requirement 18.3)", () => {
  it("strips .git from the repo", () => {
    const r = expectOk("https://github.com/a/b.git");
    expect(r.repo).toBe("b");
    expect(r.canonicalUrl).toBe("https://github.com/a/b");
  });

  it("strips .git when followed by a slash, query, or fragment", () => {
    expect(expectOk("https://github.com/a/b.git/").repo).toBe("b");
    expect(expectOk("https://github.com/a/b.git?x=1").repo).toBe("b");
    expect(expectOk("https://github.com/a/b.git#readme").repo).toBe("b");
  });

  it("strips the suffix only once", () => {
    expect(expectOk("https://github.com/a/b.git.git").repo).toBe("b.git");
  });

  it("matches .git case-sensitively", () => {
    expect(expectOk("https://github.com/a/b.GIT").repo).toBe("b.GIT");
  });

  it("rejects a repo segment that is only .git", () => {
    expectError("https://github.com/a/.git", "invalid-repo-path");
  });
});

describe("parsePublicRepoUrl: trailing slash, query, fragment (Requirement 18.4)", () => {
  it.each([
    "https://github.com/a/b/",
    "https://github.com/a/b?tab=readme",
    "https://github.com/a/b#readme",
    "https://github.com/a/b/?tab=readme#top",
    "https://github.com/a/b?",
    "https://github.com/a/b#",
  ])("ignores extras in %s", (input) => {
    const r = expectOk(input);
    expect(r.canonicalUrl).toBe("https://github.com/a/b");
    expect(r.extraPath).toBe("");
  });

  it("does not treat a slash inside the query as path", () => {
    expect(expectOk("https://github.com/a/b?next=/tree/main").extraPath).toBe("");
  });
});

describe("parsePublicRepoUrl: extraPath (Requirements 18.5, 18.6)", () => {
  it("returns /tree/main for a tree URL", () => {
    const r = expectOk("https://github.com/a/b/tree/main");
    expect(r.extraPath).toBe("/tree/main");
    expect(r.canonicalUrl).toBe("https://github.com/a/b");
  });

  it("drops empty segments from extraPath", () => {
    expect(expectOk("https://github.com/a/b//tree//main/").extraPath).toBe("/tree/main");
  });

  it("excludes query and fragment from extraPath", () => {
    expect(expectOk("https://github.com/a/b/blob/main/README.md?plain=1#L3").extraPath).toBe(
      "/blob/main/README.md",
    );
  });

  it("returns an empty extraPath when only empty segments follow the repo", () => {
    expect(expectOk("https://github.com/a/b///").extraPath).toBe("");
  });
});

describe("parsePublicRepoUrl: owner and repo rules (Requirements 18.7, 18.11)", () => {
  it("accepts a 39-character owner and rejects a 40-character owner", () => {
    expect(expectOk(`https://github.com/${"a".repeat(39)}/b`).owner).toBe("a".repeat(39));
    expectError(`https://github.com/${"a".repeat(40)}/b`, "invalid-repo-path");
  });

  it("accepts a 100-character repo and rejects a 101-character repo", () => {
    expect(expectOk(`https://github.com/a/${"r".repeat(100)}`).repo).toBe("r".repeat(100));
    expectError(`https://github.com/a/${"r".repeat(101)}`, "invalid-repo-path");
  });

  it("validates repo length after stripping .git", () => {
    expect(expectOk(`https://github.com/a/${"r".repeat(100)}.git`).repo).toBe("r".repeat(100));
  });

  it.each(["a", "A1", "my-org", "a-b-c", "0"])("accepts owner %s", (owner) => {
    expect(expectOk(`https://github.com/${owner}/b`).owner).toBe(owner);
  });

  it.each(["-abc", "abc-", "-", "a--b", "a_b", "a.b", "a%2Db", "ä"])(
    "rejects owner %s",
    (owner) => {
      expectError(`https://github.com/${owner}/b`, "invalid-repo-path");
    },
  );

  it.each(["b", "my.repo_name-1", ".github", "-lead", "trail-", "a--b", "..."])(
    "accepts repo %s",
    (repo) => {
      expect(expectOk(`https://github.com/a/${repo}`).repo).toBe(repo);
    },
  );

  it.each([".", "..", "b c", "b%20c", "b!", "b@c", "b~c"])("rejects repo %s", (repo) => {
    expectError(`https://github.com/a/${repo}`, "invalid-repo-path");
  });

  it.each([
    "https://github.com",
    "https://github.com/",
    "https://github.com/a",
    "https://github.com/a/",
    "https://github.com/a?x=b",
    "https://github.com//a/b",
    "https://github.com/a//b",
  ])("rejects missing owner or repo in %s", (input) => {
    expectError(input, "invalid-repo-path");
  });

  it.each([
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
  ])("rejects reserved owner %s", (owner) => {
    expectError(`https://github.com/${owner}/b`, "invalid-repo-path");
  });

  it("matches reserved owners case-insensitively", () => {
    expectError("https://github.com/Orgs/b", "invalid-repo-path");
    expectError("https://github.com/SETTINGS/b", "invalid-repo-path");
  });

  it("does not reserve names that only contain a reserved word", () => {
    expect(expectOk("https://github.com/orgs-team/b").owner).toBe("orgs-team");
  });
});

describe("parsePublicRepoUrl: unsupported-scheme (Requirement 18.8)", () => {
  it.each([
    "http://github.com/a/b",
    "github.com/a/b",
    "www.github.com/a/b",
    "//github.com/a/b",
    "ftp://github.com/a/b",
    "ssh://git@github.com/a/b.git",
    "git@github.com:a/b.git",
    "httpss://github.com/a/b",
    "",
    "   ",
  ])("rejects %j", (input) => {
    expectError(input, "unsupported-scheme");
  });

  it("reports non-string input as unsupported-scheme without throwing", () => {
    for (const value of [null, undefined, 42, {}, ["https://github.com/a/b"]]) {
      const result = parsePublicRepoUrl(value as unknown as string);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe("unsupported-scheme");
    }
  });
});

describe("parsePublicRepoUrl: unsupported-host (Requirement 18.9)", () => {
  it.each([
    "https://gitlab.com/a/b",
    "https://api.github.com/a/b",
    "https://gist.github.com/a/b",
    "https://github.com.evil.example/a/b",
    "https://evilgithub.com/a/b",
    "https://github.com./a/b",
    "https:github.com/a/b",
    "https:/github.com/a/b",
    "https:///a/b",
    "https://",
  ])("rejects host in %s", (input) => {
    expectError(input, "unsupported-host");
  });

  it.each([
    "https://github.com:443/a/b",
    "https://github.com:8080/a/b",
    "https://github.com:/a/b",
    "https://www.github.com:443/a/b",
  ])("rejects explicit port in %s", (input) => {
    expectError(input, "unsupported-host");
  });
});

describe("parsePublicRepoUrl: credentials-not-allowed (Requirement 18.10)", () => {
  it.each([
    "https://user@github.com/a/b",
    "https://user:pass@github.com/a/b",
    "https://ghp_token123@github.com/a/b",
    "https://:pass@github.com/a/b",
    "https://@github.com/a/b",
  ])("rejects userinfo in %s", (input) => {
    expectError(input, "credentials-not-allowed");
  });

  it("does not echo pasted credentials in the error message", () => {
    const result = parsePublicRepoUrl("https://alice:s3cr3tP4ss@github.com/a/b");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("credentials-not-allowed");
    expect(result.error.message).not.toContain("s3cr3tP4ss");
    expect(result.error.message).not.toContain("alice");
  });

  it("treats @ after the authority as part of the path, not userinfo", () => {
    expectError("https://github.com/a@b/c", "invalid-repo-path");
  });
});

describe("parsePublicRepoUrl: too-long (Requirement 18.12)", () => {
  const prefix = "https://github.com/a/b/";

  it("accepts a trimmed input of exactly 2048 characters", () => {
    const input = prefix + "x".repeat(2048 - prefix.length);
    expect(input.length).toBe(2048);
    expect(expectOk(input).extraPath).toBe(`/${"x".repeat(2048 - prefix.length)}`);
  });

  it("rejects a trimmed input of 2049 characters", () => {
    expectError(prefix + "x".repeat(2049 - prefix.length), "too-long");
  });

  it("applies the cap after trimming", () => {
    const body = prefix + "x".repeat(2048 - prefix.length);
    expectOk(`   ${body}   `);
  });
});

describe("parsePublicRepoUrl: first-error-wins ordering (Requirement 18.13)", () => {
  const long = "x".repeat(2100);

  it.each<[string, RepoUrlErrorCode]>([
    // too-long beats everything
    [`http://user:pass@gitlab.com:1/-bad/${long}`, "too-long"],
    // unsupported-scheme beats credentials, host, path
    ["http://user:pass@gitlab.com:1/-bad/", "unsupported-scheme"],
    ["ftp://user@github.com/orgs/x", "unsupported-scheme"],
    // credentials beats host, port, path
    ["https://user:pass@gitlab.com:8080/orgs/", "credentials-not-allowed"],
    ["https://user@github.com/", "credentials-not-allowed"],
    // host/port beats path
    ["https://gitlab.com/orgs/", "unsupported-host"],
    ["https://github.com:8080/-a/.", "unsupported-host"],
    // path only
    ["https://github.com/orgs/.", "invalid-repo-path"],
  ])("%s → %s", (input, code) => {
    expectError(input, code);
  });
});

describe("parsePublicRepoUrl: round-trip of canonicalUrl (Requirement 18.14)", () => {
  it.each([
    "https://github.com/a/b",
    "HTTPS://www.github.com/Octo/Repo.git/tree/main?x#y",
    "  https://github.com/my-org/my.repo_name-1/  ",
  ])("re-parses canonicalUrl of %s to the same owner/repo", (input) => {
    const first = expectOk(input);
    const second = expectOk(first.canonicalUrl);
    expect(second.owner).toBe(first.owner);
    expect(second.repo).toBe(first.repo);
    expect(second.canonicalUrl).toBe(first.canonicalUrl);
    expect(second.extraPath).toBe("");
  });
});
