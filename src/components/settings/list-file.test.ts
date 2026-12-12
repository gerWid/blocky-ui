import { describe, expect, it } from "vitest";
import {
  addEntry,
  joinLines,
  listEntries,
  removeLine,
  setEnabled,
  splitLines,
} from "~/components/settings/list-file";

const content = `*.ign.com
#sdk.us-10.braze.com
insight.adsrvr.org
# inline definition with YAML literal block scalar style
##cdn1.vntsm.com

/^banners?[_.-]/
`;

describe("list files", () => {
  const lines = splitLines(content);

  it("finds active and commented-out entries but keeps comments", () => {
    expect(listEntries(lines)).toEqual([
      { line: 0, value: "*.ign.com", enabled: true },
      { line: 1, value: "sdk.us-10.braze.com", enabled: false },
      { line: 2, value: "insight.adsrvr.org", enabled: true },
      { line: 4, value: "cdn1.vntsm.com", enabled: false },
      { line: 6, value: "/^banners?[_.-]/", enabled: true },
    ]);
    expect(joinLines(lines)).toBe(content);
  });

  it("switches entries on and off in place", () => {
    const [, disabled, active] = listEntries(lines);
    if (!(disabled && active)) {
      throw new Error("missing entries");
    }
    const enabled = setEnabled(lines, disabled, true);
    expect(enabled[1]).toBe("sdk.us-10.braze.com");
    expect(setEnabled(lines, active, false)[2]).toBe("#insight.adsrvr.org");
    expect(enabled[3]).toBe(lines[3]);
  });

  it("adds new entries and re-enables commented ones", () => {
    expect(addEntry(lines, "new.example").at(-1)).toBe("new.example");
    const reenabled = addEntry(lines, "cdn1.vntsm.com");
    expect(reenabled).toHaveLength(lines.length);
    expect(reenabled[4]).toBe("cdn1.vntsm.com");
    expect(addEntry(lines, "*.ign.com")).toBe(lines);
  });

  it("removes a line", () => {
    expect(removeLine(lines, 0)[0]).toBe("#sdk.us-10.braze.com");
  });
});
