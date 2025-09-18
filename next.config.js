/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: [],
  },
  // This app is entirely static on the server; all model work is on the client.
  eslint: { ignoreDuringBuilds: true }
};
module.exports = nextConfig;