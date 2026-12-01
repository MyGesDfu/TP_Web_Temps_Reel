import { Router } from "express";
import { findAll } from "../db";
import { findOrFail, parseId } from "../lookup";
import { createOrder, updateOrderStatus } from "../services/orders";
import { parseOrderInput, parseStatusInput } from "../validation";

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

ordersRouter.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const target = parseStatusInput(req.body);
  res.json(await updateOrderStatus(id, target));
});
