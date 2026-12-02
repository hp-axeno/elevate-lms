/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true }, // type safety is enforced by `npm run typecheck` in CI
  serverExternalPackages: ['mammoth', 'unpdf', 'nodemailer'],
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  experimental: { serverActions: { bodySizeLimit: '25mb' } },
  // readable, permanent addresses for learning content (old links keep working)
  async redirects() {
    return [
      { source: '/learn/module/:id', destination: '/learn/courses/:id', permanent: true },
      { source: '/learn/catalogue/:id', destination: '/learn/catalogues/:id', permanent: true },
      { source: '/learn/path/:id', destination: '/learn/paths/:id', permanent: true },
    ];
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      ],
    }];
  },
};
export default nextConfig;
