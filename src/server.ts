import path from "node:path";
import express from "express";
import { apiNotFound, errorHandler } from "./errors";
import { eventsRouter } from "./routes/events";
import { ordersRouter } from "./routes/orders";
import { productsRouter } from "./routes/products";
import { usersRouter } from "./routes/users";
import { seed } from "./seed";
import { subscriberCount } from "./sse";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", subscribers: subscriberCount() });
});

app.use("/api/users", usersRouter);
app.use("/api/products", productsRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/events", eventsRouter);
app.use("/api", apiNotFound);
app.use(errorHandler);

async function start(): Promise<void> {
  await seed();
  app.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
  });
}

start().catch((error: unknown) => {
  console.error("Échec du démarrage", error);
  process.exit(1);
});
