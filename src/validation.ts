import { HttpError } from "./errors";
import type { Order, Status } from "./types";

export type OrderInput = Pick<Order, "userId" | "productId" | "quantity">;

export const STATUSES: readonly Status[] = ["preparing", "shipped", "delivered", "cancelled"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parseId(value: string): number {
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, "Identifiant invalide : entier positif attendu");
  }
  return id;
}

export function isStatus(value: unknown): value is Status {
  return STATUSES.some((status) => status === value);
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

export function parseStatusInput(body: unknown): Status {
  if (!isRecord(body) || body.status === undefined || body.status === null) {
    throw new HttpError(400, "Champ manquant : status");
  }
  const otherFields = Object.keys(body).filter((field) => field !== "status");
  if (otherFields.length > 0) {
    throw new HttpError(400, `Seul le statut est modifiable (champ(s) refusé(s) : ${otherFields.join(", ")})`);
  }
  if (!isStatus(body.status)) {
    throw new HttpError(400, `Statut invalide : valeurs possibles ${STATUSES.join(", ")}`);
  }
  return body.status;
}
