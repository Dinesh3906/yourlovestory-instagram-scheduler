/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // We can add configuration for image domains if we load images from Vercel Blob
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
      },
    ],
  },
};

module.exports = nextConfig;
