import { beforeEach, describe, expect, it } from "vitest";
import { isRecordablePath, resetRecordablePathsForTests, setRecordablePaths } from "./recordable-paths";

beforeEach(() => resetRecordablePathsForTests());

describe("recordable paths (the browser's copy of the page allowlist)", () => {
  it("allows nothing until the list arrives", () => {
    expect(isRecordablePath("/")).toBe(false);
  });

  it("allows exactly the paths it was given", () => {
    setRecordablePaths(["/", "/work"]);
    expect(isRecordablePath("/")).toBe(true);
    expect(isRecordablePath("/work")).toBe(true);
    for (const path of ["/work/", "/work?x=1", "/work#a", "/s/abc", "work", "", "toString", "__proto__"]) {
      expect(isRecordablePath(path), path).toBe(false);
    }
    for (const value of [null, undefined, 3, {}, ["/"]]) expect(isRecordablePath(value)).toBe(false);
  });

  it("says whether the list changed", () => {
    expect(setRecordablePaths(["/", "/work"])).toBe(true);
    expect(setRecordablePaths(["/work", "/"])).toBe(false);
    expect(setRecordablePaths(["/", "/work", "/"])).toBe(false);
    expect(setRecordablePaths(["/"])).toBe(true);
    expect(isRecordablePath("/work")).toBe(false);
  });
});
