import type { NextConfig } from "next";

const isCfExport = process.env.CF_EXPORT === "1";

const nextConfig: NextConfig = isCfExport
  ? {
      output: "export",
      images: { unoptimized: true },
      turbopack: {
        rules: {
          "*.css": {
            loaders: ["@tailwindcss/turbopack"],
            as: "*.css",
          },
        },
      },
    }
  : {
      output: "standalone",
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
