import { describe, it, expect } from "vitest";
import { redactSecrets, REDACTION_MASK } from "../../src/redact";
// Unit tests for each Secret_Redactor category and the fixed rule order.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5,
// 5.1, 5.2, 5.3, 5.4

const M = REDACTION_MASK;

/** Redacts `text` and returns the text, failing the test on a fail-closed result. */
function redact(text: string, path?: string): string {
  const result = redactSecrets(text, path === undefined ? undefined : { path });
  if (!result.ok) throw new Error(`unexpected failure: ${result.reason}`);
  return result.text;
}

// Token fixtures are assembled at runtime so no literal provider token shape
// appears in the source file.
const SK = "sk-" + "a1B2_c3-".repeat(3); // 24 chars after the prefix
const GHP = "ghp_" + "Ab1".repeat(7); // 21 chars
const GITHUB_PAT = "github_pat_" + "A1_b".repeat(6); // 24 chars
const AKIA = "AKIA" + "ABCD1234EFGH5678"; // exactly 16
const AIZA = "AIza" + "A".repeat(20) + "b1_-c".repeat(3); // exactly 35
const XOXB = "xoxb-" + "123-abc-XY"; // 10 chars

const PEM_BODY = "MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu";

describe("REDACTION_MASK", () => {
  it("is the fixed string [REDACTED]", () => {
    expect(REDACTION_MASK).toBe("[REDACTED]");
  });
});

describe("Env_Assignment redaction (Requirement 3)", () => {
  it("masks the spec example API_KEY=abc123", () => {
    expect(redact("API_KEY=abc123")).toBe("API_KEY=[REDACTED]");
    expect(redact("API_KEY=abc123", ".env")).toBe("API_KEY=[REDACTED]");
  });

  it("masks every value in an Env_File and keeps names and `=`", () => {
    const input = "PORT=3000\nHOST=localhost\nDEBUG=true\n";
    expect(redact(input, ".env")).toBe(
      `PORT=${M}\nHOST=${M}\nDEBUG=${M}\n`,
    );
  });

  it.each([".env", ".env.local", ".ENV", ".Env.Production", "apps/api/.env.example", "a\\b\\.env.test"])(
    "treats %s as an Env_File",
    (path) => {
      expect(redact("PORT=3000", path)).toBe(`PORT=${M}`);
    },
  );

  it.each(["src/config.ts", "README.md", "env", ".envrc", "my.env"])(
    "leaves non-sensitive names alone for non-Env_File path %s",
    (path) => {
      expect(redact("PORT=3000\nHOST=localhost", path)).toBe(
        "PORT=3000\nHOST=localhost",
      );
    },
  );

  it("leaves non-sensitive names alone when no path is given", () => {
    expect(redact("PORT=3000")).toBe("PORT=3000");
  });

  it.each([
    "MY_API_KEY",
    "client_secret",
    "GitHub_Token",
    "DB_PASSWORD",
    "passwd",
    "MYSQL_PWD",
    "AWS_CREDENTIALS",
    "oauth_client",
    "Private_Thing",
  ])("masks Sensitive_Name %s regardless of path", (name) => {
    expect(redact(`${name}=value1`)).toBe(`${name}=${M}`);
    expect(redact(`${name}=value1`, "src/app.ts")).toBe(`${name}=${M}`);
  });

  it("keeps leading whitespace, `export`, and spaces around `=`", () => {
    expect(redact("  export DB_PASSWORD=hunter2")).toBe(
      `  export DB_PASSWORD=${M}`,
    );
    expect(redact("\texport\tAPI_KEY = abc", ".env")).toBe(
      `\texport\tAPI_KEY =${M}`,
    );
    expect(redact("NAME = x", ".env")).toBe(`NAME =${M}`);
  });

  it("leaves empty and whitespace-only values unchanged", () => {
    expect(redact("API_KEY=")).toBe("API_KEY=");
    expect(redact("API_KEY=  \t", ".env")).toBe("API_KEY=  \t");
    expect(redact("PORT=\nHOST= ", ".env")).toBe("PORT=\nHOST= ");
  });

  it("masks quoted values, including the quotes, with one mask", () => {
    expect(redact('SECRET="a b c"')).toBe(`SECRET=${M}`);
    expect(redact("SECRET='x y'")).toBe(`SECRET=${M}`);
    expect(redact('HOST="localhost"', ".env")).toBe(`HOST=${M}`);
  });

  it("masks inline comments as part of the value", () => {
    expect(redact("TOKEN=abc # rotate monthly")).toBe(`TOKEN=${M}`);
    expect(redact('HOST="x" # local only', ".env")).toBe(`HOST=${M}`);
  });

  it("leaves blank and comment lines in an Env_File unchanged", () => {
    const input = "# API_KEY=abc\n\n   # indented comment\n\t#API_KEY=x\nPORT=1";
    expect(redact(input, ".env")).toBe(
      `# API_KEY=abc\n\n   # indented comment\n\t#API_KEY=x\nPORT=${M}`,
    );
  });

  it("preserves CRLF line endings", () => {
    expect(redact("A=1\r\nB=2\r\n", ".env")).toBe(`A=${M}\r\nB=${M}\r\n`);
  });
});

