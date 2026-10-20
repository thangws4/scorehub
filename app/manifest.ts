import type { MetadataRoute } from 'next'

// Cho phép "Thêm vào màn hình chính" — trên iPhone, Web Push chỉ chạy khi web được cài như app
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ScoreHub — Tỉ số trực tiếp & dự đoán',
    short_name: 'ScoreHub',
    description: 'Tỉ số bóng đá trực tiếp, dự đoán tỉ số, tin tức và chuyển nhượng.',
    start_url: '/',
    display: 'standalone',
    background_color: '#031335',
    theme_color: '#031335',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
