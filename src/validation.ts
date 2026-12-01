import { HttpError } from "./errors";
import type { Order, Status } from "./types";

export type OrderInput = Pick<Order, "userId" | "productId" | "quantity">;

const STATUSES: Status[] = ["preparing", "shipped", "delivered", "cancelled"];

const isPositiveInteger = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0;

export function parseId(value: string) {
  const id = Number(value);
  if (!isPositiveInteger(id)) throw new HttpError(400, "Identifiant invalide");
  return id;
}

export function parseOrderInput(body: unknown): OrderInput {
  const { userId, productId, quantity } = (body ?? {}) as Record<string, unknown>;
  if (!isPositiveInteger(userId) || !isPositiveInteger(productId) || !isPositiveInteger(quantity)) {
    throw new HttpError(400, "userId, productId et quantity doivent être des entiers positifs");
  }
  return { userId, productId, quantity };
}

export function parseStatus(body: unknown): Status {
  const { status } = (body ?? {}) as Record<string, unknown>;
  const found = STATUSES.find((s) => s === status);
  if (!found) throw new HttpError(400, `status attendu : ${STATUSES.join(", ")}`);
  return found;
}
