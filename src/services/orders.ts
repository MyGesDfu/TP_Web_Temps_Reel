import { nextId, store, transaction } from "../db";
import { HttpError } from "../errors";
import { findOrFail } from "../lookup";
import type { Order } from "../types";

export type OrderInput = {
  userId: number;
  productId: number;
  quantity: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parseOrderInput(body: unknown): OrderInput {
  if (!isRecord(body)) {
    throw new HttpError(400, "Corps JSON attendu : { userId, productId, quantity }");
  }
  const missing: string[] = [];
  const invalid: string[] = [];
  const read = (field: keyof OrderInput): number => {
    const value = body[field];
    if (value === undefined || value === null) {
      missing.push(field);
    } else if (!isPositiveInteger(value)) {
      invalid.push(field);
    }
    return isPositiveInteger(value) ? value : 0;
  };
  const input: OrderInput = {
    userId: read("userId"),
    productId: read("productId"),
    quantity: read("quantity"),
  };
  if (missing.length > 0) {
    throw new HttpError(400, `Champ(s) manquant(s) : ${missing.join(", ")}`);
  }
  if (invalid.length > 0) {
    throw new HttpError(400, `Champ(s) invalide(s) : ${invalid.join(", ")} (entier strictement positif attendu)`);
  }
  return input;
}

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
