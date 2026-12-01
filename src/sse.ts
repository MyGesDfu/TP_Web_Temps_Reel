import type { Response } from "express";
import type { ServerEvent } from "./events";

export type EventFilter = (event: ServerEvent) => boolean;

export class SseStream {
  private open = true;

  constructor(private readonly res: Response) {
    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    res.on("close", () => {
      this.open = false;
    });
  }

  comment(text: string): void {
    this.write(`: ${text}\n\n`);
  }

  send(name: string, data: unknown, id?: number): void {
    const idLine = id === undefined ? "" : `id: ${id}\n`;
    this.write(`${idLine}event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  sendEvent(event: ServerEvent): void {
    this.send(event.type, { at: event.at, ...event.data }, event.id);
  }

  end(): void {
    if (this.open) {
      this.open = false;
      this.res.end();
    }
  }

  private write(chunk: string): void {
    if (this.open) {
      this.res.write(chunk);
    }
  }
}

type Subscriber = {
  id: number;
  label: string;
  stream: SseStream;
  accepts: EventFilter;
};

const subscribers = new Set<Subscriber>();
let lastSubscriberId = 0;

export function subscribe(res: Response, label: string, accepts: EventFilter): SseStream {
  const subscriber: Subscriber = { id: ++lastSubscriberId, label, stream: new SseStream(res), accepts };
  subscribers.add(subscriber);
  console.log(`[SSE] abonné #${subscriber.id} (${label}) connecté, ${subscribers.size} abonné(s)`);
  res.on("close", () => {
    subscribers.delete(subscriber);
    console.log(`[SSE] abonné #${subscriber.id} (${label}) retiré, ${subscribers.size} abonné(s)`);
  });
  return subscriber.stream;
}

export function broadcast(event: ServerEvent): void {
  for (const { stream, accepts } of subscribers) {
    if (accepts(event)) {
      stream.sendEvent(event);
    }
  }
}

export function subscriberCount(): number {
  return subscribers.size;
}
