import { beforeEach, describe, expect, it } from "vitest";
import { StatusBarController, statusText } from "../src/host/status-bar";
import { StatusBarAlignment, resetStub, statusBarItems } from "./vscode-stub";

beforeEach(() => resetStub());

describe("statusText", () => {
  it("shows the record icon while recording and the unseen count when there is one", () => {
    expect(statusText("global", 0)).toBe("$(record) Shorts");
    expect(statusText("workspace", 0)).toBe("$(record) Shorts");
    expect(statusText("both", 3)).toBe("$(record) Shorts +3");
    expect(statusText("global", 1)).toBe("$(record) Shorts +1");
  });

  it("shows the circle-slash icon when recording is off", () => {
    expect(statusText("off", 0)).toBe("$(circle-slash) Shorts");
    expect(statusText("off", 2)).toBe("$(circle-slash) Shorts");
  });
});

describe("StatusBarController", () => {
  it("creates one right-aligned item that opens the Reels view", () => {
    const controller = new StatusBarController();
    controller.update("off", 0);
    const [item] = statusBarItems;
    expect(statusBarItems).toHaveLength(1);
    expect(item?.alignment).toBe(StatusBarAlignment.Right);
    expect(item?.command).toBe("kiroShorts.openPanel");
    expect(item?.shown).toBe(true);
    expect(item?.text).toBe("$(circle-slash) Shorts");
    expect(item?.tooltip).toContain("recording is off");
  });

  it("names the scope in the tooltip and shows +N", () => {
    const controller = new StatusBarController();
    const item = statusBarItems[0];
    controller.update("global", 2);
    expect(item?.text).toBe("$(record) Shorts +2");
    expect(item?.tooltip).toContain("all Kiro windows");
    controller.update("workspace", 0);
    expect(item?.text).toBe("$(record) Shorts");
    expect(item?.tooltip).toContain("this workspace");
    controller.dispose();
    expect(item?.disposed).toBe(true);
  });
});
