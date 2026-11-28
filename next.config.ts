import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  // Dev-only in-memory Postgres; it loads its WASM from its own folder, so don't bundle it.
  serverExternalPackages: ["@electric-sql/pglite"],
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nobody may frame Brabbel (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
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
