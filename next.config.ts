import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Addresses the app has had before, still in bookmarks and in home-screen
  // shortcuts. The query (?fase=, ?lift=, ?semana=) travels along.
  async redirects() {
    return [
      {
        source: "/progreso",
        has: [{ type: "query" as const, key: "lift" }],
        destination: "/tu/pesos",
        permanent: false,
      },
      ...[
        ["/historial", "/temporada"],
        ["/progreso", "/temporada"],
        ["/programa", "/temporada"],
        ["/motor", "/tu/pesos"],
        ["/ajustes", "/tu"],
        ["/fuerza/:fecha", "/dia/:fecha"],
        ["/carrera/:fecha", "/dia/:fecha"],
      ].map(([source, destination]) => ({ source, destination, permanent: false })),
    ];
  },
  async headers() {
    return [
      {
        // The service worker must never be cached: a stale worker keeps
        // serving a stale shell long after a deploy.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
