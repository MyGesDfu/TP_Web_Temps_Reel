import type { Request, Response } from "express";
import { db } from "./db";
import type { Order, Product, Status } from "./types";

export type OrderEvent = {
  id: number;
  event: "order-created" | "order-status-changed" | "order-cancelled";
  orderId: Order["id"];
  at: string;
  data: { order: Order; previousStatus: Status | null };
};

export type StockEvent = {
  id: number;
  event: "stock-updated";
  orderId: Order["id"];
  at: string;
  data: { product: Product; delta: number };
};

export type ServerEvent = OrderEvent | StockEvent;

type EventDraft = Omit<OrderEvent, "id" | "at"> | Omit<StockEvent, "id" | "at">;

type Client = {
  res: Response;
  orderId: Order["id"] | null;
};

const clients = new Set<Client>();

export const getEvents = (): Promise<ServerEvent[]> => db.getObject<ServerEvent[]>("/events");

export function subscriberCount(): number {
  return clients.size;
}

function describe(client: Client): string {
  return client.orderId === null ? "flux global" : `commande ${client.orderId}`;
}

export const RETRY_DELAY_MS = 5_000;
export const HEARTBEAT_INTERVAL_MS = 15_000;

export function openStream(res: Response, orderId: Order["id"] | null = null): Client {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write(`retry: ${RETRY_DELAY_MS}\n\n`);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), HEARTBEAT_INTERVAL_MS);
  const client: Client = { res, orderId };
  clients.add(client);
  console.log(`[SSE] abonné connecté (${describe(client)}), ${clients.size} au total`);
  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
    console.log(`[SSE] abonné retiré (${describe(client)}), ${clients.size} au total`);
  });
  return client;
}

function accepts(orderId: Order["id"] | null, event: ServerEvent): boolean {
  if (orderId === null) {
    return true;
  }
  return event.event !== "stock-updated" && event.orderId === orderId;
}

export function isFinal(order: Order): boolean {
  return order.status === "delivered" || order.status === "cancelled";
}

function endsStream(client: Client, event: ServerEvent): boolean {
  return client.orderId !== null && event.event !== "stock-updated" && isFinal(event.data.order);
}

export function closeStream(client: Client): void {
  clients.delete(client);
  client.res.end();
}

function write(client: Client, event: string, data: unknown, id?: number): void {
  if (client.res.writableEnded) {
    return;
  }
  const idLine = id === undefined ? "" : `id: ${id}\n`;
  client.res.write(`${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function send(client: Client, event: ServerEvent): void {
  write(client, event.event, { ...event.data, orderId: event.orderId, at: event.at }, event.id);
}

export function sendOrderState(client: Client, order: Order, lastEventId: number): void {
  write(client, "order-state", { order }, lastEventId);
}

export function lastEventIdOf(req: Request): number | null {
  const header = req.get("Last-Event-ID");
  const id = Number(header);
  return header !== undefined && Number.isInteger(id) && id >= 0 ? id : null;
}

export function missedEvents(events: ServerEvent[], afterId: number, orderId: Order["id"] | null): ServerEvent[] {
  return events.filter((event) => event.id > afterId && accepts(orderId, event));
}

export async function publish(draft: EventDraft): Promise<ServerEvent> {
  const events = await getEvents();
  const event: ServerEvent = { ...draft, id: (events.at(-1)?.id ?? 0) + 1, at: new Date().toISOString() };
  await db.push("/events[]", event);
  for (const client of clients) {
    if (accepts(client.orderId, event)) {
      send(client, event);
      if (endsStream(client, event)) {
        closeStream(client);
      }
    }
  }
  return event;
}
