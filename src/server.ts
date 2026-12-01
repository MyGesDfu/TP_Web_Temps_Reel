import express from "express";
import { initDb } from "./db";
import { apiNotFound, errorHandler } from "./errors";
import { resumeDeliveries } from "./orders";
import { api } from "./routes";

const PORT = Number(process.env.PORT) || 3000;

const app = express();

app.use(express.json());
app.use(express.static("public"));
app.use("/api", api);
app.use("/api", apiNotFound);
app.use(errorHandler);

initDb()
  .then(resumeDeliveries)
  .then(() => {
    app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
  })
  .catch((error: unknown) => {
    console.error("Échec du démarrage", error);
    process.exit(1);
  });
