import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const testEnv = loadEnv(mode || "test", process.cwd(), "");

  return {
    plugins: [react(), tsconfigPaths()],
    test: {
      unstubGlobals: true,
      coverage: {
        provider: "v8",
        include: ["lib/**/*.ts", "app/**/actions.ts"],
        exclude: [
          "lib/prisma.ts",
          "lib/auth.ts",
          "lib/generated/**",
          "**/*.test.{ts,tsx}",
        ],
        reporter: ["text", "html"],
        thresholds: {
          lines: 70,
          branches: 60,
        },
      },
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            environment: "jsdom",
            include: ["{lib,app,components}/**/*.test.{ts,tsx}"],
          },
        },
        {
          extends: true,
          test: {
            name: "integrasi",
            environment: "node",
            include: ["tests/integrasi/**/*.test.ts"],
            env: testEnv,
            setupFiles: ["./tests/setup-integrasi.ts"],
            fileParallelism: false,
          },
        },
        {
          extends: true,
          test: {
            name: "api-lama",
            environment: "node",
            include: [
              "tests/api/**/*.test.ts",
              "tests/aksi/**/*.test.ts",
              "tests/eksternal/**/*.test.ts",
              "tests/keamanan/**/*.test.ts",
              "tests/kripto/**/*.test.ts",
            ],
            env: testEnv,
            fileParallelism: false,
          },
        },
      ],
    },
  };
});
