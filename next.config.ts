import type { NextConfig } from "next";

/**
 * Static export for GitHub Pages.
 * - The site is served at https://<user>.github.io/patrimonio/ → basePath.
 * - Everything is prerendered to ./out (then copied to ./docs).
 * - If you rename the repo, change basePath (and rebuild) or the URLs will 404.
 */
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/patrimonio",
  images: { unoptimized: true },
  trailingSlash: true,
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
