import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@sunnahfit/shared', '@sunnahfit/config', '@sunnahfit/design-tokens'],
  poweredByHeader: false,
};

export default nextConfig;
