import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { Ball, Stadium } from '@/components/icons'
import { MatchList } from '@/components/live'
import { Avatar, Crest, POSITIONS, age, positionGroup } from '@/components/ui'
import { FavoriteButton } from '@/components/user'
import { MATCH_COLS, COMPETITIONS, supabase, type Player, type Team } from '@/lib/supabase'

export default function TeamPage({ params }: PageProps<'/team/[id]'>) {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tải đội bóng…</p>}>
      <TeamDetail params={params} />
    </Suspense>
  )
}

async function TeamDetail({ params }: Pick<PageProps<'/team/[id]'>, 'params'>) {
  const { id } = await params
  if (!/^-?\d+$/.test(id)) notFound()
  const { data: team } = await supabase.from('teams').select('*').eq('id', id).maybeSingle<Team>()
  if (!team) notFound()
  await connection() // chia trận đã/chưa đá theo giờ hiện tại

  const either = `home_team_id.eq.${id},away_team_id.eq.${id}`
  const now = new Date().toISOString()
  const [{ data: players }, { data: past }, { data: next }, { data: ranks }] = await Promise.all([
    supabase.from('players').select('*, profile:player_profiles(photo)').eq('team_id', id).returns<(Player & { profile: { photo: string | null } | null })[]>(),
    supabase.from('matches').select(MATCH_COLS).or(either).lt('utc_date', now).order('utc_date', { ascending: false }).limit(5),
    supabase.from('matches').select(MATCH_COLS).or(either).gte('utc_date', now).order('utc_date').limit(5),
    supabase.from('standings').select('competition_code, group_name, position, points').eq('team_id', id),
  ])
  const label = (code: string) => COMPETITIONS.find(([c]) => c === code)?.[1] ?? code
  const matches = [...(past ?? []).reverse(), ...(next ?? [])]
  const squad = Object.groupBy(players ?? [], (p) => positionGroup(p.position))

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center gap-5 border-b-4 border-double border-frame pb-4">
        <Crest src={team.crest} name={team.name} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="text-4xl sm:text-5xl">{team.name}</h1>
          <dl className="mt-1 flex flex-wrap gap-x-5 text-chalk-400">
            {team.venue && (
              <div className="flex items-center gap-1">
                <dt><Stadium /><span className="sr-only">Sân nhà</span></dt>
                <dd>{team.venue}</dd>
              </div>
            )}
            {team.founded && <div><dt className="inline">Thành lập </dt><dd className="inline">{team.founded}</dd></div>}
            {team.coach && <div><dt className="inline">HLV </dt><dd className="inline">{team.coach}</dd></div>}
            {team.website && (
              <div>
                <dt className="sr-only">Website</dt>
                <dd><a href={team.website} target="_blank" rel="noopener noreferrer" className="text-bulb hover:underline">{team.website.replace(/^https?:\/\/(www\.)?/, '')}</a></dd>
              </div>
            )}
          </dl>
          {!!ranks?.length && (
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              {ranks.map((r) => (
                <Link key={r.competition_code + r.group_name} href={`/standings?c=${r.competition_code}`} className="font-semibold hover:text-bulb">
                  Hạng <span className="font-display text-xl text-bulb">{r.position}</span> {label(r.competition_code)}
                  {r.group_name && ` ${r.group_name.replace('Group', 'bảng')}`}, {r.points} điểm
                </Link>
              ))}
            </p>
          )}
        </div>
        <FavoriteButton teamId={team.id} />
      </header>

      {/* Màn hình rộng: lịch đấu bên trái, đội hình bên phải */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 text-2xl">Lịch thi đấu & kết quả</h2>
          {matches.length ? <MatchList initial={matches} grouped={false} /> : <p className="italic text-chalk-400">Chưa có trận nào.</p>}
        </section>

        <section>
          <h2 className="mb-2 text-2xl">Đội hình</h2>
          {players?.length ? (
            // Xếp kiểu cột báo: nhóm ngắn (thủ môn) không để lại khoảng trống
            <div className="gap-6 sm:columns-2">
              {([0, 1, 2, 3] as const).filter((g) => squad[g]).map((g) => (
                <div key={g} className="mb-4 break-inside-avoid">
                  <h3 className="border-b-2 border-frame text-xl">{POSITIONS[g]}</h3>
                  <ul className="divide-y divide-frame/25">
                    {squad[g]!.sort((x, y) => y.goals - x.goals || x.name.localeCompare(y.name)).map((p) => (
                      <li key={p.id}>
                        <Link href={`/player/${p.id}`} className="flex justify-between gap-2 py-1 hover:bg-panel-hi">
                          <span className="flex min-w-0 items-center gap-2"><Avatar src={p.profile?.photo} name={p.name} size={24} /><span className="truncate">{p.name}</span></span>
                          <span className="flex shrink-0 items-center gap-2 text-sm text-chalk-500">
                            {p.goals > 0 && <span className="inline-flex items-center gap-0.5 font-semibold text-chalk-100"><Ball />{p.goals}</span>}
                            {age(p.date_of_birth) && `${age(p.date_of_birth)} tuổi`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="italic text-chalk-400">Chưa có dữ liệu đội hình.</p>
          )}
        </section>
      </div>
    </div>
  )
}
