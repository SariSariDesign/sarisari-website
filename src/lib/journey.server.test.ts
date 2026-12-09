// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readJourney, recordClick, recordPage, serializeJourney, setRecordablePaths, trackLabelOf } from "./journey";
import { RECORDABLE_PATHS } from "./journey-paths";

describe("journey on the server", () => {
  it("records nothing, so no visitor's journey is held in server memory", () => {
    setRecordablePaths(RECORDABLE_PATHS);
    expect(() => {
      recordPage("/");
      recordClick("hero_book_call");
    }).not.toThrow();
    expect(readJourney()).toEqual([]);
    expect(serializeJourney()).toBeNull();
    expect(trackLabelOf(null)).toBeUndefined();
  });
});