describe("Connection_String_Password redaction (Requirement 4.1)", () => {
  it("masks only the password in the spec example", () => {
    expect(redact("postgres://app:hunter2@db:5432/app")).toBe(
      "postgres://app:[REDACTED]@db:5432/app",
    );
  });

  it("masks passwords inside surrounding text and multiple per line", () => {
    expect(
      redact("use mysql://root:s3cr3t@localhost/db or redis://u:p%40ss@cache:6379"),
    ).toBe(`use mysql://root:${M}@localhost/db or redis://u:${M}@cache:6379`);
  });

  it("supports schemes with +, ., and -", () => {
    expect(redact("mongodb+srv://admin:pw!x@cluster0.example.net/db")).toBe(
      `mongodb+srv://admin:${M}@cluster0.example.net/db`,
    );
  });

  it("leaves URLs without a password unchanged", () => {
    const input = "postgres://app@db:5432/app https://example.com/a:b@c";
    expect(redact(input)).toBe(input);
  });
});

describe("Bearer_Credential redaction (Requirements 4.2, 4.3)", () => {
  it("masks tokens of 16 or more characters and keeps `Bearer` and whitespace", () => {
    expect(redact("token: Bearer abcdefghijklmnop")).toBe(`token: Bearer ${M}`);
    expect(redact("x BEARER\t\tabcdefghijklmnopqrstuvwxyz.-_~+/ y")).toBe(
      `x BEARER\t\t${M} y`,
    );
  });

  it("includes trailing `=` padding in the masked token", () => {
    expect(redact("bearer abcdefghijklmnop==;")).toBe(`bearer ${M};`);
  });

  it("leaves tokens shorter than 16 characters outside an Authorization_Line", () => {
    expect(redact("token: Bearer abcdefghijklmno")).toBe(
      "token: Bearer abcdefghijklmno",
    );
  });

  it("masks short tokens on an Authorization_Line", () => {
    expect(redact("Authorization: Bearer abc")).toBe(`Authorization: Bearer ${M}`);
    expect(redact('headers["AUTHORIZATION"] = "bearer x"')).toBe(
      `headers["AUTHORIZATION"] = "bearer ${M}"`,
    );
  });

  it("only treats `authorization` on the same line, before the credential", () => {
    expect(redact("Authorization:\nBearer abc")).toBe("Authorization:\nBearer abc");
    expect(redact("Bearer abc authorization")).toBe("Bearer abc authorization");
  });

  it("ignores `bearer` preceded by a word character", () => {
    const input = "xbearer abcdefghijklmnopqrstu _bearer abcdefghijklmnopqrstu";
    expect(redact(input)).toBe(input);
  });
});

