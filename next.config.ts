import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep native SQLite addon out of webpack server bundles.
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
