import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(dirname, "../..");

const nextConfig: NextConfig = {
  outputFileTracingRoot: workspaceRoot,
  transpilePackages: ["@4gent/shared"],
  turbopack: {
    root: workspaceRoot,
    resolveAlias: {
      "@4gent/shared": "./packages/shared/src/index.ts",
    },
  },
};

export default nextConfig;
