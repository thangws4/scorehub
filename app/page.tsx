import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { MatchList } from '@/components/live'
import { COMPETITIONS, VIETNAM_ID, supabase, vnDay } from '@/lib/supabase'

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Đang tải lịch thi đấu…</p>}>
      <Scores searchParams={searchParams} />
    </Suspense>
  )
}

async function Scores({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const sp = await searchParams
  await connection() // dùng giờ hiện tại để chọn "hôm nay" → chỉ render lúc có request
  const raw = typeof sp.date === 'string' ? sp.date : ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !isNaN(Date.parse(raw)) ? raw : vnDay(new Date())
  const c = typeof sp.c === 'string' && COMPETITIONS.some(([code]) => code === sp.c) ? sp.c : ''

  let query = supabase.from('matches').select('*').order('utc_date')
  if (c === 'VN') {
    // ĐT Việt Nam đá thưa → hiện toàn bộ lịch/kết quả thay vì theo ngày
    query = query.or(`home_team_id.eq.${VIETNAM_ID},away_team_id.eq.${VIETNAM_ID}`)
  } else {
    const start = new Date(`${date}T00:00:00+07:00`)
    query = query.gte('utc_date', start.toISOString()).lt('utc_date', new Date(+start + 864e5).toISOString())
    if (c) query = query.eq('competition_code', c)
  }
  const { data, error } = await query
  if (error) throw error

  const shift = (n: number) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10)
  const href = (p: { date?: string; c?: string }) => {
    const q = new URLSearchParams({ ...(c && { c }), date, ...p })
    if (!q.get('c')) q.delete('c')
    return `/?${q}`
  }
  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1 text-sm ${active ? 'border-brand-400 bg-brand-400 text-navy-950 font-semibold' : 'border-white/15 text-zinc-300 hover:border-white/40'}`

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Link href={href({ c: '' })} className={chip(!c)}>Tất cả</Link>
        {COMPETITIONS.map(([code, label]) => (
          <Link key={code} href={href({ c: code })} className={chip(c === code)}>{label}</Link>
        ))}
      </div>

      {c !== 'VN' && (
        <div className="flex items-center justify-between gap-2">
          <Link href={href({ date: shift(-1) })} className="rounded-lg px-3 py-2 hover:bg-white/10" aria-label="Ngày trước">‹</Link>
          <form className="flex items-center gap-2">
            {c && <input type="hidden" name="c" value={c} />}
            <input type="date" name="date" defaultValue={date} className="rounded-lg border border-white/15 bg-navy-900 px-3 py-1.5 text-sm" aria-label="Chọn ngày" />
            <button className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">Xem</button>
            {date !== vnDay(new Date()) && <Link href={href({ date: vnDay(new Date()) })} className="text-sm text-brand-400">Hôm nay</Link>}
          </form>
          <Link href={href({ date: shift(1) })} className="rounded-lg px-3 py-2 hover:bg-white/10" aria-label="Ngày sau">›</Link>
        </div>
      )}

      {data.length ? (
        <MatchList key={`${c}-${date}`} initial={data} grouped={c !== 'VN'} />
      ) : (
        <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-zinc-500">Không có trận đấu nào.</p>
      )}
    </div>
  )
}
