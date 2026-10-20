import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Inter } from 'next/font/google'
import { NotificationBell } from '@/components/user'
import './globals.css'

const inter = Inter({ variable: '--font-inter', subsets: ['latin', 'vietnamese'] })

export const metadata: Metadata = {
  title: { default: 'ScoreHub — Tỉ số trực tiếp & dự đoán', template: '%s · ScoreHub' },
  description: 'Tỉ số bóng đá trực tiếp, dự đoán tỉ số, tin tức, chuyển nhượng và thông tin cầu thủ.',
  applicationName: 'ScoreHub',
}

export const viewport: Viewport = { themeColor: '#031335' }

const NAV = [
  ['/', 'Tỉ số'],
  ['/standings', 'BXH'],
  ['/news', 'Tin tức'],
  ['/news?tab=transfer', 'Chuyển nhượng'],
  ['/players', 'Cầu thủ'],
  ['/favorites', 'Yêu thích'],
]

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className={`${inter.variable} antialiased`}>
      <body className="flex min-h-screen flex-col font-sans">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950">
          <nav className="mx-auto flex max-w-3xl items-center gap-1 px-4 py-2">
            <Link href="/" className="mr-2 flex shrink-0 items-center gap-1.5" aria-label="ScoreHub — trang chủ">
              <Image src="/logo-mark.png" alt="" width={40} height={40} priority />
              <span className="hidden text-lg font-black italic tracking-tight sm:inline">
                SCORE<span className="text-brand-400">HUB</span>
              </span>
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
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-white/10 px-4 py-8 text-center text-xs text-zinc-500">
          <Image src="/logo.png" alt="ScoreHub — Live football & scores" width={220} height={180} className="mx-auto" />
          <p className="mt-3">Dữ liệu: football-data.org, TheSportsDB · Tin tức: VnExpress, Thanh Niên, Tuổi Trẻ, Dân Trí</p>
        </footer>
      </body>
    </html>
  )
}
