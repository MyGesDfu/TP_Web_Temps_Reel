import path from "node:path";
import express from "express";
import { seed } from "./seed";

const PORT = Number(process.env.PORT ?? 3000);

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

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
