import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  devIndicators: false,
  // Pricing and refund pages were removed (ClassSphere is free): send old links somewhere useful
  async redirects() {
    return [
      { source: "/pricing", destination: "/register", permanent: true },
      { source: "/refund", destination: "/terms", permanent: true },
      { source: "/refund-policy", destination: "/terms", permanent: true },
    ];
  },
  experimental: {
    // Pages hold no data themselves (the browser loads it from the API), so an opened page can be reused without a server trip
    staleTimes: { dynamic: 300 },
    // Signed-in areas render client-side after the session check; validate only segments that opt in
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    resolveAlias: {
      canvg: "./src/lib/empty.ts",
      html2canvas: "./src/lib/empty.ts",
      dompurify: "./src/lib/empty.ts",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      canvg: false,
      html2canvas: false,
      dompurify: false,
    };
    return config;
  },
};

export default nextConfig;
