import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { Anton, Newsreader } from 'next/font/google'
import { Ball, Search } from '@/components/icons'
import { AccountLink } from '@/components/account'
import { Dateline, NotificationBell } from '@/components/user'
import './globals.css'

const anton = Anton({ variable: '--font-anton', subsets: ['latin', 'vietnamese'], weight: '400' })
const newsreader = Newsreader({ variable: '--font-newsreader', subsets: ['latin', 'vietnamese'], style: ['normal', 'italic'] })

export const metadata: Metadata = {
  title: { default: 'ScoreHub — Tỉ số trực tiếp & dự đoán', template: '%s · ScoreHub' },
  description: 'Tỉ số bóng đá trực tiếp, dự đoán tỉ số, tin tức, chuyển nhượng và thông tin cầu thủ.',
  applicationName: 'ScoreHub',
}

export const viewport: Viewport = { themeColor: '#f3d8cc' }

const NAV = [
  ['/', 'Tỉ số'],
  ['/standings', 'Bảng xếp hạng'],
  ['/news', 'Tin tức & chuyển nhượng'],
  ['/players', 'Cầu thủ'],
  ['/favorites', 'Yêu thích'],
]

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className={`${anton.variable} ${newsreader.variable} antialiased`}>
      <body className="flex min-h-screen flex-col font-sans">
        <header className="mx-auto w-full max-w-7xl px-4 pt-2">
          <div className="flex items-center justify-between gap-3 text-sm italic text-chalk-400">
            <span className="hidden sm:inline"><Dateline /></span>
            <span className="hidden md:inline">Nhật báo bóng đá trực tuyến</span>
            <span className="flex items-center gap-2">
              <form action="/search" role="search" className="flex items-center border-b border-frame not-italic">
                <input name="q" placeholder="Tìm đội, cầu thủ…" aria-label="Tìm đội, cầu thủ, giải đấu" className="w-32 bg-transparent px-1 py-0.5 sm:w-48" />
                <button aria-label="Tìm" className="px-1 text-base text-chalk-100 hover:text-bulb"><Search /></button>
              </form>
              <NotificationBell />
              <AccountLink />
            </span>
          </div>
          {/* Măng-sét + mục lục: chung một hàng trên màn hình rộng */}
          <div className="flex flex-col border-y-4 border-double border-frame lg:flex-row lg:items-center lg:justify-between">
            <Link href="/" className="flex items-center justify-center gap-2.5 py-2 lg:py-1.5" aria-label="ScoreHub — trang chủ">
              <Ball className="text-4xl sm:text-5xl" />
              <span className="font-display text-5xl leading-none tracking-tight sm:text-6xl">ScoreHub</span>
            </Link>
            <nav aria-label="Chuyên mục" className="border-t border-frame lg:border-0">
              <ul className="flex flex-wrap justify-center py-1 font-semibold">
                {NAV.map(([href, label]) => (
                  <li key={href} className="shrink-0 border-frame/40 [&:not(:first-child)]:border-l">
                    <Link href={href} className="block px-3 py-0.5 hover:text-bulb">{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5">{children}</main>
        <footer className="mx-auto w-full max-w-7xl px-4 pb-6">
          <div className="flex flex-col items-center gap-2 border-t-4 border-double border-frame pt-4 text-center text-sm text-chalk-400 sm:flex-row sm:justify-between sm:text-left">
            <span className="flex items-center gap-2 text-chalk-100">
              <Ball className="text-2xl" />
              <span className="font-display text-2xl">ScoreHub</span>
            </span>
            <p>Tỉ số: football-data.org, TheSportsDB, API-Football. Tin tức: Thanh Niên, Tuổi Trẻ, VnExpress, Dân Trí</p>
          </div>
        </footer>
      </body>
    </html>
  )
}
