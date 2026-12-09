import { loadEnvConfig } from "@next/env";
import { runMigrations } from "../src/db/migrate";

loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL não definida");
  process.exit(1);
}

runMigrations(url)
  .then(() => console.log("Migrations aplicadas."))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
