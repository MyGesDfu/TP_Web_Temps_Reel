import type { ErrorRequestHandler } from "express";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
  } else if (err instanceof SyntaxError) {
    res.status(400).json({ error: "JSON invalide" });
  } else {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};
