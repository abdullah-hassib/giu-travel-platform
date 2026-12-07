import type { NextConfig } from "next";

// A fixed server-side upstream. Never accept an origin supplied by the browser.
const upstream = new URL(process.env.API_PROXY_ORIGIN ?? "http://localhost:3000");
if (!['http:', 'https:'].includes(upstream.protocol) || upstream.username || upstream.password ||
    upstream.pathname !== '/' || upstream.search || upstream.hash) {
  throw new Error("API_PROXY_ORIGIN must be an HTTP(S) origin without credentials, path, query or fragment.");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${upstream.origin}/api/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
    ] }];
  },
};

export default nextConfig;
