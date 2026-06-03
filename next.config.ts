import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  reactStrictMode: true,
};

export default nextConfig;
