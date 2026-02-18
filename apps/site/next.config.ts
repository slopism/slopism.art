import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@slopism/shared", "@slopism/db", "@slopism/graph"],
};

export default nextConfig;
