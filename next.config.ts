import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The word lists are read from disk at runtime; ship them with every server function.
  outputFileTracingIncludes: {
    "/*": ["data/words/*.txt"],
  },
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
