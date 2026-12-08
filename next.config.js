const { i18n } = require("./next-i18next.config");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // for serverSideTranslations
  outputFileTracingIncludes: {
    "/**": ["./next-i18next.config.js"],
  },
  images: {
    // Icons come from /api/icons and /api/icon-proxy, whose URLs carry a query string
    localPatterns: [{ pathname: "/**" }],
    unoptimized: true,
  },
  i18n,
};

module.exports = nextConfig;
