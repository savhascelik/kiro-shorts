import { describe, it, expect } from "vitest";
import { redactPrompt, REDACTION_MASK } from "../../src/index";
// Unit tests for prose redaction of chat prompts.
const M = REDACTION_MASK;
function redact(text: string): string {
  const result = redactPrompt(text);
  if (!result.ok) throw new Error(`unexpected failure: ${result.reason}`);
  return result.text;
}
describe("redactPrompt", () => {
  it("masks an inline assignment of a Sensitive_Name", () => {
    expect(redact("set API_KEY=abc123")).toBe(`set API_KEY=${M}`);
    expect(redact("use `DB_PASSWORD=hunter2` and go")).toBe(`use \`DB_PASSWORD=${M}\` and go`);
    expect(redact("open https://x.test/?token=abc123 now")).toBe(`open https://x.test/?token=${M} now`);
  });
  it("keeps assignments of other names and plain prose", () => {
    expect(redact("set MODE=fast and retry=3")).toBe("set MODE=fast and retry=3");
    expect(redact("no secrets here")).toBe("no secrets here");
  });
  it("applies every redactSecrets rule and is idempotent", () => {
    expect(redact("API_KEY=abc\nuse Bearer abcdefghijklmnopqrstuvwxyz")).toBe(`API_KEY=${M}\nuse Bearer ${M}`);
    const once = redact("set API_KEY=abc123 and SECRET=x");
    expect(redact(once)).toBe(once);
  });
  it("fails closed on an unterminated PEM block", () => {
    const result = redactPrompt("key: -----BEGIN RSA PRIVATE KEY-----\nMIIEsecret");
    expect(result.ok).toBe(false);
  });
});
