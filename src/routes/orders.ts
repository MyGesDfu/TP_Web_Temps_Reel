import { Router } from "express";
import { findAll } from "../db";
import { findOrFail, parseId } from "../lookup";
import { createOrder, parseOrderInput } from "../services/orders";

export const ordersRouter = Router();

ordersRouter.get("/", async (_req, res) => {
  res.json(await findAll("orders"));
});

ordersRouter.get("/:id", async (req, res) => {
  res.json(await findOrFail("orders", parseId(req.params.id)));
});

ordersRouter.post("/", async (req, res) => {
  const order = await createOrder(parseOrderInput(req.body));
  res.status(201).location(`/api/orders/${order.id}`).json(order);
});
