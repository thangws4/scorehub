import { cacheLife } from 'next/cache'
import { isFootball, parseRss } from './news'

// [nguồn, url, chuyên mục bóng đá?] — feed thể thao chung được lọc bằng isFootball
const FEEDS: [string, string, boolean][] = [
  ['Thanh Niên', 'https://thanhnien.vn/rss/the-thao/bong-da-quoc-te.rss', true],
  ['Thanh Niên', 'https://thanhnien.vn/rss/the-thao/bong-da-viet-nam.rss', true],
  ['Tuổi Trẻ', 'https://tuoitre.vn/rss/bong-da.rss', true],
  ['VnExpress', 'https://vnexpress.net/rss/the-thao.rss', false],
  ['Dân Trí', 'https://dantri.com.vn/rss/the-thao.rss', false],
]

export async function getNews() {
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
