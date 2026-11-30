import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Marsad – Market analysis',
    short_name: 'Marsad',
    description: 'Stocks, forex, gold and commodities analysed on five fixed strategies. EN / عربي / עברית',
    // The proxy sends /dashboard to the user's language, so the app opens straight on the dashboard.
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0A0E14',
    theme_color: '#0A0E14',
    categories: ['finance', 'business'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Dashboard', url: '/dashboard', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Plans', url: '/#pricing', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
