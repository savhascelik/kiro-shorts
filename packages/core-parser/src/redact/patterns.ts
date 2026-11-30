/**
 * Shared constants and regular expressions for secret redaction
 * (Requirements 3, 4, 5).
 *
 * Every pattern is compiled exactly once, at module load. Global (`g`)
 * expressions carry `lastIndex` state, so every redaction step either uses
 * `String.prototype.replace` (which resets `lastIndex` itself) or sets
 * `lastIndex` explicitly before each `exec`. That keeps every step a pure
 * function of its arguments.
 *
 * Patterns use `[ \t]` (never `\s`) wherever the glossary says "spaces or
 * tabs", so no pattern outside PEM can span a line break (Requirement 6.4).
 */

/** The single Redaction_Mask used for every Secret category (Requirement 4.5). */
export const REDACTION_MASK = "[REDACTED]" as const;

// ---------------------------------------------------------------------------
// Env_Assignment (Requirement 3)
// ---------------------------------------------------------------------------

/**
 * One Env_Assignment per line (multiline `^`). Groups:
 *   1. everything up to and including `=` (kept verbatim),
 *   2. the `NAME`,
 *   3. the value: the remainder of the line, excluding the line break.
 * A line starting with optional whitespace and `#` cannot match, because a
 * `NAME` must start with `[A-Za-z_]`.
 */
export const ENV_ASSIGNMENT_SOURCE =
  "^([ \\t]*(?:export[ \\t]+)?([A-Za-z_][A-Za-z0-9_]*)[ \\t]*=)([^\\r\\n]*)";
export const ENV_ASSIGNMENT_RE = new RegExp(ENV_ASSIGNMENT_SOURCE, "gm");

/** A value that is empty or only spaces and tabs (Requirement 3.3). */
export const BLANK_VALUE_RE = /^[ \t]*$/;

/** Upper-case substrings that make a `NAME` a Sensitive_Name. */
export const SENSITIVE_NAME_PARTS: readonly string[] = [
  "KEY",
  "SECRET",
  "TOKEN",
  "PASSWORD",
  "PASSWD",
  "PWD",
  "CREDENTIAL",
  "AUTH",
  "PRIVATE",
];

// ---------------------------------------------------------------------------
// Connection_String_Password (Requirement 4.1)
// ---------------------------------------------------------------------------

/**
 * `scheme://user:password@`. Groups:
 *   1. `scheme://user:` (kept verbatim),
 *   2. the password (masked).
 * The trailing `@` is matched but not captured; the replacer re-emits it.
 * `\s` excludes line breaks, so a match never spans lines.
 */
export const CONNECTION_SOURCE =
  "([A-Za-z][A-Za-z0-9+.\\-]*:\\/\\/[^\\s\\/:@]+:)([^\\s\\/@]+)@";
export const CONNECTION_RE = new RegExp(CONNECTION_SOURCE, "g");

// ---------------------------------------------------------------------------
// Bearer_Credential and Authorization_Line (Requirements 4.2, 4.3)
// ---------------------------------------------------------------------------

/**
 * Case-insensitive `bearer`, not preceded by a word character, then spaces
 * or tabs, then a token with optional trailing `=`. Groups:
 *   1. the word `bearer` in its original casing,
 *   2. the whitespace run,
 *   3. the token.
 */
export const BEARER_SOURCE =
  "(?<![A-Za-z0-9_])(bearer)([ \\t]+)([A-Za-z0-9\\-._~+/]+=*)";
export const BEARER_RE = new RegExp(BEARER_SOURCE, "gi");

/** Minimum token length masked outside an Authorization_Line (Requirement 4.2). */
export const BEARER_MIN_TOKEN_LENGTH = 16;

/** Lower-case marker text of an Authorization_Line (Requirement 4.3). */
export const AUTHORIZATION_TEXT = "authorization";

// ---------------------------------------------------------------------------
// Token_Pattern (Requirement 4.4)
// ---------------------------------------------------------------------------

/** One source per provider token shape, each maximal over its class. */
export const TOKEN_SHAPE_SOURCES: readonly string[] = [
  "sk-[A-Za-z0-9_\\-]{20,}",
  "ghp_[A-Za-z0-9]{20,}",
  "github_pat_[A-Za-z0-9_]{22,}",
  "AKIA[A-Z0-9]{16}(?![A-Z0-9])",
  "AIza[A-Za-z0-9_\\-]{35}(?![A-Za-z0-9_\\-])",
  "xoxb-[A-Za-z0-9\\-]{10,}",
];

/**
 * Any Token_Pattern, starting at the beginning of the text or after a
 * non-word character. The trailing `[A-Za-z0-9_]*` extends a match over any
 * word characters that directly follow it (only possible after `AKIA` or
 * `ghp_` shapes, e.g. `AKIA...` followed by lower-case letters). Without it,
 * the `]` at the end of the mask would create a new word boundary, and a
 * second pass could find a Bearer_Credential or Token_Pattern that the first
 * pass could not, breaking idempotence (Requirement 6.1). Masking the extra
 * word characters only ever hides more text.
 */
export const TOKEN_SOURCE =
  "(?<![A-Za-z0-9_])(?:" + TOKEN_SHAPE_SOURCES.join("|") + ")[A-Za-z0-9_]*";
export const TOKEN_RE = new RegExp(TOKEN_SOURCE, "g");

// ---------------------------------------------------------------------------
// PEM private key blocks (Requirements 5.1, 5.2, 5.3)
// ---------------------------------------------------------------------------

/**
 * PEM_Begin_Marker / PEM_End_Marker. The label class `[A-Z0-9 ]*` has no
 * `-`, `[`, or `]`, so `-----BEGIN PUBLIC KEY-----` and
 * `-----BEGIN CERTIFICATE-----` never match, and no marker can span a
 * Redaction_Mask.
 */
export const PEM_BEGIN_SOURCE = "-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----";
export const PEM_END_SOURCE = "-----END [A-Z0-9 ]*PRIVATE KEY-----";
export const PEM_BEGIN_RE = new RegExp(PEM_BEGIN_SOURCE, "g");
export const PEM_END_RE = new RegExp(PEM_END_SOURCE, "g");

/** Failure reason code for an Unterminated_PEM_Block (Requirement 5.2). */
export const UNTERMINATED_PEM_BLOCK = "unterminated-pem-block" as const;