describe("Token_Pattern redaction (Requirement 4.4)", () => {
  it.each([
    ["sk-", SK],
    ["ghp_", GHP],
    ["github_pat_", GITHUB_PAT],
    ["AKIA", AKIA],
    ["AIza", AIZA],
    ["xoxb-", XOXB],
  ])("masks a %s token including its prefix", (_prefix, token) => {
    expect(redact(token)).toBe(M);
    expect(redact(`key: "${token}".`)).toBe(`key: "${M}".`);
    expect(redact(`a ${token}\nb`)).toBe(`a ${M}\nb`);
  });

  it("masks the maximal match", () => {
    const long = SK + "x".repeat(40);
    expect(redact(`(${long})`)).toBe(`(${M})`);
  });

  it.each([
    ["sk- with 19 chars", "sk-" + "a".repeat(19)],
    ["ghp_ with 19 chars", "ghp_" + "a".repeat(19)],
    ["github_pat_ with 21 chars", "github_pat_" + "a".repeat(21)],
    ["AKIA with 15 chars", "AKIA" + "A".repeat(15)],
    ["AKIA with 17 chars", "AKIA" + "A".repeat(17)],
    ["AIza with 34 chars", "AIza" + "a".repeat(34)],
    ["AIza with 36 chars", "AIza" + "a".repeat(36)],
    ["xoxb- with 9 chars", "xoxb-" + "a".repeat(9)],
  ])("leaves near-miss %s unchanged", (_label, text) => {
    expect(redact(text)).toBe(text);
  });

  it("ignores tokens preceded by a word character", () => {
    const input = `x${SK} _${GHP} 9${AKIA}`;
    expect(redact(input)).toBe(input);
  });
});

describe("Identical Redaction_Mask across categories (Requirement 4.5)", () => {
  it("replaces every category with exactly [REDACTED]", () => {
    const input = [
      "API_KEY=short",
      "SECRET=" + "v".repeat(200),
      "postgres://app:p@db",
      "Authorization: Bearer x",
      `t ${AIZA}`,
      "-----BEGIN PRIVATE KEY-----",
      PEM_BODY,
      "-----END PRIVATE KEY-----",
    ].join("\n");
    expect(redact(input)).toBe(
      [
        `API_KEY=${M}`,
        `SECRET=${M}`,
        `postgres://app:${M}@db`,
        `Authorization: Bearer ${M}`,
        `t ${M}`,
        M,
      ].join("\n"),
    );
  });
});

describe("PEM private key redaction (Requirement 5)", () => {
  it.each(["", "RSA ", "EC ", "OPENSSH ", "ENCRYPTED ", "DSA "])(
    "replaces a whole %sPRIVATE KEY block with one mask",
    (label) => {
      const block = `-----BEGIN ${label}PRIVATE KEY-----\n${PEM_BODY}\n${PEM_BODY}\n-----END ${label}PRIVATE KEY-----`;
      expect(redact(`pem: ${block} // end\nnext`)).toBe(
        `pem: ${M} // end\nnext`,
      );
    },
  );

  it("replaces each of several blocks", () => {
    const block = `-----BEGIN PRIVATE KEY-----\n${PEM_BODY}\n-----END PRIVATE KEY-----`;
    expect(redact(`a\n${block}\nb\n${block}\nc`)).toBe(`a\n${M}\nb\n${M}\nc`);
  });

  it("ends the block at the first end marker, absorbing nested begin markers", () => {
    const input =
      "x -----BEGIN PRIVATE KEY-----\nA\n-----BEGIN RSA PRIVATE KEY-----\nB\n-----END PRIVATE KEY----- y";
    expect(redact(input)).toBe(`x ${M} y`);
  });

  it("leaves PUBLIC KEY and CERTIFICATE blocks unchanged", () => {
    const input = [
      "-----BEGIN PUBLIC KEY-----",
      PEM_BODY,
      "-----END PUBLIC KEY-----",
      "-----BEGIN CERTIFICATE-----",
      PEM_BODY,
      "-----END CERTIFICATE-----",
    ].join("\n");
    expect(redact(input)).toBe(input);
  });

  it("fails closed on an unterminated block with no text in the result", () => {
    const input = `API_KEY=x\n-----BEGIN RSA PRIVATE KEY-----\n${PEM_BODY}\n`;
    const result = redactSecrets(input);
    expect(result).toEqual({ ok: false, reason: "unterminated-pem-block" });
    expect(Object.keys(result).sort()).toEqual(["ok", "reason"]);
  });

  it("fails closed when an unterminated block follows a complete one", () => {
    const input = `-----BEGIN PRIVATE KEY-----\nA\n-----END PRIVATE KEY-----\n-----BEGIN PRIVATE KEY-----\nB`;
    expect(redactSecrets(input)).toEqual({
      ok: false,
      reason: "unterminated-pem-block",
    });
  });

  it("fails closed when the only end marker precedes the begin marker", () => {
    const input = "-----END PRIVATE KEY-----\n-----BEGIN PRIVATE KEY-----\nA";
    expect(redactSecrets(input, { path: ".env" })).toEqual({
      ok: false,
      reason: "unterminated-pem-block",
    });
  });
});

