import { Router } from "express";
import { findAll } from "../db";
import { findOrFail, parseId } from "../lookup";

export const usersRouter = Router();

usersRouter.get("/", async (_req, res) => {
  res.json(await findAll("users"));
});

usersRouter.get("/:id", async (req, res) => {
  res.json(await findOrFail("users", parseId(req.params.id)));
});
