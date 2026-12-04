import { describe, expect, it } from "vitest";
import { compareIssues } from "@/modules/maintenance/issues";

describe("compareIssues", () => {
  const i = (id: string, status: "open" | "resolved" | "dismissed", priority: "critical" | "high" | "medium" | "low", reported_on: string) =>
    ({ id, status, priority, reported_on });

  it("lists open issues first, the most urgent and oldest first; closed ones newest first", () => {
    const list = [
      i("closed-old", "resolved", "critical", "2026-10-01"),
      i("low", "open", "low", "2026-11-01"),
      i("high-new", "open", "high", "2026-12-01"),
      i("high-old", "open", "high", "2026-11-15"),
      i("closed-new", "dismissed", "low", "2026-11-20"),
      i("critical", "open", "critical", "2026-12-03"),
    ];
    expect(list.sort(compareIssues).map((x) => x.id)).toEqual(["critical", "high-old", "high-new", "low", "closed-new", "closed-old"]);
  });
});
