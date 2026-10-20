import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { MatchList } from '@/components/live'
import { Crest, age, positionGroup, positionVi } from '@/components/ui'
import { FavoriteButton } from '@/components/user'
import { COMPETITIONS, supabase, type Player, type Team } from '@/lib/supabase'

export default function TeamPage({ params }: PageProps<'/team/[id]'>) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Đang tải đội bóng…</p>}>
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
    supabase.from('players').select('*').eq('team_id', id).returns<Player[]>(),
    supabase.from('matches').select('*').or(either).lt('utc_date', now).order('utc_date', { ascending: false }).limit(5),
    supabase.from('matches').select('*').or(either).gte('utc_date', now).order('utc_date').limit(5),
    supabase.from('standings').select('competition_code, group_name, position, points').eq('team_id', id),
  ])
  const label = (code: string) => COMPETITIONS.find(([c]) => c === code)?.[1] ?? code
  const matches = [...(past ?? []).reverse(), ...(next ?? [])]
  const squad = Object.groupBy(players ?? [], (p) => positionGroup(p.position))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-white/10 bg-navy-900/60 p-5">
        <Crest src={team.crest} name={team.name} size={80} />
        <div className="flex-1 space-y-1">
          <h1 className="text-2xl font-black">{team.name}</h1>
          <p className="text-sm text-zinc-400">
            {[team.venue && `🏟 ${team.venue}`, team.founded && `Thành lập ${team.founded}`, team.coach && `HLV ${team.coach}`]
              .filter(Boolean).join(' · ')}
          </p>
          {team.website && <a href={team.website} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-400 hover:underline">{team.website}</a>}
          {!!ranks?.length && (
            <p className="flex flex-wrap gap-2 pt-1">
              {ranks.map((r) => (
                <Link key={r.competition_code + r.group_name} href={`/standings?c=${r.competition_code}`} className="rounded-full bg-brand-400/15 px-3 py-0.5 text-xs font-semibold text-brand-300 hover:bg-brand-400/25">
                  Hạng {r.position} · {label(r.competition_code)}{r.group_name && ` ${r.group_name.replace('Group', 'bảng')}`} · {r.points} điểm
                </Link>
              ))}
            </p>
          )}
        </div>
        <FavoriteButton teamId={team.id} />
      </div>

      {matches.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Lịch thi đấu & kết quả</h2>
          <MatchList initial={matches} grouped={false} />
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">Đội hình</h2>
        {players?.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {([0, 1, 2, 3] as const).filter((g) => squad[g]).map((g) => (
              <div key={g} className="rounded-xl border border-white/10 bg-navy-900/60">
                <h3 className="border-b border-white/10 px-4 py-2 text-sm font-semibold text-zinc-300">{positionVi(squad[g]![0].position)}</h3>
                <ul className="divide-y divide-white/5">
                  {squad[g]!.sort((x, y) => y.goals - x.goals || x.name.localeCompare(y.name)).map((p) => (
                    <li key={p.id}>
                      <Link href={`/player/${p.id}`} className="flex justify-between gap-2 px-4 py-2 text-sm hover:bg-white/5">
                        <span className="truncate">{p.name}</span>
                        <span className="shrink-0 text-zinc-500">
                          {age(p.date_of_birth) && `${age(p.date_of_birth)}t`}{p.goals > 0 && ` · ⚽ ${p.goals}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-500">Chưa có dữ liệu đội hình.</p>
        )}
      </section>
    </div>
  )
}
