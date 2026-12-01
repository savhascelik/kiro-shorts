// checkLanguageModels against the vscode stub's fake `lm` and hand-made APIs.
import { beforeEach, describe, expect, it } from "vitest";
import { checkLanguageModels, type LmModelInfo } from "../src/host/lm/lm-check";
import { MAX_LM_MODELS } from "../src/shared/view-state";
import { lmConfig, resetStub } from "./vscode-stub";
const fake = (id: string, vendor = "copilot", name = "GPT-4o") => ({ id, vendor, name, reply: [], requests: [] });
beforeEach(() => resetStub());
describe("checkLanguageModels", () => {
  it("is unsupported without a selectChatModels function", async () => {
    lmConfig.supported = false;
    expect(await checkLanguageModels()).toEqual({ state: "unsupported", models: [] });
    expect(await checkLanguageModels(null)).toEqual({ state: "unsupported", models: [] });
    expect(await checkLanguageModels({})).toEqual({ state: "unsupported", models: [] });
  });
  it("is none without models, when the call throws, and when it times out", async () => {
    expect(await checkLanguageModels()).toEqual({ state: "none", models: [] });
    lmConfig.fail = true;
    expect(await checkLanguageModels()).toEqual({ state: "none", models: [] });
    const hanging = { selectChatModels: () => new Promise<LmModelInfo[]>(() => undefined) };
    expect(await checkLanguageModels(hanging, 20)).toEqual({ state: "none", models: [] });
  });
  it("lists valid ids with clean, short labels, at most the cap", async () => {
    lmConfig.models = [
      fake("copilot-gpt-4o"),
      fake("bad/id"),
      fake("x".repeat(78)),
      fake("has space"),
      fake("copilot-gpt-4o"),
      fake("long", "vendor\u0007\n", "x".repeat(100)),
    ];
    const result = await checkLanguageModels();
    expect(result.state).toBe("available");
    expect(result.models.map((model) => model.id)).toEqual(["copilot-gpt-4o", "long"]);
    expect(result.models[0]?.label).toBe("copilot GPT-4o");
    expect(result.models[1]?.label).toBe(`vendor ${"x".repeat(53)}`);
    expect(result.models[1]?.label).toHaveLength(60);
    lmConfig.models = Array.from({ length: MAX_LM_MODELS + 5 }, (_, i) => fake(`m${i}`));
    expect((await checkLanguageModels()).models).toHaveLength(MAX_LM_MODELS);
  });
});
