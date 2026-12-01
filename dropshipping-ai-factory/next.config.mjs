/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  transpilePackages: ["three"],
  // Server-only secrets are read from process.env in API routes; nothing here is exposed to the browser.
};
export default nextConfig;
