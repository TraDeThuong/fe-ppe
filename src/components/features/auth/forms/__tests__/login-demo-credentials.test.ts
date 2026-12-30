import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveDemoCredentials } from "../login-demo-credentials";

describe("resolveDemoCredentials", () => {
  it("returns null when both env values are missing", () => {
    assert.equal(resolveDemoCredentials({}), null);
    assert.equal(
      resolveDemoCredentials({ email: undefined, password: undefined }),
      null,
    );
  });

  it("returns null when only email or only password is set", () => {
    assert.equal(
      resolveDemoCredentials({ email: "demo@ppe.local", password: "" }),
      null,
    );
    assert.equal(
      resolveDemoCredentials({ email: "", password: "DemoPassword123!" }),
      null,
    );
  });

  it("returns null when values contain only whitespace", () => {
    assert.equal(
      resolveDemoCredentials({ email: "   ", password: "   " }),
      null,
    );
    assert.equal(
      resolveDemoCredentials({ email: "demo@ppe.local", password: "  \t  " }),
      null,
    );
  });

  it("returns trimmed credentials when both email and password are provided", () => {
    assert.deepEqual(
      resolveDemoCredentials({
        email: "  demo@ppe.local  ",
        password: "  DemoPassword123!  ",
      }),
      {
        email: "demo@ppe.local",
        password: "DemoPassword123!",
      },
    );
  });
});
