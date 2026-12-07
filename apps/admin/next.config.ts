import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @dc/shared is published as raw TypeScript (no build step), so Next must
  // transpile it.
  transpilePackages: ["@dc/shared"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
