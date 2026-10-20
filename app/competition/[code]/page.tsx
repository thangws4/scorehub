import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { RatingBadge } from '@/components/details'
import { MatchList } from '@/components/live'
import { Avatar, Crest } from '@/components/ui'
import type { PlayerRating } from '@/lib/apif'
import { MATCH_COLS, competitionLabel, supabase, type Match, type Team } from '@/lib/supabase'

export default function CompetitionPage({ params, searchParams }: PageProps<'/competition/[code]'>) {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tải giải đấu…</p>}>
      <Competition params={params} searchParams={searchParams} />
    </Suspense>
  )
}

type Standing = { group_name: string; position: number; team_id: number; played: number; goals_for: number; goals_against: number; points: number; team: Pick<Team, 'short_name' | 'name' | 'crest'> }
type Star = PlayerRating & { team: string; matchId: number }

// Đội hình tiêu biểu 4-3-3: người điểm cao nhất ở mỗi vị trí trong các trận của vòng
const SHAPE: [pos: string, n: number, label: string][] = [['F', 3, 'Tiền đạo'], ['M', 3, 'Tiền vệ'], ['D', 4, 'Hậu vệ'], ['G', 1, 'Thủ môn']]

async function Competition({ params, searchParams }: Pick<PageProps<'/competition/[code]'>, 'params' | 'searchParams'>) {
  const { code } = await params
  if (!/^[A-Z0-9]{2,10}$/.test(code)) notFound()
  const sp = await searchParams
  await connection() // vòng hiện tại tính theo thời điểm hiện tại

  const [{ data: matches }, { data: table }] = await Promise.all([
    supabase.from('matches').select(MATCH_COLS).eq('competition_code', code).order('utc_date').returns<Match[]>(),
    supabase.from('standings').select('group_name, position, team_id, played, goals_for, goals_against, points, team:teams(short_name, name, crest)')
      .eq('competition_code', code).order('group_name').order('position').returns<Standing[]>(),
  ])
  if (!matches?.length) notFound()
  const name = competitionLabel(code) ?? matches[0].competition

  // Vòng: theo số vòng của nguồn dữ liệu; vòng mặc định = vòng của trận sắp đá gần nhất (hoặc trận cuối)
  const rounds = [...new Set(matches.map((m) => m.matchday).filter((r): r is number => r !== null))].sort((a, b) => a - b)
  const now = new Date().getTime() // sau connection(): chỉ chạy lúc có request
  const current = (matches.find((m) => Date.parse(m.utc_date) > now - 3 * 36e5) ?? matches.at(-1)!).matchday
  const round = rounds.includes(Number(sp.round)) ? Number(sp.round) : current
  const shown = round === null ? matches.filter((m) => Math.abs(Date.parse(m.utc_date) - now) < 14 * 864e5) : matches.filter((m) => m.matchday === round)

  // Vua phá lưới: cầu thủ của các đội trong bảng xếp hạng giải này
  const teamIds = [...new Set((table ?? []).map((t) => t.team_id))]
  const [{ data: scorers }, { data: details }] = await Promise.all([
    teamIds.length
      ? supabase.from('players').select('id, name, goals, assists, team:teams(short_name, crest), profile:player_profiles(photo)')
          .in('team_id', teamIds).gt('goals', 0).order('goals', { ascending: false }).order('assists', { ascending: false }).limit(10)
          .returns<{ id: number; name: string; goals: number; assists: number; team: Pick<Team, 'short_name' | 'crest'> | null; profile: { photo: string | null } | null }[]>()
      : Promise.resolve({ data: [] }),
    supabase.from('match_details').select('match_id, players').in('match_id', shown.map((m) => m.id)).not('players', 'is', null)
      .returns<{ match_id: number; players: { home: PlayerRating[]; away: PlayerRating[] } }[]>(),
  ])
  const pool: Star[] = (details ?? []).flatMap((d) => {
    const m = shown.find((x) => x.id === d.match_id)!
    return (['home', 'away'] as const).flatMap((s) => d.players[s].map((p) => ({ ...p, team: s === 'home' ? m.home_team : m.away_team, matchId: m.id })))
  }).filter((p) => p.rating && p.minutes && p.minutes >= 45)
  const eleven = SHAPE.map(([pos, n, label]) => ({ label, players: pool.filter((p) => p.pos === pos).sort((a, b) => b.rating! - a.rating!).slice(0, n) }))
  const hasEleven = eleven.every((l) => l.players.length > 0)

  const groups = Object.entries(Object.groupBy(table ?? [], (t) => t.group_name)) as [string, Standing[]][]
  const roundHref = (r: number) => `/competition/${code}?round=${r}`

  return (
    <div className="space-y-5">
      <header className="border-b-4 border-double border-frame pb-3">
        <p className="font-display text-xl text-bulb">Giải đấu</p>
        <h1 className="text-5xl sm:text-6xl">{name}</h1>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-8">
          <section>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-3xl">{round === null ? 'Lịch & kết quả gần đây' : `Vòng ${round}`}</h2>
              {rounds.length > 1 && round !== null && (
                <nav aria-label="Chọn vòng" className="flex items-center gap-1">
                  {rounds.includes(round - 1) && <Link href={roundHref(round - 1)} className="px-2 text-xl hover:text-bulb" aria-label="Vòng trước">‹</Link>}
                  <ol className="flex max-w-[60vw] overflow-x-auto sm:max-w-md">
                    {rounds.map((r) => (
                      <li key={r}>
                        <Link href={roundHref(r)} aria-current={r === round ? 'page' : undefined}
                          className={`block min-w-8 px-1.5 text-center font-display ${r === round ? 'bg-chalk-100 text-panel' : r === current ? 'text-bulb' : 'hover:bg-panel-hi'}`}>{r}</Link>
                      </li>
                    ))}
                  </ol>
                  {rounds.includes(round + 1) && <Link href={roundHref(round + 1)} className="px-2 text-xl hover:text-bulb" aria-label="Vòng sau">›</Link>}
                </nav>
              )}
            </div>
            {shown.length ? <MatchList key={round ?? 'recent'} initial={shown} grouped={false} /> : <p className="italic text-chalk-400">Chưa có trận nào.</p>}
          </section>

          <section>
            <h2 className="mb-2 text-3xl">Đội hình tiêu biểu{round !== null && ` vòng ${round}`}</h2>
            {hasEleven ? (
              <div className="halftone space-y-3 border-2 border-frame px-2 py-4">
                {eleven.map((line) => (
                  <ol key={line.label} aria-label={line.label} className="flex justify-around">
                    {line.players.map((p) => (
                      <li key={p.id}>
                        <Link href={`/match/${p.matchId}`} className="flex w-20 flex-col items-center gap-0.5 text-center hover:text-bulb sm:w-24">
                          <Avatar src={`https://media.api-sports.io/football/players/${p.id}.png`} name={p.name} size={44} />
                          <span className="w-full truncate text-sm font-semibold">{p.name.split(' ').at(-1)}</span>
                          <span className="w-full truncate text-xs italic text-chalk-400">{p.team}</span>
                          <RatingBadge r={p.rating} />
                        </Link>
                      </li>
                    ))}
                  </ol>
                ))}
              </div>
            ) : (
              <p className="italic text-chalk-400">Chưa đủ điểm cầu thủ của vòng này (cần đồng bộ chi tiết trận từ API-Football).</p>
            )}
          </section>
        </div>

        <aside className="space-y-8">
          {groups.length > 0 && (
            <section>
              <div className="mb-1 flex items-baseline justify-between">
                <h2 className="text-3xl">Bảng xếp hạng</h2>
                <Link href={`/standings?c=${code}`} className="font-semibold text-bulb hover:underline">Đầy đủ</Link>
              </div>
              {groups.map(([group, rows]) => (
                <table key={group} className="mb-3 w-full text-sm tabular-nums">
                  {group && <caption className="text-left font-display text-lg">{group.replace('Group', 'Bảng')}</caption>}
                  <thead className="border-y-2 border-frame text-chalk-400">
                    <tr><th className="w-6 py-1 text-left">#</th><th className="text-left">Đội</th><th title="Số trận">Tr</th><th title="Hiệu số">HS</th><th title="Điểm">Đ</th></tr>
                  </thead>
                  <tbody className="divide-y divide-frame/25">
                    {rows.slice(0, group ? 4 : 20).map((r) => (
                      <tr key={r.team_id}>
                        <td className="py-1 text-chalk-400">{r.position}</td>
                        <td><Link href={`/team/${r.team_id}`} className="flex items-center gap-1.5 hover:text-bulb"><Crest src={r.team.crest} name={r.team.name} size={16} /><span className="truncate">{r.team.short_name ?? r.team.name}</span></Link></td>
                        <td className="text-center">{r.played}</td>
                        <td className="text-center">{r.goals_for - r.goals_against}</td>
                        <td className="text-center font-display text-lg text-bulb">{r.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </section>
          )}

          {!!scorers?.length && (
            <section>
              <h2 className="mb-1 text-3xl">Vua phá lưới</h2>
              <ol className="divide-y divide-frame/25 border-y-2 border-frame">
                {scorers.map((s, i) => (
                  <li key={s.id}>
                    <Link href={`/player/${s.id}`} className="flex items-center gap-2 py-1.5 hover:text-bulb">
                      <span className="w-5 text-sm text-chalk-400">{i + 1}</span>
                      <Avatar src={s.profile?.photo} name={s.name} size={28} />
                      <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                      <span className="text-sm italic text-chalk-400">{s.team?.short_name}</span>
                      <span className="w-7 text-right font-display text-xl text-bulb">{s.goals}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
