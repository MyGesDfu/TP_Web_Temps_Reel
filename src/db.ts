import { Config, JsonDB } from "node-json-db";
import type { Order, Product, User } from "./types";

export const db = new JsonDB(new Config(process.env.DB_PATH ?? "data/db", true, true, "/"));

const initialUsers: User[] = [
  { id: 1, name: "Alice Martin", username: "alice", email: "alice@example.com" },
  { id: 2, name: "Bruno Petit", username: "bruno", email: "bruno@example.com" },
  { id: 3, name: "Chloé Bernard", username: "chloe", email: "chloe@example.com" },
];

const initialProducts: Product[] = [
  { id: 1, name: "Clavier mécanique", stock: 5 },
  { id: 2, name: "Souris sans fil", stock: 8 },
  { id: 3, name: "Écran 27 pouces", stock: 3 },
  { id: 4, name: "Casque audio", stock: 4 },
];

export async function initDb(): Promise<void> {
  if (!(await db.exists("/users"))) await db.push("/users", initialUsers);
  if (!(await db.exists("/products"))) await db.push("/products", initialProducts);
  if (!(await db.exists("/orders"))) await db.push("/orders", []);
  if (!(await db.exists("/events"))) await db.push("/events", []);
}

export const getUsers = (): Promise<User[]> => db.getObject<User[]>("/users");
export const getProducts = (): Promise<Product[]> => db.getObject<Product[]>("/products");
export const getOrders = (): Promise<Order[]> => db.getObject<Order[]>("/orders");

export async function findUser(id: number): Promise<User | undefined> {
  return (await getUsers()).find((user) => user.id === id);
}

export async function findProduct(id: number): Promise<Product | undefined> {
  return (await getProducts()).find((product) => product.id === id);
}

export async function findOrder(id: number): Promise<Order | undefined> {
  return (await getOrders()).find((order) => order.id === id);
}

export async function saveProduct(product: Product): Promise<void> {
  const index = await db.getIndex("/products", product.id);
  await db.push(`/products[${index}]`, product, true);
}

export async function saveOrder(order: Order): Promise<void> {
  const index = await db.getIndex("/orders", order.id);
  await db.push(index === -1 ? "/orders[]" : `/orders[${index}]`, order, true);
}

let queue: Promise<unknown> = Promise.resolve();

export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}
