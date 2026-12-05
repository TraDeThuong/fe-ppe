import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildEditUserPayload, hasSiteAssignmentChanged, isClearingPhone } from "../edit-user-payload";

const form = { fullName: "  Nguyễn Văn A ", phoneNumber: "0912345678", isActive: false };

describe("buildEditUserPayload", () => {
  it("non-admin không gửi isActive (BE chỉ cho ADMIN đổi trạng thái)", () => {
    const payload = buildEditUserPayload(form, { canManageStatus: false, isSelf: false });
    assert.equal("isActive" in payload, false);
    assert.equal(payload.fullName, "Nguyễn Văn A");
    assert.equal(payload.phoneNumber, "0912345678");
  });

  it("admin gửi isActive theo form", () => {
    const payload = buildEditUserPayload(form, { canManageStatus: true, isSelf: false });
    assert.equal(payload.isActive, false);
  });

  it("admin tự sửa mình thì luôn giữ isActive = true", () => {
    const payload = buildEditUserPayload(form, { canManageStatus: true, isSelf: true });
    assert.equal(payload.isActive, true);
  });
});

describe("xóa trống số điện thoại", () => {
  const cleared = { ...form, phoneNumber: "  " };
  it("BE chưa hỗ trợ: bỏ qua phoneNumber để không bị 400", () => {
    const payload = buildEditUserPayload(cleared, {
      canManageStatus: false,
      isSelf: false,
      initialPhoneNumber: "0912345678",
      allowClearPhone: false,
    });
    assert.equal(payload.phoneNumber, undefined);
  });
  it("BE đã hỗ trợ: gửi chuỗi rỗng để xóa số cũ", () => {
    const payload = buildEditUserPayload(cleared, {
      canManageStatus: false,
      isSelf: false,
      initialPhoneNumber: "0912345678",
      allowClearPhone: true,
    });
    assert.equal(payload.phoneNumber, "");
  });
  it("vốn không có số thì không gửi gì", () => {
    const payload = buildEditUserPayload(cleared, {
      canManageStatus: false,
      isSelf: false,
      initialPhoneNumber: null,
      allowClearPhone: true,
    });
    assert.equal(payload.phoneNumber, undefined);
  });
  it("isClearingPhone", () => {
    assert.equal(isClearingPhone("0912345678", ""), true);
    assert.equal(isClearingPhone("0912345678", "0987654321"), false);
    assert.equal(isClearingPhone(null, ""), false);
  });
});

describe("hasSiteAssignmentChanged", () => {
  it("cùng tập, khác thứ tự → không đổi", () => {
    assert.equal(hasSiteAssignmentChanged(["a", "b"], ["b", "a"]), false);
  });
  it("thêm hoặc bớt → có đổi", () => {
    assert.equal(hasSiteAssignmentChanged(["a"], ["a", "b"]), true);
    assert.equal(hasSiteAssignmentChanged(["a", "b"], ["a"]), true);
    assert.equal(hasSiteAssignmentChanged(["a"], ["b"]), true);
  });
});
