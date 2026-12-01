import type { Request, Response } from "express";
import { db } from "./db";
import type { Order, Product, Status } from "./types";

type OrderEvent = {
  id: number;
  event: "order-created" | "order-status-changed" | "order-cancelled";
  orderId: number;
  at: string;
  data: { order: Order; previousStatus: Status | null };
};

type StockEvent = {
  id: number;
  event: "stock-updated";
  orderId: number;
  at: string;
  data: { product: Product; delta: number };
};

export type ServerEvent = OrderEvent | StockEvent;

type Client = {
  res: Response;
  orderId: number | null;
  heartbeat: NodeJS.Timeout;
};

const clients = new Set<Client>();

export const getEvents = () => db.getObject<ServerEvent[]>("/events");
export const subscriberCount = () => clients.size;
export const isFinal = (order: Order) => order.status === "delivered" || order.status === "cancelled";

const isForClient = (event: ServerEvent, orderId: number | null) =>
  orderId === null || (event.event !== "stock-updated" && event.orderId === orderId);

export function openStream(res: Response, orderId: number | null = null): Client {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 5000\n\n");

  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);
  const client: Client = { res, orderId, heartbeat };
  clients.add(client);
  console.log(`[SSE] abonné ajouté, ${clients.size} connecté(s)`);

  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
    console.log(`[SSE] abonné retiré, ${clients.size} connecté(s)`);
  });
  return client;
}

export function closeStream(client: Client) {
  clearInterval(client.heartbeat);
  clients.delete(client);
  client.res.end();
}

function write(client: Client, name: string, data: unknown, id: number) {
  client.res.write(`id: ${id}\nevent: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function send(client: Client, event: ServerEvent) {
  write(client, event.event, { ...event.data, orderId: event.orderId, at: event.at }, event.id);
}

export function sendOrderState(client: Client, order: Order, lastEventId: number) {
  write(client, "order-state", { order }, lastEventId);
}

export function lastEventIdOf(req: Request) {
  const header = req.get("Last-Event-ID");
  return header ? Number(header) : null;
}

export const missedEvents = (events: ServerEvent[], afterId: number, orderId: number | null) =>
  events.filter((event) => event.id > afterId && isForClient(event, orderId));

export async function publish(draft: Omit<OrderEvent, "id" | "at"> | Omit<StockEvent, "id" | "at">) {
  const events = await getEvents();
  const event: ServerEvent = { ...draft, id: (events.at(-1)?.id ?? 0) + 1, at: new Date().toISOString() };
  await db.push("/events[]", event);

  for (const client of clients) {
    if (!isForClient(event, client.orderId)) continue;
    send(client, event);
    if (client.orderId !== null && event.event !== "stock-updated" && isFinal(event.data.order)) {
      closeStream(client);
    }
  }
}
