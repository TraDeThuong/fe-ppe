import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAdminRole, normalizeRoleName, SYSTEM_ROLES } from "../roles";

describe("roles helper", () => {
  it("normalizes role names by trimming whitespace and uppercasing", () => {
    assert.equal(normalizeRoleName(" admin "), "ADMIN");
    assert.equal(normalizeRoleName("safety_manager"), "SAFETY_MANAGER");
    assert.equal(normalizeRoleName(null), "");
    assert.equal(normalizeRoleName(undefined), "");
  });

  it("recognizes only normalized SYSTEM_ROLES.ADMIN as an admin role", () => {
    assert.equal(isAdminRole(SYSTEM_ROLES.ADMIN), true);
    assert.equal(isAdminRole("admin"), true);
    assert.equal(isAdminRole(" ADMIN "), true);

    assert.equal(isAdminRole("SUPER_ADMIN"), false);
    assert.equal(isAdminRole(SYSTEM_ROLES.SAFETY_MANAGER), false);
    assert.equal(isAdminRole(SYSTEM_ROLES.SAFETY_OFFICER), false);
    assert.equal(isAdminRole(SYSTEM_ROLES.MANAGER), false);
    assert.equal(isAdminRole(SYSTEM_ROLES.USER), false);
    assert.equal(isAdminRole(""), false);
    assert.equal(isAdminRole(null), false);
    assert.equal(isAdminRole(undefined), false);
  });
});
