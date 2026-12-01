import { Router } from "express";
import { findAll } from "../db";
import { findOrFail, parseId } from "../lookup";

export const productsRouter = Router();

productsRouter.get("/", async (_req, res) => {
  res.json(await findAll("products"));
});

productsRouter.get("/:id", async (req, res) => {
  res.json(await findOrFail("products", parseId(req.params.id)));
});
