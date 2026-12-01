// runLm against the vscode stub's fake `lm`: no real model is called.
import { beforeEach, describe, expect, it } from "vitest";
import { LM_JUSTIFICATION, MAX_LM_REPLY_CHARS, runLm } from "../src/host/lm/lm-runner";
import { lmConfig, resetStub, type FakeLmModel } from "./vscode-stub";
function model(patch: Partial<FakeLmModel> = {}): FakeLmModel {
  const fake: FakeLmModel = { id: "copilot-gpt-4o", vendor: "copilot", name: "GPT-4o", reply: ['{"a":', "1}"], requests: [], ...patch };
  lmConfig.models.push(fake);
  return fake;
}
beforeEach(() => resetStub());
describe("runLm", () => {
  it("sends the prompt as one user message with the justification and collects the reply", async () => {
    const fake = model();
    model({ id: "other", reply: ["wrong"] });
    expect(await runLm("copilot-gpt-4o", "the prompt", 1000)).toEqual({ stdout: '{"a":1}', failed: false, timedOut: false, missing: false });
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]?.messages.map((message) => [message.role, message.content])).toEqual([[1, "the prompt"]]);
    expect(fake.requests[0]?.options).toEqual({ justification: LM_JUSTIFICATION });
  });
  it("reports a missing model or a missing API", async () => {
    model();
    expect((await runLm("gone", "p", 1000)).missing).toBe(true);
    lmConfig.supported = false;
    expect((await runLm("copilot-gpt-4o", "p", 1000)).missing).toBe(true);
    expect((await runLm("copilot-gpt-4o", "p", 1000, null)).missing).toBe(true);
  });
  it("fails on a throwing request and on a reply over the cap", async () => {
    model({ fail: true });
    expect(await runLm("copilot-gpt-4o", "p", 1000)).toEqual({ stdout: "", failed: true, timedOut: false, missing: false });
    lmConfig.models = [];
    const big = model({ reply: ["x".repeat(MAX_LM_REPLY_CHARS), "y"] });
    expect(await runLm("copilot-gpt-4o", "p", 1000)).toMatchObject({ stdout: "", failed: true, timedOut: false });
    expect(big.requests[0]?.token.isCancellationRequested).toBe(true);
  });
  it("cancels and times out a request that never answers", async () => {
    const fake = model({ hang: true });
    expect(await runLm("copilot-gpt-4o", "p", 20)).toEqual({ stdout: "", failed: false, timedOut: true, missing: false });
    expect(fake.requests[0]?.token.isCancellationRequested).toBe(true);
  });
});
