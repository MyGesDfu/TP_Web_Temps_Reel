import { Config, JsonDB } from "node-json-db";
import type { Order, Product, User } from "./types";

export const db = new JsonDB(new Config(process.env.DB_PATH ?? "data/db", true, true, "/"));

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

export async function initDb() {
  const defaults = { users, products, orders: [], events: [] };
  for (const [key, value] of Object.entries(defaults)) {
    if (!(await db.exists(`/${key}`))) await db.push(`/${key}`, value);
  }
}

export const getUsers = () => db.getObject<User[]>("/users");
export const getProducts = () => db.getObject<Product[]>("/products");
export const getOrders = () => db.getObject<Order[]>("/orders");

export const findUser = async (id: number) => (await getUsers()).find((user) => user.id === id);
export const findProduct = async (id: number) => (await getProducts()).find((product) => product.id === id);
export const findOrder = async (id: number) => (await getOrders()).find((order) => order.id === id);

export async function saveProduct(product: Product) {
  const index = await db.getIndex("/products", product.id);
  await db.push(`/products[${index}]`, product);
}

export async function saveOrder(order: Order) {
  const index = await db.getIndex("/orders", order.id);
  await db.push(index === -1 ? "/orders[]" : `/orders[${index}]`, order);
}

let queue: Promise<unknown> = Promise.resolve();

export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
