import { nextId, store, transaction } from "../db";
import { HttpError } from "../errors";
import { emitOrderEvent, emitStockEvent } from "../events";
import { findOrFail } from "../lookup";
import type { Order, Product, Status } from "../types";
import type { OrderInput } from "../validation";

export const STATUS_LABELS: Record<Status, string> = {
  preparing: "en préparation",
  shipped: "expédiée",
  delivered: "livrée",
  cancelled: "annulée",
};

const NEXT_STATUS: Partial<Record<Status, Status>> = {
  preparing: "shipped",
  shipped: "delivered",
};

export function createOrder(input: OrderInput): Promise<Order> {
  return transaction(async (tx) => {
    await findOrFail("users", input.userId);
    const product = await findOrFail("products", input.productId);
    if (product.stock < input.quantity) {
      throw new HttpError(
        409,
        `Stock insuffisant pour « ${product.name} » : ${product.stock} disponible(s), ${input.quantity} demandé(s)`,
      );
    }
    const order: Order = {
      id: await nextId("orders"),
      userId: input.userId,
      productId: product.id,
      quantity: input.quantity,
      status: "preparing",
      createdAt: new Date().toISOString(),
    };
    const updatedProduct: Product = { ...product, stock: product.stock - input.quantity };
    await store("products", updatedProduct);
    await store("orders", order);
    await emitOrderEvent(tx, "order.created", order, null);
    await emitStockEvent(tx, updatedProduct, -input.quantity, order.id);
    return order;
  });
}

function assertTransition(order: Order, target: Status): void {
  const current = STATUS_LABELS[order.status];
  if (order.status === target) {
    throw new HttpError(409, `La commande ${order.id} est déjà ${current}`);
  }
  if (target === "cancelled") {
    if (order.status !== "preparing") {
      throw new HttpError(409, `La commande ${order.id} est ${current} : elle ne peut plus être annulée`);
    }
    return;
  }
  if (NEXT_STATUS[order.status] !== target) {
    throw new HttpError(
      409,
      `Transition interdite : ${current} → ${STATUS_LABELS[target]} (une étape à la fois, sans retour en arrière)`,
    );
  }
}

export function updateOrderStatus(id: number, target: Status): Promise<Order> {
  return transaction(async (tx) => {
    const order = await findOrFail("orders", id);
    assertTransition(order, target);
    const updated: Order = { ...order, status: target };
    await store("orders", updated);
    if (target !== "cancelled") {
      await emitOrderEvent(tx, "order.status", updated, order.status);
      return updated;
    }
    const product = await findOrFail("products", order.productId);
    const restocked: Product = { ...product, stock: product.stock + order.quantity };
    await store("products", restocked);
    await emitOrderEvent(tx, "order.cancelled", updated, order.status);
    await emitStockEvent(tx, restocked, order.quantity, order.id);
    return updated;
  });
}
