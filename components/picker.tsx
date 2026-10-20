import Link from 'next/link'

type Comp = [code: string, label: string, region: string]
const FEATURED = ['CL', 'PL', 'PD', 'SA', 'BL1']

// Bộ chọn giải: bảng thả xuống nhóm theo khu vực (không phải kéo ngang), lối tắt 5 giải lớn trên màn hình rộng.
// key = giải đang chọn → <details> dựng lại và tự đóng sau khi chọn.
export function CompetitionPicker({ items, current, href, allLabel = 'Tất cả giải', showAll = true }: {
  items: Comp[]; current: string; href: (code: string) => string; allLabel?: string; showAll?: boolean
}) {
  const label = items.find(([c]) => c === current)?.[1] ?? allLabel
  const regions = Object.entries(Object.groupBy(items, ([, , r]) => r)) as [string, Comp[]][]
  const featured = items.filter(([c]) => FEATURED.includes(c))
  const link = (on: boolean) => `font-semibold ${on ? 'text-bulb underline decoration-2 underline-offset-4' : 'hover:text-bulb'}`

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <details key={current} className="relative">
        <summary className="flex cursor-pointer list-none items-center gap-2 border border-frame bg-panel-hi px-3 py-1.5 font-semibold hover:text-bulb [&::-webkit-details-marker]:hidden">
          <span className="max-w-[60vw] truncate">{label}</span>
          <span aria-hidden className="text-xs">▼</span>
        </summary>
        <div className="absolute left-0 z-40 mt-1 grid w-[min(92vw,46rem)] gap-x-6 gap-y-3 border-2 border-frame bg-panel p-4 shadow-[4px_4px_0_var(--color-frame)] sm:grid-cols-2 lg:grid-cols-3">
          {showAll && <Link href={href('')} className={`${link(!current)} sm:col-span-2 lg:col-span-3`}>{allLabel}</Link>}
          {regions.map(([region, comps]) => (
            <div key={region}>
              <h3 className="mb-0.5 border-b border-frame text-lg">{region}</h3>
              <ul>
                {comps.map(([code, name]) => (
                  <li key={code}><Link href={href(code)} className={`block py-0.5 ${link(code === current)}`}>{name}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
      {featured.length > 0 && (
        <nav aria-label="Giải nổi bật" className="hidden flex-wrap gap-x-4 lg:flex">
          {featured.map(([code, name]) => <Link key={code} href={href(code)} className={link(code === current)}>{name}</Link>)}
        </nav>
      )}
    </div>
  )
}
