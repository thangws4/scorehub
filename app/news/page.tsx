import { cacheLife } from 'next/cache'
import { Suspense } from 'react'
import { isFootball, parseRss, type NewsItem } from '@/lib/news'
import { vnDateTime } from '@/lib/supabase'

export const metadata = { title: 'Tin tức & chuyển nhượng' }

// [nguồn, url, chuyên mục bóng đá?] — feed thể thao chung được lọc bằng isFootball
const FEEDS: [string, string, boolean][] = [
  ['Thanh Niên', 'https://thanhnien.vn/rss/the-thao/bong-da-quoc-te.rss', true],
  ['Thanh Niên', 'https://thanhnien.vn/rss/the-thao/bong-da-viet-nam.rss', true],
  ['Tuổi Trẻ', 'https://tuoitre.vn/rss/bong-da.rss', true],
  ['VnExpress', 'https://vnexpress.net/rss/the-thao.rss', false],
  ['Dân Trí', 'https://dantri.com.vn/rss/the-thao.rss', false],
]

async function getNews() {
  'use cache'
  cacheLife('minutes')
  const results = await Promise.allSettled(
    FEEDS.map(async ([source, url, football]) => {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (ScoreHub RSS)' } })
      const items = parseRss(await res.text(), source)
      return football ? items : items.filter(isFootball)
    }),
  )
  const seen = new Set<string>()
  return results
    .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
    .filter((i) => !seen.has(i.link) && seen.add(i.link))
    .sort((a, b) => b.date.localeCompare(a.date))
}

export default function NewsPage() {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tải tin tức…</p>}>
      <News />
    </Suspense>
  )
}

const byline = (n: NewsItem) => (
  <p className="mt-1 text-sm italic text-chalk-400">{n.source}{n.date && <>, {vnDateTime(n.date)}</>}</p>
)
const photo = (n: NewsItem, className: string) =>
  n.image && (
    // eslint-disable-next-line @next/next/no-img-element -- ảnh từ nhiều báo, không cần tối ưu
    <img src={n.image} alt="" loading="lazy" referrerPolicy="no-referrer" className={`print w-full border border-frame object-cover ${className}`} />
  )
const ext = { target: '_blank', rel: 'noopener noreferrer' }

// Một trang: tin bóng đá ở cột chính, chuyển nhượng ở cột bên lề như chuyên mục của báo
async function News() {
  const all = await getNews()
  const transfers = all.filter((i) => i.transfer).slice(0, 20)
  const [lead, ...rest] = all.filter((i) => !i.transfer).slice(0, 46)

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        <div className="mb-3 flex items-baseline justify-between border-b border-frame pb-1">
          <h1 className="text-3xl">Tin bóng đá</h1>
          <a href="#chuyen-nhuong" className="font-semibold text-bulb lg:hidden">Chuyển nhượng</a>
        </div>
        {!lead && <p className="py-10 text-center italic text-chalk-400">Chưa có tin. Thử tải lại sau ít phút.</p>}
        {lead && (
          <a href={lead.link} {...ext} className="group grid gap-4 border-b-4 border-double border-frame pb-5 md:grid-cols-[3fr_2fr]">
            {photo(lead, 'aspect-[16/10]')}
            <div>
              <h2 className="text-4xl group-hover:text-bulb sm:text-5xl">{lead.title}</h2>
              {byline(lead)}
              <p className="mt-3 text-lg leading-relaxed">{lead.summary}</p>
            </div>
          </a>
        )}
        <div className="mt-5 gap-8 sm:columns-2 xl:columns-3 sm:[column-rule:1px_solid_var(--color-frame)]">
          {rest.map((n) => (
            <a key={n.link} href={n.link} {...ext} className="group mb-5 block break-inside-avoid border-b border-frame/40 pb-4">
              {photo(n, 'mb-2 aspect-[3/2]')}
              <h3 className="text-2xl group-hover:text-bulb">{n.title}</h3>
              {byline(n)}
              <p className="mt-1.5 line-clamp-3 leading-relaxed text-chalk-300">{n.summary}</p>
            </a>
          ))}
        </div>
      </div>

      <aside id="chuyen-nhuong" className="scroll-mt-4 lg:border-l lg:border-frame lg:pl-6">
        <h2 className="border-t-[3px] border-bulb pt-1 text-3xl">Chuyển nhượng</h2>
        {!transfers.length && <p className="mt-2 italic text-chalk-400">Chưa có tin chuyển nhượng mới.</p>}
        <ul className="divide-y divide-frame/30">
          {transfers.map((n, i) => (
            <li key={n.link}>
              <a href={n.link} {...ext} className="group block py-3">
                {i === 0 && photo(n, 'mb-2 aspect-[3/2]')}
                <h3 className="text-xl group-hover:text-bulb">{n.title}</h3>
                {byline(n)}
                {i < 3 && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-chalk-300">{n.summary}</p>}
              </a>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
