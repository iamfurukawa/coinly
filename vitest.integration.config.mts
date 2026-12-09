import nextEnv from "@next/env";
import { defineConfig } from "vitest/config";

nextEnv.loadEnvConfig(process.cwd());

// Testes de integração: precisam do Postgres do docker compose (npm run db:up).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
