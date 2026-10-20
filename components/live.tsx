'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { supabase, LIVE, vnDateTime, type Match } from '@/lib/supabase'
import { predict } from '@/lib/predict'
import { Crest, PredictionBar, StatusBadge } from './ui'

// Nhận cập nhật tỉ số qua Supabase Realtime cho đúng các trận đang hiển thị.
// Cha truyền `key` khác nhau khi danh sách đổi (vd. đổi ngày) để state khởi tạo lại.
export function useLiveMatches(initial: Match[]) {
  const [matches, setMatches] = useState(initial)
  const channelName = useId()
  // ponytail: filter `in` của Realtime nhận tối đa 100 giá trị; trang nhiều hơn 100 trận thì chỉ 100 trận đầu được cập nhật trực tiếp
  const ids = initial.slice(0, 100).map((m) => m.id).join(',')
  useEffect(() => {
    if (!ids) return
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=in.(${ids})` }, ({ new: m }) =>
        setMatches((ms) => ms.map((x) => (x.id === m.id ? { ...x, ...(m as Match) } : x))),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [ids, channelName])
  return matches
}

const score = (m: Match) => (m.home_score === null ? '–' : `${m.home_score} - ${m.away_score}`)

export function MatchList({ initial, grouped = true }: { initial: Match[]; grouped?: boolean }) {
  const matches = useLiveMatches(initial)
  const groups = grouped
    ? Object.entries(Object.groupBy(matches, (m) => m.competition)) as [string, Match[]][]
    : [['', matches] as [string, Match[]]]
  return (
    <div className="space-y-4">
      {groups.map(([competition, ms]) => (
        <section key={competition} className="overflow-hidden rounded-xl border border-white/10 bg-zinc-900/60">
          {competition && <h2 className="border-b border-white/10 px-4 py-2 text-sm font-semibold text-zinc-300">{competition}</h2>}
          <ul className="divide-y divide-white/5">
            {ms.map((m) => <MatchRow key={m.id} m={m} showDate={!grouped} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}

// Kiểu livescore: mỗi đội một dòng, tỉ số bên phải, dự đoán ở cột cuối
function MatchRow({ m, showDate }: { m: Match; showDate: boolean }) {
  const top = m.xg_home !== null && m.xg_away !== null ? predict(m.xg_home, m.xg_away).top[0] : null
  const live = LIVE.includes(m.status)
  const done = m.status === 'FINISHED' && m.home_score !== null && m.away_score !== null
  const side = (name: string, crest: string | null, goals: number | null, other: number | null) => (
    <>
      <span className={`flex min-w-0 items-center gap-2 ${done && goals! < other! ? 'text-zinc-400' : ''}`}>
        <Crest src={crest} name={name} size={20} />
        <span className="truncate">{name}</span>
      </span>
      <span className={`text-right font-bold tabular-nums ${live ? 'text-red-300' : done && goals! < other! ? 'text-zinc-400' : ''}`}>
        {goals ?? ''}
      </span>
    </>
  )
  return (
    <li>
      <Link
        href={`/match/${m.id}`}
        className={`grid ${showDate ? 'grid-cols-[5.5rem_1fr_1.5rem_4rem]' : 'grid-cols-[3.5rem_1fr_1.5rem_4rem]'} items-center gap-x-2 gap-y-1 px-4 py-2.5 transition hover:bg-white/5`}
      >
        <span className="row-span-2"><StatusBadge m={m} showDate={showDate} /></span>
        {side(m.home_team, m.home_crest, m.home_score, m.away_score)}
        <span className="row-span-2 border-l border-white/10 text-center text-xs text-zinc-500">
          {top && <>Dự đoán<br /><b className="text-sm text-amber-300">{top.home}-{top.away}</b></>}
        </span>
        {side(m.away_team, m.away_crest, m.away_score, m.home_score)}
      </Link>
    </li>
  )
}

export function Scoreboard({ initial }: { initial: Match }) {
  const [m] = useLiveMatches([initial])
  const team = (id: number, name: string, crest: string | null) => (
    <Link href={`/team/${id}`} className="flex flex-col items-center gap-2 text-center hover:underline">
      <Crest src={crest} name={name} size={64} />
      <span className="font-semibold">{name}</span>
    </Link>
  )
  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-emerald-950/60 to-zinc-900 p-6">
      <p className="text-center text-sm text-zinc-400">{m.competition} · {vnDateTime(m.utc_date)}</p>
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {team(m.home_team_id, m.home_team, m.home_crest)}
        <div className="text-center">
          <div className="text-4xl font-black tabular-nums">{score(m)}</div>
          <div className="mt-1"><StatusBadge m={m} /></div>
        </div>
        {team(m.away_team_id, m.away_team, m.away_crest)}
      </div>
      {m.xg_home !== null && m.xg_away !== null && (
        <div className="mx-auto mt-6 max-w-sm"><PredictionBar xgHome={m.xg_home} xgAway={m.xg_away} /></div>
      )}
    </div>
  )
}
