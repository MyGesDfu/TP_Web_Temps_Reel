import { exclusive, findOrder, findProduct, findUser, getOrders, saveOrder, saveProduct } from "./db";
import { HttpError } from "./errors";
import { getEvents, publish } from "./sse";
import type { Order, Product, Status } from "./types";
import type { OrderInput } from "./validation";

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

export const DELIVERY_DELAY_MS = 20_000;

const deliveries = new Map<Order["id"], NodeJS.Timeout>();

function cancelDelivery(orderId: Order["id"]): void {
  clearTimeout(deliveries.get(orderId));
  deliveries.delete(orderId);
}

function scheduleDelivery(orderId: Order["id"], delay = DELIVERY_DELAY_MS): void {
  cancelDelivery(orderId);
  const timer = setTimeout(() => {
    deliveries.delete(orderId);
    changeStatus(orderId, "delivered")
      .then(() => console.log(`Commande ${orderId} livrée automatiquement`))
      .catch((error: unknown) => console.error(`Livraison de la commande ${orderId} impossible`, error));
  }, delay);
  deliveries.set(orderId, timer);
}

export async function resumeDeliveries(): Promise<void> {
  const events = await getEvents();
  const shippedOrders = (await getOrders()).filter((order) => order.status === "shipped");
  for (const order of shippedOrders) {
    const shippedEvent = events
      .filter((event) => event.orderId === order.id && event.event === "order-status-changed")
      .at(-1);
    const elapsed = shippedEvent ? Date.now() - Date.parse(shippedEvent.at) : 0;
    scheduleDelivery(order.id, Math.max(0, DELIVERY_DELAY_MS - elapsed));
  }
  if (shippedOrders.length > 0) {
    console.log(`${shippedOrders.length} livraison(s) reprogrammée(s)`);
  }
}

export function createOrder(input: OrderInput): Promise<Order> {
  return exclusive(async () => {
    if (!(await findUser(input.userId))) {
      throw new HttpError(404, `Utilisateur ${input.userId} introuvable`);
    }
    const product = await findProduct(input.productId);
    if (!product) {
      throw new HttpError(404, `Produit ${input.productId} introuvable`);
    }
    if (product.stock < input.quantity) {
      throw new HttpError(
        409,
        `Stock insuffisant pour « ${product.name} » : ${product.stock} disponible(s), ${input.quantity} demandé(s)`,
      );
    }
    const orders = await getOrders();
    const order: Order = {
      id: Math.max(0, ...orders.map((existing) => existing.id)) + 1,
      userId: input.userId,
      productId: product.id,
      quantity: input.quantity,
      status: "preparing",
      createdAt: new Date().toISOString(),
    };
    const updatedProduct: Product = { ...product, stock: product.stock - input.quantity };
    await saveOrder(order);
    await saveProduct(updatedProduct);
    await publish({ event: "order-created", orderId: order.id, data: { order, previousStatus: null } });
    await publish({ event: "stock-updated", orderId: order.id, data: { product: updatedProduct, delta: -order.quantity } });
    return order;
  });
}

function checkTransition(order: Order, target: Status): void {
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

export function changeStatus(id: number, target: Status): Promise<Order> {
  return exclusive(async () => {
    const order = await findOrder(id);
    if (!order) {
      throw new HttpError(404, `Commande ${id} introuvable`);
    }
    checkTransition(order, target);
    const updated: Order = { ...order, status: target };
    if (target !== "cancelled") {
      await saveOrder(updated);
      await publish({ event: "order-status-changed", orderId: id, data: { order: updated, previousStatus: order.status } });
      if (target === "shipped") {
        scheduleDelivery(id);
      } else {
        cancelDelivery(id);
      }
      return updated;
    }
    const product = await findProduct(order.productId);
    if (!product) {
      throw new HttpError(404, `Produit ${order.productId} introuvable`);
    }
    const restocked: Product = { ...product, stock: product.stock + order.quantity };
    await saveOrder(updated);
    await saveProduct(restocked);
    await publish({ event: "order-cancelled", orderId: id, data: { order: updated, previousStatus: order.status } });
    await publish({ event: "stock-updated", orderId: id, data: { product: restocked, delta: order.quantity } });
    return updated;
  });
}
