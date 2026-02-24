import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@slopism/shared", "@slopism/db", "@slopism/graph"],
};

export default nextConfig;
