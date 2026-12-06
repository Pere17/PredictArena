import type { NextConfig } from "next";

/* Server secrets are read from the repository's root .env by src/lib/server/env.ts
   (shared with the Python app). None are exposed to the browser. */
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
