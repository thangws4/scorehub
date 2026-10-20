import type { Metadata } from 'next'
import Link from 'next/link'
import { Inter } from 'next/font/google'
import { NotificationBell } from '@/components/user'
import './globals.css'

const inter = Inter({ variable: '--font-inter', subsets: ['latin', 'vietnamese'] })

export const metadata: Metadata = {
  title: 'ScoreHub — Tỉ số trực tiếp & dự đoán',
  description: 'Tỉ số bóng đá trực tiếp, dự đoán tỉ số, tin tức, chuyển nhượng và thông tin cầu thủ.',
}

const NAV = [
  ['/', 'Tỉ số'],
  ['/news', 'Tin tức'],
  ['/news?tab=transfer', 'Chuyển nhượng'],
  ['/players', 'Cầu thủ'],
  ['/favorites', 'Yêu thích'],
]

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className={`${inter.variable} antialiased`}>
      <body className="min-h-screen font-sans">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-zinc-950">
          <nav className="mx-auto flex max-w-3xl items-center gap-1 px-4 py-2">
            <Link href="/" className="mr-2 shrink-0 font-black tracking-tight">
              ⚽ Score<span className="text-emerald-400">Hub</span>
            </Link>
            <div className="flex flex-1 gap-1 overflow-x-auto text-sm">
              {NAV.map(([href, label]) => (
                <Link key={href} href={href} className="shrink-0 rounded-full px-3 py-1.5 text-zinc-300 hover:bg-white/10 hover:text-white">
                  {label}
                </Link>
              ))}
            </div>
            <NotificationBell />
          </nav>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      </body>
    </html>
  )
}
