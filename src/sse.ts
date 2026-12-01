import type { Response } from "express";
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
};

const clients = new Set<Client>();

export const getEvents = (): Promise<ServerEvent[]> => db.getObject<ServerEvent[]>("/events");

export function subscriberCount(): number {
  return clients.size;
}

export function openStream(res: Response): Client {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();
  const client: Client = { res };
  clients.add(client);
  console.log(`[SSE] abonné connecté, ${clients.size} au total`);
  res.on("close", () => {
    clients.delete(client);
    console.log(`[SSE] abonné retiré, ${clients.size} au total`);
  });
  return client;
}

function send(client: Client, event: ServerEvent): void {
  const data = JSON.stringify({ ...event.data, at: event.at });
  client.res.write(`id: ${event.id}\nevent: ${event.event}\ndata: ${data}\n\n`);
}

export async function publish(draft: EventDraft): Promise<ServerEvent> {
  const events = await getEvents();
  const event: ServerEvent = { ...draft, id: (events.at(-1)?.id ?? 0) + 1, at: new Date().toISOString() };
  await db.push("/events[]", event);
  for (const client of clients) {
    send(client, event);
  }
  return event;
}
