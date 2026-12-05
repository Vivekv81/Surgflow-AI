import { describe, expect, it } from "vitest";

import { formatBytes, formatDuration, formatTimestamp, percent, relativeTime } from "@/lib/format";

describe("format helpers", () => {
  it("formats timestamps as m:ss", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(64.8)).toBe("1:04");
    expect(formatTimestamp(null)).toBe("--:--");
  });

  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(125)).toBe("2m 5s");
    expect(formatDuration(3600)).toBe("1h 0m");
    expect(formatDuration(undefined)).toBe("—");
  });

  it("formats confidence percentages", () => {
    expect(percent(0.6234)).toBe("62%");
    expect(percent(0.6234, 1)).toBe("62.3%");
    expect(percent(null)).toBe("—");
  });

  it("formats byte sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("formats relative times", () => {
    expect(relativeTime(new Date().toISOString())).toBe("just now");
    expect(relativeTime(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe("3h ago");
    expect(relativeTime(null)).toBe("—");
  });
});
