import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_DEMO_CREDENTIALS,
  resolveDemoCredentials,
} from "../login-demo-credentials";

describe("resolveDemoCredentials", () => {
  it("falls back to public read-only demo credentials when env values are unset or blank", () => {
    assert.deepEqual(resolveDemoCredentials({}), DEFAULT_DEMO_CREDENTIALS);
    assert.deepEqual(
      resolveDemoCredentials({ email: "   ", password: "  \t " }),
      DEFAULT_DEMO_CREDENTIALS,
    );
  });

  it("returns null when explicitly disabled via env flag", () => {
    assert.equal(resolveDemoCredentials({ enabled: "false" }), null);
    assert.equal(resolveDemoCredentials({ enabled: "0" }), null);
    assert.equal(resolveDemoCredentials({ enabled: "OFF" }), null);
    assert.equal(resolveDemoCredentials({ email: "false" }), null);
    assert.equal(resolveDemoCredentials({ email: "disabled" }), null);
  });

  it("returns trimmed custom credentials when overrides are provided", () => {
    assert.deepEqual(
      resolveDemoCredentials({
        email: "  viewer@example.com  ",
        password: "  Viewer@2026!  ",
      }),
      {
        email: "viewer@example.com",
        password: "Viewer@2026!",
      },
    );
  });

  it("merges partial overrides with the read-only defaults", () => {
    assert.deepEqual(
      resolveDemoCredentials({ email: "custom-demo@ppe.local" }),
      {
        email: "custom-demo@ppe.local",
        password: DEFAULT_DEMO_CREDENTIALS.password,
      },
    );
  });
});
