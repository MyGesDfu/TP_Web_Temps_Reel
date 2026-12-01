import { Router } from "express";
import { subscribe } from "../sse";

export const eventsRouter = Router();

eventsRouter.get("/", (_req, res) => {
  const stream = subscribe(res, "flux global", () => true);
  stream.comment("connecté au flux global");
});
