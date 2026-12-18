import type { NextConfig } from "next";

// `npm run build:example` sets this to export the in-browser sample-data example for GitHub Pages.
const hostedExample = process.env.NEXT_PUBLIC_HOSTED_EXAMPLE === "true";
// Where the hosted example is served. CI sets PAGES_BASE_PATH to the full Pages path
// (e.g. /snow-packs/packs/auto-finance-portfolio-analytics/try); lib/hosted.ts uses the same value.
const basePath = (process.env.PAGES_BASE_PATH || "/try").replace(/\/+$/, "");

const nextConfig: NextConfig = hostedExample
  ? {
      output: "export",
      basePath,
      trailingSlash: true,
      images: { unoptimized: true },
    }
  : {};

export default nextConfig;
