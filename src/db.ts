import fs from "node:fs";
import path from "node:path";
import { Config, JsonDB } from "node-json-db";
import type { Order, Product, User } from "./types";

const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

export const db = new JsonDB(new Config(path.join(dataDir, "db.json"), false, true, "/"));

export type Collections = {
  users: User;
  products: Product;
  orders: Order;
};

type Counter = "orders" | "events";

class Mutex {
  private queue: Promise<void> = Promise.resolve();

  run<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

const mutex = new Mutex();

export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  return mutex.run(task);
}

export type Transaction = {
  afterCommit(callback: () => void): void;
};

export function transaction<T>(task: (tx: Transaction) => Promise<T>): Promise<T> {
  return mutex.run(async () => {
    const callbacks: Array<() => void> = [];
    let result: T;
    try {
      result = await task({ afterCommit: (callback) => callbacks.push(callback) });
      await db.save();
    } catch (error) {
      await db.reload();
      throw error;
    }
    callbacks.forEach((callback) => callback());
    return result;
  });
}

export async function findAll<K extends keyof Collections>(name: K): Promise<Collections[K][]> {
  const records = await db.getObjectDefault<Record<string, Collections[K]>>(`/${name}`, {});
  return Object.values(records);
}

export function findById<K extends keyof Collections>(
  name: K,
  id: number,
): Promise<Collections[K] | undefined> {
  return db.getObjectDefault<Collections[K] | undefined>(`/${name}/${id}`, undefined);
}

export async function store<K extends keyof Collections>(name: K, entity: Collections[K]): Promise<void> {
  await db.push(`/${name}/${entity.id}`, entity, true);
}

export async function nextId(counter: Counter): Promise<number> {
  const counterPath = `/counters/${counter}`;
  const next = (await db.getObjectDefault<number>(counterPath, 0)) + 1;
  await db.push(counterPath, next, true);
  return next;
}
