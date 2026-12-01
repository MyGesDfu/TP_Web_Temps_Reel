import { exclusive, findOrder, findProduct, findUser, getOrders, saveOrder, saveProduct } from "./db";
import { HttpError } from "./errors";
import { getEvents, publish } from "./sse";
import type { Order, Status } from "./types";
import type { OrderInput } from "./validation";

const NEXT_STATUSES: Record<Status, Status[]> = {
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const DELIVERY_DELAY = 20_000;
const deliveries = new Map<number, NodeJS.Timeout>();

export function createOrder({ userId, productId, quantity }: OrderInput): Promise<Order> {
  return exclusive(async () => {
    if (!(await findUser(userId))) throw new HttpError(404, "Client introuvable");
    const product = await findProduct(productId);
    if (!product) throw new HttpError(404, "Produit introuvable");
    if (product.stock < quantity) {
      throw new HttpError(409, `Stock insuffisant : ${product.stock} disponible(s)`);
    }

    const orders = await getOrders();
    const order: Order = {
      id: Math.max(0, ...orders.map((o) => o.id)) + 1,
      userId,
      productId,
      quantity,
      status: "preparing",
      createdAt: new Date().toISOString(),
    };
    const updated = { ...product, stock: product.stock - quantity };

    await saveOrder(order);
    await saveProduct(updated);
    await publish({ event: "order-created", orderId: order.id, data: { order, previousStatus: null } });
    await publish({ event: "stock-updated", orderId: order.id, data: { product: updated, delta: -quantity } });
    return order;
  });
}

export function changeStatus(id: number, status: Status): Promise<Order> {
  return exclusive(async () => {
    const order = await findOrder(id);
    if (!order) throw new HttpError(404, "Commande introuvable");
    if (!NEXT_STATUSES[order.status].includes(status)) {
      throw new HttpError(409, `Passage de ${order.status} à ${status} interdit`);
    }

    const updated: Order = { ...order, status };
    const data = { order: updated, previousStatus: order.status };
    await saveOrder(updated);

    if (status === "cancelled") {
      await publish({ event: "order-cancelled", orderId: id, data });
      const product = await findProduct(order.productId);
      if (product) {
        const restocked = { ...product, stock: product.stock + order.quantity };
        await saveProduct(restocked);
        await publish({ event: "stock-updated", orderId: id, data: { product: restocked, delta: order.quantity } });
      }
    } else {
      await publish({ event: "order-status-changed", orderId: id, data });
    }

    if (status === "shipped") scheduleDelivery(id, DELIVERY_DELAY);
    if (status === "delivered") clearTimeout(deliveries.get(id));
    return updated;
  });
}

function scheduleDelivery(id: number, delay: number) {
  const timer = setTimeout(() => {
    deliveries.delete(id);
    changeStatus(id, "delivered")
      .then(() => console.log(`Commande ${id} livrée automatiquement`))
      .catch(() => {});
  }, delay);
  deliveries.set(id, timer);
}

export async function resumeDeliveries() {
  const events = await getEvents();
  for (const order of await getOrders()) {
    if (order.status !== "shipped") continue;
    const shipped = events.filter((e) => e.orderId === order.id && e.event === "order-status-changed").at(-1);
    const elapsed = shipped ? Date.now() - Date.parse(shipped.at) : 0;
    scheduleDelivery(order.id, Math.max(0, DELIVERY_DELAY - elapsed));
  }
}
