import { Router } from "express";
import { findAll } from "../db";
import { findOrFail, parseId } from "../lookup";

export const ordersRouter = Router();

ordersRouter.get("/", async (_req, res) => {
  res.json(await findAll("orders"));
});

ordersRouter.get("/:id", async (req, res) => {
  res.json(await findOrFail("orders", parseId(req.params.id)));
});
