import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(dirname, "../..");

const nextConfig: NextConfig = {
  outputFileTracingRoot: workspaceRoot,
  transpilePackages: ["@agent-chrome/shared"],
  turbopack: {
    root: workspaceRoot,
    resolveAlias: {
      "@agent-chrome/shared": "./packages/shared/src/index.ts",
    },
  },
};

export default nextConfig;
