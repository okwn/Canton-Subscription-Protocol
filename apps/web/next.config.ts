import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_API_URL: process.env['NEXT_PUBLIC_API_URL'] || 'http://localhost:3001',
    NEXT_PUBLIC_APP_NAME: 'Canton Subscription Protocol',
  },
};

export default nextConfig;