describe("Rule order (Requirement 5.4)", () => {
  it("PEM runs first, so secrets inside a block become part of the single mask", () => {
    const input = [
      "-----BEGIN PRIVATE KEY-----",
      "API_KEY=abc",
      "postgres://app:hunter2@db",
      "Authorization: Bearer abc",
      SK,
      "-----END PRIVATE KEY-----",
    ].join("\n");
    expect(redact(input, ".env")).toBe(M);
  });

  it("PEM before Env_Assignment: a key assigned to a Sensitive_Name gets one mask", () => {
    const input = `PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n${PEM_BODY}\n-----END PRIVATE KEY-----`;
    expect(redact(input)).toBe(`PRIVATE_KEY=${M}`);
  });

  it("Connection_String_Password before Env_Assignment", () => {
    const line = "DATABASE_URL=postgres://app:hunter2@db:5432/app";
    expect(redact(line)).toBe(`DATABASE_URL=postgres://app:${M}@db:5432/app`);
    expect(redact(line, "src/config.ts")).toBe(
      `DATABASE_URL=postgres://app:${M}@db:5432/app`,
    );
    expect(redact(line, ".env")).toBe(`DATABASE_URL=${M}`);
    expect(redact("DB_PASSWORD_URL=postgres://app:hunter2@db")).toBe(
      `DB_PASSWORD_URL=${M}`,
    );
  });

  it("Env_Assignment before Bearer_Credential", () => {
    const token = "abcdefghijklmnopqrstuvwxyz";
    expect(redact(`AUTH_HEADER=Bearer ${token}`)).toBe(`AUTH_HEADER=${M}`);
    expect(redact(`HEADER=Bearer ${token}`)).toBe(`HEADER=Bearer ${M}`);
    expect(redact(`HEADER=Bearer ${token}`, ".env")).toBe(`HEADER=${M}`);
  });

  it("Env_Assignment before Token_Pattern", () => {
    expect(redact(`OPENAI_API_KEY=${SK}`)).toBe(`OPENAI_API_KEY=${M}`);
    expect(redact(`OPENAI=${SK} # prod`)).toBe(`OPENAI=${M} # prod`);
  });

  it("Bearer_Credential before Token_Pattern keeps a single mask", () => {
    expect(redact(`Authorization: Bearer ${GHP}`)).toBe(
      `Authorization: Bearer ${M}`,
    );
  });

  it("output is stable when redacted again", () => {
    const input = [
      "API_KEY=abc",
      "DATABASE_URL=postgres://app:hunter2@db",
      `Authorization: Bearer ${GHP}`,
      `t ${AKIA}`,
      `-----BEGIN PRIVATE KEY-----\n${PEM_BODY}\n-----END PRIVATE KEY-----`,
    ].join("\n");
    const once = redact(input);
    expect(redact(once)).toBe(once);
  });
});

describe("degenerate input", () => {
  it("returns empty text unchanged", () => {
    expect(redactSecrets("")).toEqual({ ok: true, text: "" });
    expect(redactSecrets("", { path: ".env" })).toEqual({ ok: true, text: "" });
  });
});
