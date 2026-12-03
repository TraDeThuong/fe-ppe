import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { connectSseStream, SseStreamError, type SseEventFrame } from "../sse-stream";

function chunkedStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe("connectSseStream", () => {
  it("gửi ticket qua Authorization header (không đưa ?ticket= lên URL) và parse các SSE frames tách chunk", async (t) => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        chunkedStream([
          ": heartbeat\n\n",
          "id: evt-1\nevent: notification:ppe_viola",
          "tion\ndata: {\"title\":\"Alert\"}\n\n",
          "event: system:maintenance\r\ndata: {\"active\":true}\r\n\r\n",
        ]),
        {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        },
      );
    });

    const controller = new AbortController();
    const events: SseEventFrame[] = [];
    let opened = false;

    await connectSseStream({
      url: "https://api.example.com/api/v1/notifications/stream",
      ticket: "secret-sse-ticket",
      signal: controller.signal,
      onOpen: () => {
        opened = true;
      },
      onEvent: (frame) => events.push(frame),
    });

    assert.equal(opened, true);
    assert.equal(capturedUrl, "https://api.example.com/api/v1/notifications/stream");
    assert.equal(capturedUrl.includes("ticket="), false);
    assert.equal(capturedInit?.credentials, "omit");
    const headers = new Headers(capturedInit?.headers);
    assert.equal(headers.get("Authorization"), "Bearer secret-sse-ticket");
    assert.equal(headers.get("Accept"), "text/event-stream");

    assert.deepEqual(events, [
      {
        event: "notification:ppe_violation",
        data: "{\"title\":\"Alert\"}",
        lastEventId: "evt-1",
      },
      {
        event: "system:maintenance",
        data: "{\"active\":true}",
        lastEventId: "evt-1",
      },
    ]);
  });

  it("ném SseStreamError kèm Retry-After khi gặp HTTP 429 hoặc 403", async (t) => {
    t.mock.method(globalThis, "fetch", async () => {
      return new Response("Too Many Requests", {
        status: 429,
        headers: { "Retry-After": "45" },
      });
    });

    const controller = new AbortController();
    await assert.rejects(
      () =>
        connectSseStream({
          url: "https://api.example.com/api/v1/notifications/stream",
          ticket: "t1",
          signal: controller.signal,
          onEvent: () => {},
        }),
      (err: unknown) => {
        assert.ok(err instanceof SseStreamError);
        assert.equal(err.status, 429);
        assert.equal(err.retryAfter, 45);
        return true;
      },
    );
  });
});
