import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { DateBar } from '@/components/datebar'
import { CompetitionPicker } from '@/components/picker'
import { RatingBadge } from '@/components/details'
import { Assist, Ball } from '@/components/icons'
import { MatchList } from '@/components/live'
import { Avatar } from '@/components/ui'
import type { PlayerRating } from '@/lib/apif'
import { MATCH_COLS, COMPETITIONS, VIETNAM_ID, activeCompetitions, supabase, vnDay, type Match } from '@/lib/supabase'

export default function Home({ searchParams }: PageProps<'/'>) {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tải lịch thi đấu…</p>}>
      <Scores searchParams={searchParams} />
    </Suspense>
  )
}

async function Scores({ searchParams }: Pick<PageProps<'/'>, 'searchParams'>) {
  const sp = await searchParams
  await connection() // dùng giờ hiện tại để chọn "hôm nay" → chỉ render lúc có request
  const today = vnDay(new Date())
  const raw = typeof sp.date === 'string' ? sp.date : ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !isNaN(Date.parse(raw)) ? raw : today
  const c = typeof sp.c === 'string' && COMPETITIONS.some(([code]) => code === sp.c) ? sp.c : ''

  let query = supabase.from('matches').select(MATCH_COLS).order('utc_date')
  if (c === 'VN') {
    // ĐT Việt Nam đá thưa → hiện toàn bộ lịch/kết quả thay vì theo ngày
    query = query.or(`home_team_id.eq.${VIETNAM_ID},away_team_id.eq.${VIETNAM_ID}`)
  } else {
    const start = new Date(`${date}T00:00:00+07:00`)
    query = query.gte('utc_date', start.toISOString()).lt('utc_date', new Date(+start + 864e5).toISOString())
    if (c) query = query.eq('competition_code', c)
  }
  const [{ data, error }, active] = await Promise.all([query.returns<Match[]>(), activeCompetitions()])
  if (error) throw error
  // Giải đang chọn vẫn hiện trong bộ lọc dù đã hết mùa
  const filters = c && !active.some(([code]) => code === c) ? [...active, COMPETITIONS.find(([code]) => code === c)!] : active

  const stars = await bestPlayers(data)
  const filterHref = (code: string) => `/?${new URLSearchParams({ ...(code && { c: code }), ...(date !== today && { date }) })}`

  return (
    <div className="space-y-4">
      {/* Thanh công cụ: lọc giải (chỉ giải đang diễn ra) + dải ngày */}
      <div className="flex flex-col gap-2 border-b border-frame pb-2 lg:flex-row lg:items-center lg:justify-between">
        <CompetitionPicker items={filters} current={c} href={filterHref} />
        {c !== 'VN' && <div className="shrink-0 self-start border border-frame xl:self-auto"><DateBar date={date} today={today} c={c} /></div>}
      </div>

      {stars.length > 0 && (
        <section aria-labelledby="stars" className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-frame pb-3">
          <h2 id="stars" className="text-xl">Hay nhất ngày</h2>
          {stars.map((s) => (
            <Link key={s.id} href={`/match/${s.matchId}`} className="flex items-center gap-2 hover:text-bulb">
              <Avatar src={`https://media.api-sports.io/football/players/${s.id}.png`} name={s.name} size={36} />
              <span className="leading-tight">
                <span className="block font-semibold">{s.name}</span>
                <span className="flex items-center gap-1 text-sm italic text-chalk-400">
                  {s.team}
                  {Array.from({ length: s.goals }, (_, i) => <Ball key={'g' + i} className="text-chalk-100" />)}
                  {Array.from({ length: s.assists }, (_, i) => <Assist key={'a' + i} className="text-chalk-100" />)}
                </span>
              </span>
              <RatingBadge r={s.rating} big />
            </Link>
          ))}
        </section>
      )}

      <p className="text-sm italic text-chalk-400">tỉ số in nghiêng màu đỏ ở cuối dòng là dự đoán trước trận: có chữ AI là nhận định của mô hình AI, còn lại là mô hình thống kê.</p>
      {data.length ? (
        <MatchList key={`${c}-${date}`} initial={data} grouped={c !== 'VN'} />
      ) : (
        <p className="border border-dashed border-frame p-8 text-center italic text-chalk-400">
          Không có trận nào{c ? ' của giải này' : ''} trong ngày {date.slice(8)}/{date.slice(5, 7)}. Chọn ngày khác trên dải ngày phía trên.
        </p>
      )}
    </div>
  )
}

// 3 cầu thủ điểm cao nhất trong các trận của ngày (từ đội hình + điểm đã đồng bộ)
async function bestPlayers(matches: Match[]) {
  if (!matches.length) return []
  const { data } = await supabase.from('match_details').select('match_id, players')
    .in('match_id', matches.map((m) => m.id)).not('players', 'is', null)
    .returns<{ match_id: number; players: { home: PlayerRating[]; away: PlayerRating[] } }[]>()
  return (data ?? [])
    .flatMap((d) => {
      const m = matches.find((x) => x.id === d.match_id)!
      return (['home', 'away'] as const).flatMap((side) => d.players[side].map((p) => ({
        ...p, matchId: d.match_id, team: side === 'home' ? m.home_team : m.away_team,
      })))
    })
    .filter((p) => p.rating)
    .sort((a, b) => b.rating! - a.rating!)
    .slice(0, 3)
}
