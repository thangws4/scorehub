import Link from 'next/link'
import { cacheLife } from 'next/cache'
import { Suspense } from 'react'
import { parseRss } from '@/lib/news'
import { vnDateTime } from '@/lib/supabase'

const FEEDS = [
  ['VnExpress', 'https://vnexpress.net/rss/the-thao.rss'],
  ['Thanh Niên', 'https://thanhnien.vn/rss/the-thao.rss'],
  ['Tuổi Trẻ', 'https://tuoitre.vn/rss/the-thao.rss'],
  ['Dân Trí', 'https://dantri.com.vn/rss/the-thao.rss'],
]

async function getNews() {
  'use cache'
  cacheLife('minutes')
  const results = await Promise.allSettled(
    FEEDS.map(async ([source, url]) => {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (ScoreHub RSS)' } })
      return parseRss(await res.text(), source)
    }),
  )
  const seen = new Set<string>()
  return results
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter((i) => !seen.has(i.link) && seen.add(i.link))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export default function NewsPage({ searchParams }: PageProps<'/news'>) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Đang tải tin tức…</p>}>
      <News searchParams={searchParams} />
    </Suspense>
  )
}

async function News({ searchParams }: Pick<PageProps<'/news'>, 'searchParams'>) {
  const transfer = (await searchParams).tab === 'transfer'
  const items = (await getNews()).filter((i) => !transfer || i.transfer).slice(0, 60)
  const tab = (active: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold ${active ? 'bg-emerald-400 text-zinc-950' : 'border border-white/15 text-zinc-300'}`

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Link href="/news" className={tab(!transfer)}>Tin thể thao</Link>
        <Link href="/news?tab=transfer" className={tab(transfer)}>Chuyển nhượng</Link>
      </div>
      <ul className="space-y-3">
        {items.map((n) => (
          <li key={n.link}>
            <a href={n.link} target="_blank" rel="noopener noreferrer" className="flex gap-4 rounded-xl border border-white/10 bg-zinc-900/60 p-3 transition hover:border-white/30">
              {n.image && (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh từ nhiều báo, không cần tối ưu
                <img src={n.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-20 w-28 shrink-0 rounded-lg object-cover sm:h-24 sm:w-36" />
              )}
              <div className="min-w-0">
                <h2 className="line-clamp-2 font-semibold leading-snug">{n.title}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{n.summary}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {n.source}{n.date && ` · ${vnDateTime(n.date)}`}
                  {n.transfer && <span className="ml-2 rounded bg-amber-400/15 px-1.5 py-0.5 text-amber-300">Chuyển nhượng</span>}
                </p>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {!items.length && <p className="text-center text-zinc-500">Chưa có tin.</p>}
    </div>
  )
}
