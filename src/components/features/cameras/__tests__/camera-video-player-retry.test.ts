import "@/hooks/auth/__tests__/setup";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getStreamRetryDelayMs } from "../camera-video-player";

describe("CameraVideoPlayer auto-reconnect backoff (#85)", () => {
  it("tăng gấp đôi từ 1.5s và dừng ở trần 30s", () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5, 6, 50].map(getStreamRetryDelayMs),
      [1500, 3000, 6000, 12000, 24000, 30000, 30000, 30000],
    );
  });

  it("chịu được attempt âm hoặc lẻ", () => {
    assert.equal(getStreamRetryDelayMs(-3), 1500);
    assert.equal(getStreamRetryDelayMs(1.9), 3000);
  });
});
