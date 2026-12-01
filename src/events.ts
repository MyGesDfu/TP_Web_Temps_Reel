import { db, nextId, type Transaction } from "./db";
import { broadcast } from "./sse";
import type { Order, Product, Status } from "./types";

export type OrderEventType = "order.created" | "order.status" | "order.cancelled";

export type OrderEvent = {
  id: number;
  type: OrderEventType;
  at: string;
  data: {
    order: Order;
    previousStatus: Status | null;
  };
};

export type StockEvent = {
  id: number;
  type: "stock.updated";
  at: string;
  data: {
    product: Product;
    delta: number;
    orderId: Order["id"];
  };
};

export type ServerEvent = OrderEvent | StockEvent;

export function isOrderEvent(event: ServerEvent): event is OrderEvent {
  return event.type !== "stock.updated";
}

const MAX_EVENTS = 1000;

type EventDraft<E extends ServerEvent = ServerEvent> = E extends ServerEvent ? Omit<E, "id" | "at"> : never;

async function emit(tx: Transaction, draft: EventDraft): Promise<void> {
  const event: ServerEvent = { ...draft, id: await nextId("events"), at: new Date().toISOString() };
  await db.push("/events[]", event, true);
  if ((await db.count("/events")) > MAX_EVENTS) {
    const events = await db.getObject<ServerEvent[]>("/events");
    await db.push("/events", events.slice(-MAX_EVENTS), true);
  }
  tx.afterCommit(() => broadcast(event));
}

export function emitOrderEvent(
  tx: Transaction,
  type: OrderEventType,
  order: Order,
  previousStatus: Status | null,
): Promise<void> {
  return emit(tx, { type, data: { order, previousStatus } });
}

export function emitStockEvent(tx: Transaction, product: Product, delta: number, orderId: Order["id"]): Promise<void> {
  return emit(tx, { type: "stock.updated", data: { product, delta, orderId } });
}

export function readEvents(): Promise<ServerEvent[]> {
  return db.getObjectDefault<ServerEvent[]>("/events", []);
}
