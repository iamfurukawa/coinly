import { defineConfig } from "vitest/config";

// Testes unitários: rápidos, sem banco nem rede.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
