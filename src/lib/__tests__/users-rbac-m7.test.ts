import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildEditUserPayload,
  hasEditUserPayloadChanges,
  USER_PHONE_CLEAR_SUPPORTED,
} from "@/components/features/users/modals/edit-user-payload";
import {
  ADMIN_LOCKED_PERMISSIONS,
  getPermissionDescription,
  getRoleDescription,
  getRoleLabel,
} from "@/lib/roles";

const mockDict: Record<string, string> = {
  "roles.ADMIN": "Quản trị viên",
  "roles.SAFETY_MANAGER": "Quản lý an toàn",
  "roles.desc.ADMIN": "Quản trị viên toàn quyền điều hành hệ thống",
  "rbac.permissionDesc.USER_READ": "Xem danh sách và hồ sơ người dùng",
};

const mockT = (key: string) => mockDict[key] ?? key;

describe("M7 Users & RBAC FE Helpers", () => {
  it("USER_PHONE_CLEAR_SUPPORTED is enabled and buildEditUserPayload supports clearing phone & inline siteIds", () => {
    assert.equal(USER_PHONE_CLEAR_SUPPORTED, true);

    const payload = buildEditUserPayload(
      { fullName: "  Nguyễn An  ", phoneNumber: "  ", isActive: true },
      {
        canManageStatus: true,
        isSelf: false,
        initialPhoneNumber: "0912345678",
        canManageSites: true,
        initialSiteIds: ["site-1"],
        nextSiteIds: ["site-1", "site-2"],
      },
    );

    assert.equal(payload.fullName, "Nguyễn An");
    assert.equal(payload.phoneNumber, "");
    assert.equal(payload.isActive, true);
    assert.deepEqual(payload.siteIds, ["site-1", "site-2"]);
    assert.equal(hasEditUserPayloadChanges(payload), true);

    assert.equal(
      hasEditUserPayloadChanges({
        fullName: undefined,
        phoneNumber: undefined,
        isActive: undefined,
      }),
      false,
    );
  });

  it("localizes system role labels and descriptions with custom fallback", () => {
    assert.equal(getRoleLabel("SAFETY_MANAGER", mockT), "Quản lý an toàn");
    assert.equal(getRoleLabel("CUSTOM_INSPECTOR", mockT), "CUSTOM_INSPECTOR");

    assert.equal(
      getRoleDescription({ name: "ADMIN", description: "Seed text" }, mockT),
      "Quản trị viên toàn quyền điều hành hệ thống",
    );
    assert.equal(
      getRoleDescription({ name: "CUSTOM_INSPECTOR", description: "Custom site auditor" }, mockT),
      "Custom site auditor",
    );
  });

  it("localizes permission descriptions and falls back cleanly for custom permissions", () => {
    assert.equal(
      getPermissionDescription({ name: "USER_READ", description: "Read users" }, mockT),
      "Xem danh sách và hồ sơ người dùng",
    );
    assert.equal(
      getPermissionDescription({ name: "CUSTOM_PERM", description: "DB fallback" }, mockT),
      "DB fallback",
    );
  });

  it("defines complete anti-lockout ADMIN_LOCKED_PERMISSIONS set", () => {
    for (const perm of [
      "ROLE_READ",
      "ROLE_UPDATE",
      "ROLE_PERMISSION_ASSIGN",
      "USER_ROLE_ASSIGN",
      "SYSTEM_CONFIG_MANAGE",
      "MAINTENANCE_MANAGE",
    ]) {
      assert.equal(ADMIN_LOCKED_PERMISSIONS.has(perm), true);
    }
    assert.equal(ADMIN_LOCKED_PERMISSIONS.size, 6);
  });
});
