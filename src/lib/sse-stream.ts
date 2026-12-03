export interface SseEventFrame {
  event: string;
  data: string;
  lastEventId: string;
}

export interface ConnectSseStreamOptions {
  url: string;
  ticket: string;
  signal: AbortSignal;
  onOpen?: () => void;
  onEvent: (frame: SseEventFrame) => void;
}

export class SseStreamError extends Error {
  readonly status: number;
  readonly retryAfter?: number;

  constructor(status: number, message: string, retryAfter?: number) {
    super(message);
    this.name = "SseStreamError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function parseRetryAfterSeconds(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

/**
 * Kết nối SSE qua `fetch` + `Authorization: Bearer <ticket>` thay cho `EventSource(?ticket=...)`
 * để tránh rò rỉ ticket xác thực trên URL query string, access log và lịch sử trình duyệt.
 */
export async function connectSseStream({
  url,
  ticket,
  signal,
  onOpen,
  onEvent,
}: ConnectSseStreamOptions): Promise<void> {
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${ticket}`,
      Accept: "text/event-stream",
      "Cache-Control": "no-cache",
    },
    credentials: "omit",
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    const retryAfter = parseRetryAfterSeconds(response.headers.get("retry-after"));
    throw new SseStreamError(
      response.status,
      `SSE connection failed with HTTP ${response.status}`,
      retryAfter,
    );
  }

  if (!response.body) {
    throw new SseStreamError(500, "SSE response has no readable body");
  }

  onOpen?.();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let eventType = "message";
  let dataLines: string[] = [];
  let lastEventId = "";

  const flushEvent = () => {
    if (dataLines.length === 0) {
      eventType = "message";
      return;
    }
    onEvent({
      event: eventType || "message",
      data: dataLines.join("\n"),
      lastEventId,
    });
    eventType = "message";
    dataLines = [];
  };

  const processLine = (line: string) => {
    if (line === "") {
      flushEvent();
      return;
    }
    if (line.startsWith(":")) {
      return;
    }
    const colonIndex = line.indexOf(":");
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    let value = colonIndex === -1 ? "" : line.slice(colonIndex + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }

    if (field === "event") {
      eventType = value || "message";
    } else if (field === "data") {
      dataLines.push(value);
    } else if (field === "id" && !value.includes("\0")) {
      lastEventId = value;
    }
  };

  const drainBuffer = (isEnd: boolean) => {
    let cursor = 0;
    while (cursor < buffer.length) {
      const crIndex = buffer.indexOf("\r", cursor);
      const lfIndex = buffer.indexOf("\n", cursor);

      if (crIndex === -1 && lfIndex === -1) {
        break;
      }

      if (crIndex !== -1 && (lfIndex === -1 || crIndex < lfIndex)) {
        if (crIndex === buffer.length - 1 && !isEnd) {
          break;
        }
        processLine(buffer.slice(cursor, crIndex));
        cursor = buffer[crIndex + 1] === "\n" ? crIndex + 2 : crIndex + 1;
      } else {
        processLine(buffer.slice(cursor, lfIndex));
        cursor = lfIndex + 1;
      }
    }

    buffer = buffer.slice(cursor);
    if (isEnd && buffer.length > 0) {
      processLine(buffer);
      buffer = "";
      flushEvent();
    }
  };

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        drainBuffer(true);
        break;
      }
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        drainBuffer(false);
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
