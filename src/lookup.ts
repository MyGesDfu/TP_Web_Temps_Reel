import { type Collections, findById } from "./db";
import { HttpError } from "./errors";

const labels: Record<keyof Collections, string> = {
  users: "Utilisateur",
  products: "Produit",
  orders: "Commande",
};

export function parseId(value: string, label = "Identifiant"): number {
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, `${label} invalide : entier positif attendu`);
  }
  return id;
}

export async function findOrFail<K extends keyof Collections>(name: K, id: number): Promise<Collections[K]> {
  const entity = await findById(name, id);
  if (!entity) {
    throw new HttpError(404, `${labels[name]} ${id} introuvable`);
  }
  return entity;
}
