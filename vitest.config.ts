import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "practice-app/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
