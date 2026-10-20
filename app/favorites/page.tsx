'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MatchList } from '@/components/live'
import { Crest } from '@/components/ui'
import { FavoriteButton } from '@/components/user'
import { MATCH_COLS, supabase, type Match, type Team } from '@/lib/supabase'

export default function FavoritesPage() {
  const [teams, setTeams] = useState<Team[] | null>(null)
  const [matches, setMatches] = useState<Match[]>([])

  useEffect(() => {
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return setTeams([])
      const { data } = await supabase.from('favorites').select('team:teams(*)').order('created_at').returns<{ team: Team }[]>()
      const list = (data ?? []).map((f) => f.team)
      setTeams(list)
      if (!list.length) return
      const ids = list.map((t) => t.id).join(',')
      const { data: ms } = await supabase
        .from('matches')
        .select(MATCH_COLS)
        .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`)
        .gte('utc_date', new Date(Date.now() - 3 * 864e5).toISOString())
        .order('utc_date')
        .limit(30)
      setMatches(ms ?? [])
    })()
  }, [])

  if (!teams) return <p className="text-chalk-500">Đang tải…</p>

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black">Đội yêu thích</h1>
      {teams.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {teams.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-frame bg-panel/60 p-3">
              <Link href={`/team/${t.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                <Crest src={t.crest} name={t.name} size={32} />
                <span className="truncate font-semibold">{t.short_name ?? t.name}</span>
              </Link>
              <FavoriteButton teamId={t.id} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-frame p-8 text-center text-chalk-400">
          Chưa theo dõi đội nào. Mở trang một đội (bấm vào tên đội trong trận đấu) và bấm <b>Theo dõi</b> để nhận thông báo.
        </p>
      )}
      {matches.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Trận gần đây & sắp tới</h2>
          <MatchList key={matches.map((m) => m.id).join()} initial={matches} grouped={false} />
        </section>
      )}
    </div>
  )
}
