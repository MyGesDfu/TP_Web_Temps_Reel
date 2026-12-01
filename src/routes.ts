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
import { parseId, parseOrderInput, parseStatusInput } from "./validation";

export const api = Router();

api.get("/health", (_req, res) => {
  res.json({ status: "ok", subscribers: subscriberCount() });
});

api.get("/users", async (_req, res) => {
  res.json(await getUsers());
});

api.get("/users/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const user = await findUser(id);
  if (!user) {
    throw new HttpError(404, `Utilisateur ${id} introuvable`);
  }
  res.json(user);
});

api.get("/products", async (_req, res) => {
  res.json(await getProducts());
});

api.get("/products/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const product = await findProduct(id);
  if (!product) {
    throw new HttpError(404, `Produit ${id} introuvable`);
  }
  res.json(product);
});

api.get("/orders", async (_req, res) => {
  res.json(await getOrders());
});

api.get("/orders/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const order = await findOrder(id);
  if (!order) {
    throw new HttpError(404, `Commande ${id} introuvable`);
  }
  res.json(order);
});

api.post("/orders", async (req, res) => {
  const order = await createOrder(parseOrderInput(req.body));
  res.status(201).location(`/api/orders/${order.id}`).json(order);
});

api.patch("/orders/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const target = parseStatusInput(req.body);
  res.json(await changeStatus(id, target));
});

api.get("/events", async (req, res) => {
  const lastEventId = lastEventIdOf(req);
  await exclusive(async () => {
    const events = await getEvents();
    const client = openStream(res);
    if (lastEventId !== null) {
      missedEvents(events, lastEventId, null).forEach((event) => send(client, event));
    }
  });
});

api.get("/orders/:id/events", async (req, res) => {
  const id = parseId(req.params.id);
  const lastEventId = lastEventIdOf(req);
  await exclusive(async () => {
    const order = await findOrder(id);
    if (!order) {
      throw new HttpError(404, `Commande ${id} introuvable`);
    }
    const events = await getEvents();
    const missed = lastEventId === null ? [] : missedEvents(events, lastEventId, id);
    if (lastEventId !== null && missed.length === 0 && isFinal(order)) {
      res.status(204).end();
      return;
    }
    const client = openStream(res, id);
    if (lastEventId === null) {
      sendOrderState(client, order, events.at(-1)?.id ?? 0);
    }
    missed.forEach((event) => send(client, event));
    if (isFinal(order)) {
      closeStream(client);
    }
  });
});
