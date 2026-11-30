import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { can } from "./roles";

describe("roles", () => {
  it("owner can access private docs and users", () => {
    assert.equal(can("owner", "privateDocs"), true);
    assert.equal(can("owner", "users"), true);
  });

  it("manager cannot manage users or accounts", () => {
    assert.equal(can("manager", "users"), false);
    assert.equal(can("manager", "accounts"), false);
    assert.equal(can("manager", "attendance"), true);
  });

  it("accountant can payroll but not fertiliser", () => {
    assert.equal(can("accountant", "payroll"), true);
    assert.equal(can("accountant", "fertiliser"), false);
  });
});
