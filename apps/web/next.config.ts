import type { NextConfig } from "next";

// Static export: the public sandbox is plain files (GitHub Pages under /projects/genesis-evolution-explorer/demo, or nginx in Docker).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const config: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  transpilePackages: ["@genesis/domain", "@genesis/motion", "@genesis/telemetry", "@genesis/sdk"],
  typescript: { ignoreBuildErrors: true }, // type-checked separately by `npm run typecheck`
  productionBrowserSourceMaps: false,
};
export default config;
