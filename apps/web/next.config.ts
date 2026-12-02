import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@portfolio/shared", "@portfolio/db"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
