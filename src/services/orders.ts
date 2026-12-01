import { nextId, store, transaction } from "../db";
import { HttpError } from "../errors";
import { findOrFail } from "../lookup";
import type { Order, Status } from "../types";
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
  return transaction(async () => {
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
    await store("products", { ...product, stock: product.stock - input.quantity });
    await store("orders", order);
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
  return transaction(async () => {
    const order = await findOrFail("orders", id);
    assertTransition(order, target);
    if (target === "cancelled") {
      const product = await findOrFail("products", order.productId);
      await store("products", { ...product, stock: product.stock + order.quantity });
    }
    const updated: Order = { ...order, status: target };
    await store("orders", updated);
    return updated;
  });
}
