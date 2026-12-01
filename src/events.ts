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
