import type { NextConfig } from "next";

// Static export: the same build serves the web (Vercel) and the Android app (Capacitor).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  // Required by Tailwind v4 on Next.js 16 (Turbopack). Removing this ships an app with no styles.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
