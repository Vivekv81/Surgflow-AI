import type { NextConfig } from "next";

// The Next.js app is only a frontend. In development and in the cloud preview
// every /api request is forwarded to the FastAPI service so the browser can use
// a single origin; in production NEXT_PUBLIC_API_BASE_URL points the client
// straight at the deployed FastAPI instance instead.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:8000";

// Hostname of the environment that serves the dev server (set per process, so no
// temporary hostname is committed to the repository).
const devOrigin = process.env.NEXT_DEV_ORIGIN;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: devOrigin ? [devOrigin] : undefined,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
