import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { RatingBadge } from '@/components/details'
import { Assist, Ball, Card } from '@/components/icons'
import { MatchList } from '@/components/live'
import { Crest, age, positionVi } from '@/components/ui'
import { ensureProfile } from '@/lib/apif-api'
import { totals, type PlayerRating } from '@/lib/apif'
import { MATCH_COLS, supabase, vnDay, type Match, type Player, type Team } from '@/lib/supabase'

export default function PlayerPage({ params }: PageProps<'/player/[id]'>) {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tải cầu thủ…</p>}>
      <PlayerDetail params={params} />
    </Suspense>
  )
}

type Side = { home: PlayerRating[]; away: PlayerRating[] }
type MatchRow = { match_id: number; players: Side | null; match: Pick<Match, 'id' | 'utc_date' | 'competition' | 'home_team' | 'away_team' | 'home_score' | 'away_score'> }

async function PlayerDetail({ params }: Pick<PageProps<'/player/[id]'>, 'params'>) {
  const { id } = await params
  if (!/^\d+$/.test(id)) notFound()
  const { data: p } = await supabase
    .from('players')
    .select('*, team:teams(id, name, crest)')
    .eq('id', id)
    .maybeSingle<Player & { team: Pick<Team, 'id' | 'name' | 'crest'> | null }>()
  if (!p) notFound()
  await connection() // tuổi và lịch đấu tính theo thời điểm hiện tại

  // Ảnh, thể hình, sự nghiệp, thống kê mùa: API-Football (tải lần đầu khi mở trang, lưu DB 7 ngày)
  const profile = await ensureProfile(p, true)
  const apifId = profile?.apif_id

  const teamId = p.team?.id ?? -1
  const either = `home_team_id.eq.${teamId},away_team_id.eq.${teamId}`
  const now = new Date().toISOString()
  const [{ data: mates }, { data: past }, { data: next }, { data: played }] = await Promise.all([
    supabase.from('players').select('id, name, position, goals').eq('team_id', teamId).neq('id', p.id).order('goals', { ascending: false }).order('name'),
    supabase.from('matches').select(MATCH_COLS).or(either).lt('utc_date', now).order('utc_date', { ascending: false }).limit(3),
    supabase.from('matches').select(MATCH_COLS).or(either).gte('utc_date', now).order('utc_date').limit(3),
    // Các trận đã có số liệu cá nhân (đội hình + điểm từ API-Football)
    apifId
      ? supabase.from('match_details')
          .select('match_id, players, match:matches(id, utc_date, competition, home_team, away_team, home_score, away_score)')
          .or(`players->home.cs.[{"id":${apifId}}],players->away.cs.[{"id":${apifId}}]`)
          .returns<MatchRow[]>()
      : Promise.resolve({ data: [] as MatchRow[] }),
  ])
  const fixtures = [...(past ?? []).reverse(), ...(next ?? [])]
  const games = (played ?? [])
    .map((r) => ({ m: r.match, me: [...(r.players?.home ?? []), ...(r.players?.away ?? [])].find((x) => x.id === apifId) }))
    .filter((g) => g.me?.minutes)
    .sort((a, b) => b.m.utc_date.localeCompare(a.m.utc_date))
    .slice(0, 10)

  const facts: [string, React.ReactNode][] = [
    ['Vị trí', positionVi(p.position)],
    ['Ngày sinh', p.date_of_birth ? `${new Date(p.date_of_birth).toLocaleDateString('vi-VN')} (${age(p.date_of_birth)} tuổi)` : '—'],
    ['Nơi sinh', profile?.birth_place ?? '—'],
    ['Quốc tịch', p.nationality ?? '—'],
    // API trả lúc "195", lúc "173 cm" → chỉ thêm đơn vị khi là số trơn
    ['Chiều cao', profile?.height ? (/^\d+$/.test(profile.height) ? `${profile.height} cm` : profile.height) : '—'],
    ['Cân nặng', profile?.weight ? (/^\d+$/.test(profile.weight) ? `${profile.weight} kg` : profile.weight) : '—'],
    ['Bàn thắng', <span key="g" className="font-display text-3xl text-bulb">{p.goals}</span>],
    ['Kiến tạo', <span key="a" className="font-display text-3xl">{p.assists}</span>],
  ]
  // Thống kê sự nghiệp: mỗi mùa (mới → cũ) chia theo giải; bản lưu cũ chưa có số mùa thì gán mùa của hồ sơ
  const stats = (profile?.season_stats ?? []).map((r) => ({ ...r, season: r.season ?? profile?.season ?? 0 }))
  const bySeason = (Object.entries(Object.groupBy(stats, (r) => r.season)) as [string, typeof stats][])
    .sort((a, b) => Number(b[0]) - Number(a[0]))
  const career = totals(stats)
  const seasonLabel = (y: number) => `${y}–${String(y + 1).slice(2)}`
  const span = bySeason.length ? `${seasonLabel(Number(bySeason.at(-1)![0]))} đến ${seasonLabel(Number(bySeason[0][0]))}` : ''

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end gap-5 border-b-4 border-double border-frame pb-4">
        {profile?.photo && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh từ CDN của API-Football
          <img src={profile.photo} alt={p.name} width={128} height={128} className="print size-28 border border-frame object-cover sm:size-32" referrerPolicy="no-referrer" />
        )}
        <div className="min-w-0 flex-1">
          {p.team && (
            <Link href={`/team/${p.team.id}`} className="inline-flex items-center gap-2 font-display text-xl text-bulb hover:underline">
              <Crest src={p.team.crest} name={p.team.name} size={22} /> {p.team.name}
            </Link>
          )}
          <h1 className="text-5xl sm:text-6xl">{p.name}</h1>
        </div>
        <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-2 border-t border-frame pt-3 sm:grid-cols-4 xl:grid-cols-8">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm italic text-chalk-400">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-8">
          <section>
            <h2 className="text-2xl">Thống kê sự nghiệp</h2>
            {stats.length ? (
              <>
                <p className="mb-2 text-sm italic text-chalk-400">Các mùa {span} (phạm vi của gói dữ liệu thống kê hiện tại).</p>
                {/* Dải tổng kết như hộp số liệu trên báo */}
                <dl className="mb-4 grid grid-cols-3 border-y-2 border-frame py-2 text-center sm:grid-cols-6">
                  {([
                    ['Trận', career.apps], ['Bàn', career.goals], ['Kiến tạo', career.assists],
                    ['Phút', career.minutes.toLocaleString('vi-VN')],
                    ['Bàn / trận', career.apps ? (career.goals / career.apps).toFixed(2) : '—'],
                    ['Điểm TB', career.rating?.toFixed(2) ?? '—'],
                  ] as const).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-sm italic text-chalk-400">{k}</dt>
                      <dd className={`font-display text-3xl ${k === 'Bàn' ? 'text-bulb' : ''}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                <table className="w-full text-sm tabular-nums">
                  <thead className="border-b-2 border-frame text-left text-chalk-400">
                    <tr>
                      <th className="py-1.5 pr-2">Giải</th>
                      <th className="px-1.5 text-right" title="Số trận (đá chính)">Trận</th>
                      <th className="hidden px-1.5 text-right sm:table-cell">Phút</th>
                      <th className="px-1.5 text-right">Bàn</th>
                      <th className="px-1.5 text-right" title="Kiến tạo">KT</th>
                      <th className="hidden px-1.5 text-right sm:table-cell">Thẻ</th>
                      <th className="pl-1.5 text-right">Điểm</th>
                    </tr>
                  </thead>
                  {bySeason.map(([y, rows]) => {
                    const t = totals(rows)
                    return (
                      <tbody key={y} className="border-b-2 border-frame">
                        <tr className="bg-panel-hi">
                          <th colSpan={7} className="py-1 text-left font-display text-lg">Mùa {seasonLabel(Number(y))}</th>
                        </tr>
                        {rows.map((s) => (
                          <tr key={s.league + s.team} className="border-t border-frame/25">
                            <td className="py-1.5 pr-2">
                              <span className="font-semibold">{s.league}</span> <span className="italic text-chalk-400">{s.team}</span>
                            </td>
                            <td className="px-1.5 text-right">{s.apps} <span className="text-chalk-400">({s.lineups})</span></td>
                            <td className="hidden px-1.5 text-right sm:table-cell">{s.minutes.toLocaleString('vi-VN')}</td>
                            <td className="px-1.5 text-right font-display text-lg text-bulb">{s.goals}</td>
                            <td className="px-1.5 text-right font-display text-lg">{s.assists}</td>
                            <td className="hidden px-1.5 text-right sm:table-cell"><span className="inline-flex items-center gap-1">{s.yellow}<Card /> {s.red}<Card red /></span></td>
                            <td className="pl-1.5 text-right"><RatingBadge r={s.rating} big /></td>
                          </tr>
                        ))}
                        {rows.length > 1 && (
                          <tr className="border-t border-frame font-semibold">
                            <td className="py-1.5 pr-2 italic">Cả mùa</td>
                            <td className="px-1.5 text-right">{t.apps}</td>
                            <td className="hidden px-1.5 text-right sm:table-cell">{t.minutes.toLocaleString('vi-VN')}</td>
                            <td className="px-1.5 text-right">{t.goals}</td>
                            <td className="px-1.5 text-right">{t.assists}</td>
                            <td className="hidden px-1.5 text-right sm:table-cell"><span className="inline-flex items-center gap-1">{t.yellow}<Card /> {t.red}<Card red /></span></td>
                            <td className="pl-1.5 text-right"><RatingBadge r={t.rating} big /></td>
                          </tr>
                        )}
                      </tbody>
                    )
                  })}
                </table>
              </>
            ) : (
              <p className="italic text-chalk-400">{apifId ? 'Chưa có thống kê mùa giải.' : 'Chưa tìm thấy hồ sơ cầu thủ này trên nguồn thống kê.'}</p>
            )}
          </section>

          <section>
            <h2 className="mb-2 text-2xl">Các trận gần đây</h2>
            {games.length ? (
              <ul className="divide-y divide-frame/25 border-y border-frame">
                {games.map(({ m, me }) => (
                  <li key={m.id}>
                    <Link href={`/match/${m.id}`} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 py-1.5 hover:bg-panel-hi sm:grid-cols-[3.5rem_1fr_auto_auto]">
                      <span className="text-sm text-chalk-400">{vnDay(m.utc_date).slice(8)}/{vnDay(m.utc_date).slice(5, 7)}</span>
                      <span className="truncate">
                        {m.home_team} <b className="font-display">{m.home_score}–{m.away_score}</b> {m.away_team}
                      </span>
                      <span className="hidden items-center gap-1 text-sm text-chalk-400 sm:inline-flex">
                        {me!.minutes}&apos;
                        {Array.from({ length: me!.goals }, (_, i) => <Ball key={'g' + i} className="text-chalk-100" />)}
                        {Array.from({ length: me!.assists }, (_, i) => <Assist key={'a' + i} className="text-chalk-100" />)}
                        {me!.yellow > 0 && <Card />}{me!.red > 0 && <Card red />}
                      </span>
                      <RatingBadge r={me!.rating} big />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="italic text-chalk-400">Chưa có trận nào có số liệu cá nhân.</p>
            )}
          </section>

          {p.team && fixtures.length > 0 && (
            <section>
              <h2 className="mb-2 text-2xl">Lịch đấu của {p.team.name}</h2>
              <MatchList initial={fixtures} grouped={false} />
            </section>
          )}
        </div>

        <aside className="space-y-8">
          <section>
            <h2 className="mb-2 text-2xl">Sự nghiệp</h2>
            {profile?.career?.length ? (
              <ol className="divide-y divide-frame/25 border-y border-frame">
                {profile.career.map((c) => (
                  <li key={c.team} className="flex items-center gap-3 py-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- logo từ CDN của API-Football */}
                    <img src={c.logo} alt="" width={22} height={22} className="size-5.5 object-contain" loading="lazy" referrerPolicy="no-referrer" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{c.team}</span>
                    <span className="shrink-0 text-sm tabular-nums text-chalk-400">
                      {c.seasons[0] === c.seasons.at(-1) ? c.seasons[0] : `${c.seasons[0]}–${c.seasons.at(-1)}`}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="italic text-chalk-400">Chưa có dữ liệu sự nghiệp.</p>
            )}
          </section>

          {!!mates?.length && (
            <section>
              <h2 className="mb-2 text-2xl">Đồng đội</h2>
              <ul className="divide-y divide-frame/25 border-y border-frame">
                {mates.map((m) => (
                  <li key={m.id}>
                    <Link href={`/player/${m.id}`} className="flex justify-between gap-2 py-1 hover:bg-panel-hi">
                      <span className="truncate">{m.name}</span>
                      <span className="shrink-0 text-sm text-chalk-400">{positionVi(m.position)}{m.goals > 0 && `, ${m.goals} bàn`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
