import { describe, expect, it } from "vitest";
import { listModels, parseModelList } from "../src/host/narrator/cli-models";
import type { CliResult, CliRunner } from "../src/host/narrator/cli-run";
describe("parseModelList", () => {
  it("lists valid ids with the default first", () => {
    expect(parseModelList('{"models":[{"model_id":"claude-sonnet-4.5"},{"model_id":"--x"}],"default_model":"auto"}')).toEqual([
      "auto",
      "claude-sonnet-4.5",
    ]);
  });
  it("accepts strings and other id keys, dedupes, and strips ANSI", () => {
    const stdout = '\x1b[32m{"models":["a1",{"modelId":"b2"},{"id":"c3"},{"name":"d4"},"a1"],"defaultModel":"b2"}\x1b[0m';
    expect(parseModelList(stdout)).toEqual(["b2", "a1", "c3"]);
    expect(parseModelList('["x1","y 2"]')).toEqual(["x1"]);
  });
  it("gives [] for unreadable output", () => {
    expect(parseModelList("")).toEqual([]);
    expect(parseModelList("Error: not signed in")).toEqual([]);
    expect(parseModelList('{"models":"many"}')).toEqual([]);
  });
});
describe("listModels", () => {
  const runner = (result: CliResult, calls: string[][] = []): CliRunner => async (args) => {
    calls.push([...args]);
    return result;
  };
  it("runs chat --list-models --format json", async () => {
    const calls: string[][] = [];
    const models = await listModels(runner({ code: 0, stdout: '{"models":[{"model_id":"m1"}]}', stderr: "", timedOut: false, failed: false }, calls));
    expect(models).toEqual(["m1"]);
    expect(calls).toEqual([["chat", "--list-models", "--format", "json"]]);
  });
  it("gives [] on failure, timeout or a non-zero exit", async () => {
    const base = { stdout: '{"models":["m1"]}', stderr: "" };
    expect(await listModels(runner({ ...base, code: null, timedOut: false, failed: true }))).toEqual([]);
    expect(await listModels(runner({ ...base, code: null, timedOut: true, failed: false }))).toEqual([]);
    expect(await listModels(runner({ ...base, code: 2, timedOut: false, failed: false }))).toEqual([]);
  });
});
