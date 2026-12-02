import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Elevate Learning', short_name: 'Elevate', start_url: '/home', display: 'standalone',
    background_color: '#F7F5F2', theme_color: '#1E1E1E',
    icons: [{ src: '/brand/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
