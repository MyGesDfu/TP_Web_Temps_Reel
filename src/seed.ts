import { db, store, transaction } from "./db";
import type { Product, User } from "./types";

const users: User[] = [
  { id: 1, name: "Alice Martin", username: "alice", email: "alice@example.com" },
  { id: 2, name: "Bruno Petit", username: "bruno", email: "bruno@example.com" },
  { id: 3, name: "Chloé Bernard", username: "chloe", email: "chloe@example.com" },
];

const products: Product[] = [
  { id: 1, name: "Clavier mécanique", stock: 5 },
  { id: 2, name: "Souris sans fil", stock: 8 },
  { id: 3, name: "Écran 27 pouces", stock: 3 },
  { id: 4, name: "Casque audio", stock: 4 },
];

export function seed(): Promise<void> {
  return transaction(async () => {
    if (await db.exists("/users")) {
      return;
    }
    for (const user of users) {
      await store("users", user);
    }
    for (const product of products) {
      await store("products", product);
    }
    await db.push("/orders", {}, true);
    await db.push("/events", [], true);
    await db.push("/counters", { orders: 0, events: 0 }, true);
    console.log("Base initialisée avec les utilisateurs et produits de départ");
  });
}
