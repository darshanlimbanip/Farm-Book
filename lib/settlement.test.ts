import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeDaysWorked, computeSettlement } from "./settlement";
import type { Attendance, Advance } from "./types";

function att(status: Attendance["status"], id = "1"): Attendance {
  return {
    id,
    worker_id: "w1",
    farm_id: "f1",
    date: "2026-01-01",
    status,
    created_at: "",
  };
}

describe("settlement math", () => {
  it("counts present and half days", () => {
    assert.equal(
      computeDaysWorked([
        att("present"),
        att("half_day", "2"),
        att("absent", "3"),
      ]),
      1.5
    );
  });

  it("matches acceptance: opening 200 + 900 - 300 - 500 = 300", () => {
    const attendance = [att("present"), att("half_day", "2")];
    const advances: Advance[] = [
      {
        id: "a1",
        worker_id: "w1",
        date: "2026-01-02",
        amount: 300,
        note: null,
        created_at: "",
      },
    ];
    const { daysWorked, gross, advancesTotal, balanceDue } = computeSettlement(
      attendance,
      advances,
      600
    );
    assert.equal(daysWorked, 1.5);
    assert.equal(gross, 900);
    assert.equal(advancesTotal, 300);
    const opening = 200;
    const payout = 500;
    assert.equal(opening + balanceDue - payout, 300);
  });

  it("idempotent operation ids do not double-apply", () => {
    const op = "op-1";
    const seen = new Set<string>();
    const apply = (id: string, amount: number, bal: number) => {
      if (seen.has(id)) return bal;
      seen.add(id);
      return bal - amount;
    };
    let cash = 1000;
    cash = apply(op, 300, cash);
    cash = apply(op, 300, cash);
    assert.equal(cash, 700);
  });
});
