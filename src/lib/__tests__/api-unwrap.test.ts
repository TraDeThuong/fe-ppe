import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unwrapArray, unwrapData, unwrapPaginated } from "../api-unwrap";

describe("api-unwrap helpers", () => {
  describe("unwrapData", () => {
    it("returns plain payload as-is when not wrapped", () => {
      const entity = { id: "1", name: "Helmet" };
      assert.deepEqual(unwrapData(entity), entity);
      assert.equal(unwrapData("ok"), "ok");
      assert.equal(unwrapData(null), null);
    });

    it("unwraps { data } and { success, data } envelopes", () => {
      assert.deepEqual(unwrapData<{ id: string }>({ data: { id: "a" } }), { id: "a" });
      assert.deepEqual(unwrapData<{ id: string }>({ success: true, data: { id: "b" } }), { id: "b" });
      assert.equal(unwrapData<null>({ data: null }), null);
    });

    it("preserves { success, message } when data is undefined", () => {
      const res = { success: true, message: "Deleted" };
      assert.deepEqual(unwrapData(res), res);
    });

    it("does not unwrap raw AxiosResponse objects having both status and headers", () => {
      const rawResponse = { status: 200, headers: {}, data: { id: "x" } };
      assert.deepEqual(unwrapData(rawResponse), rawResponse);
    });

    it("preserves Blob payloads untouched", () => {
      const blob = new Blob(["csv,data"], { type: "text/csv" });
      assert.equal(unwrapData<Blob>(blob), blob);
    });
  });

  describe("unwrapArray", () => {
    it("handles bare arrays, { data }, { items }, nested data, and invalid inputs", () => {
      assert.deepEqual(unwrapArray(null), []);
      assert.deepEqual(unwrapArray(undefined), []);
      assert.deepEqual(unwrapArray({}), []);
      assert.deepEqual(unwrapArray([1, 2]), [1, 2]);
      assert.deepEqual(unwrapArray({ data: [1, 2] }), [1, 2]);
      assert.deepEqual(unwrapArray({ items: [3, 4] }), [3, 4]);
      assert.deepEqual(unwrapArray({ data: { data: [5, 6] } }), [5, 6]);
      assert.deepEqual(unwrapArray({ data: { items: [7, 8] } }), [7, 8]);
    });

    it("applies optional normalizer", () => {
      const out = unwrapArray({ data: [{ id: 1 }, { id: 2 }] }, (item) => String((item as { id: number }).id));
      assert.deepEqual(out, ["1", "2"]);
    });
  });

  describe("unwrapPaginated", () => {
    const defaultMeta = { page: 1, limit: 20, total: 0, totalPages: 0 };

    it("unwraps { data, meta }, { items, meta }, and nested { data: { data, meta } }", () => {
      const meta = { page: 2, limit: 10, total: 12, totalPages: 2 };
      assert.deepEqual(unwrapPaginated({ data: ["a"], meta }), { items: ["a"], meta });
      assert.deepEqual(unwrapPaginated({ items: ["b"], meta }), { items: ["b"], meta });
      assert.deepEqual(unwrapPaginated({ data: { data: ["c"], meta } }), { items: ["c"], meta });
      assert.deepEqual(unwrapPaginated({ data: { items: ["d"], meta } }), { items: ["d"], meta });
    });

    it("handles bare arrays with and without defaultMeta", () => {
      assert.deepEqual(unwrapPaginated(["x", "y"]), { items: ["x", "y"] });
      assert.deepEqual(unwrapPaginated(["x", "y"], { defaultMeta }), {
        items: ["x", "y"],
        meta: { page: 1, limit: 2, total: 2, totalPages: 1 },
      });
      assert.deepEqual(unwrapPaginated([], { defaultMeta }), {
        items: [],
        meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
      });
    });

    it("applies normalizer (function shorthand or options) and falls back to defaultMeta", () => {
      const byFn = unwrapPaginated({ data: [{ id: 1 }] }, (item) => ({
        id: String((item as { id: number }).id),
      }));
      assert.deepEqual(byFn, { items: [{ id: "1" }], meta: undefined });

      const withDefault = unwrapPaginated(null, {
        normalizer: (item) => item,
        defaultMeta,
      });
      assert.deepEqual(withDefault, { items: [], meta: defaultMeta });
    });
  });
});
