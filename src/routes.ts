import { Router } from "express";
import { exclusive, findOrder, findProduct, findUser, getOrders, getProducts, getUsers } from "./db";
import { HttpError } from "./errors";
import { changeStatus, createOrder } from "./orders";
import {
  closeStream,
  getEvents,
  isFinal,
  lastEventIdOf,
  missedEvents,
  openStream,
  send,
  sendOrderState,
  subscriberCount,
} from "./sse";
import { parseId, parseOrderInput, parseStatus } from "./validation";

export const api = Router();

function orNotFound<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new HttpError(404, `${what} introuvable`);
  return value;
}

api.get("/health", (_req, res) => {
  res.json({ status: "ok", subscribers: subscriberCount() });
});

api.get("/users", async (_req, res) => {
  res.json(await getUsers());
});

api.get("/users/:id", async (req, res) => {
  res.json(orNotFound(await findUser(parseId(req.params.id)), "Utilisateur"));
});

api.get("/products", async (_req, res) => {
  res.json(await getProducts());
});

api.get("/products/:id", async (req, res) => {
  res.json(orNotFound(await findProduct(parseId(req.params.id)), "Produit"));
});

api.get("/orders", async (_req, res) => {
  res.json(await getOrders());
});

api.get("/orders/:id", async (req, res) => {
  res.json(orNotFound(await findOrder(parseId(req.params.id)), "Commande"));
});

api.post("/orders", async (req, res) => {
  const order = await createOrder(parseOrderInput(req.body));
  res.status(201).location(`/api/orders/${order.id}`).json(order);
});

api.patch("/orders/:id", async (req, res) => {
  res.json(await changeStatus(parseId(req.params.id), parseStatus(req.body)));
});

api.get("/events", async (req, res) => {
  const lastId = lastEventIdOf(req);
  await exclusive(async () => {
    const client = openStream(res);
    if (lastId !== null) {
      missedEvents(await getEvents(), lastId, null).forEach((event) => send(client, event));
    }
  });
});

api.get("/orders/:id/events", async (req, res) => {
  const id = parseId(req.params.id);
  const lastId = lastEventIdOf(req);

  await exclusive(async () => {
    const order = orNotFound(await findOrder(id), "Commande");
    const events = await getEvents();
    const missed = lastId === null ? [] : missedEvents(events, lastId, id);

    if (lastId !== null && missed.length === 0 && isFinal(order)) {
      res.status(204).end();
      return;
    }

    const client = openStream(res, id);
    if (lastId === null) sendOrderState(client, order, events.at(-1)?.id ?? 0);
    missed.forEach((event) => send(client, event));
    if (isFinal(order)) closeStream(client);
  });
});
