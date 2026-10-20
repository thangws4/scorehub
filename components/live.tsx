'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { competitionLabel, supabase, vnDateTime, type Match } from '@/lib/supabase'
import { predict } from '@/lib/predict'
import { Crest, StatusBadge } from './ui'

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

// Trang Kết quả: mỗi giải một mục, xếp 2 cột như báo in
export function MatchList({ initial, grouped = true }: { initial: Match[]; grouped?: boolean }) {
  const matches = useLiveMatches(initial)
  const groups = grouped
    ? Object.entries(Object.groupBy(matches, (m) => m.competition_code)) as [string, Match[]][]
    : [['', matches] as [string, Match[]]]
  return (
    <div className={grouped ? 'gap-10 md:columns-2 2xl:columns-3 md:[column-rule:1px_solid_var(--color-frame)]' : ''}>
      {groups.map(([code, ms]) => (
        <section key={code} className="mb-4 break-inside-avoid sm:mb-6">
          {code && (
            <h2 className="border-t-[3px] border-bulb pt-0.5 text-xl sm:text-2xl">
              <Link href={`/competition/${code}`} className="hover:text-bulb">{competitionLabel(code) ?? ms[0].competition}</Link>
            </h2>
          )}
          <ul className="divide-y divide-frame/25 border-b border-frame">
            {ms.map((m) => <MatchRow key={m.id} m={m} showDate={!grouped} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}

// Một dòng kết quả: giờ | đội nhà  3–1  đội khách | dự đoán (nghiêng, đỏ)
function MatchRow({ m, showDate }: { m: Match; showDate: boolean }) {
  // Ưu tiên tỉ số AI; chưa có thì dùng mô hình thống kê Poisson
  const ai = m.ai ? { home: m.ai.home_goals, away: m.ai.away_goals } : null
  const top = ai ?? (m.xg_home !== null && m.xg_away !== null ? predict(m.xg_home, m.xg_away).top[0] : null)
  const done = m.status === 'FINISHED' && m.home_score !== null && m.away_score !== null
  const lost = (a: number | null, b: number | null) => done && a! < b!
  return (
    <li>
      <Link
        href={`/match/${m.id}`}
        className={`grid ${showDate ? 'grid-cols-[5.5rem_1fr_auto_1fr_2.5rem]' : 'grid-cols-[2.25rem_1fr_auto_1fr_2.25rem] sm:grid-cols-[3rem_1fr_auto_1fr_2.5rem]'} items-center gap-x-2 py-1.5 hover:bg-panel-hi`}
      >
        <StatusBadge m={m} showDate={showDate} />
        <span className={`flex min-w-0 items-center justify-end gap-1.5 text-right font-semibold ${lost(m.home_score, m.away_score) ? 'text-chalk-400' : ''}`}>
          <span className="truncate">{m.home_team}</span>
          <span className="hidden sm:inline-flex"><Crest src={m.home_crest} name={m.home_team} size={18} /></span>
        </span>
        <span className="min-w-12 text-center font-display text-xl tabular-nums">
          {m.home_score === null ? <span className="text-chalk-400">v</span> : `${m.home_score}–${m.away_score}`}
        </span>
        <span className={`flex min-w-0 items-center gap-1.5 font-semibold ${lost(m.away_score, m.home_score) ? 'text-chalk-400' : ''}`}>
          <span className="hidden sm:inline-flex"><Crest src={m.away_crest} name={m.away_team} size={18} /></span>
          <span className="truncate">{m.away_team}</span>
        </span>
        <span className="text-right text-sm italic text-bulb">
          {top && <><span className="sr-only">{ai ? 'Dự đoán AI ' : 'Dự đoán '}</span>{ai && <span className="mr-0.5 text-[10px] not-italic font-bold" aria-hidden>AI</span>}{top.home}-{top.away}</>}
        </span>
      </Link>
    </li>
  )
}

// Bài chính trang trận: kicker tên giải, headline tỉ số, dòng thời gian, khối in lưới chấm
export function Scoreboard({ initial }: { initial: Match }) {
  const [m] = useLiveMatches([initial])
  const score = m.home_score === null ? 'gặp' : `${m.home_score}–${m.away_score}`
  return (
    <article className="border-b-4 border-double border-frame pb-4">
      <p className="flex flex-wrap items-center gap-x-3 text-chalk-400">
        <span className="font-display text-xl text-bulb">{m.competition}</span>
        <span className="italic">{vnDateTime(m.utc_date)}</span>
        <StatusBadge m={m} />
      </p>
      <h1 className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-4xl uppercase sm:text-6xl">
        <Link href={`/team/${m.home_team_id}`} className="flex items-center gap-3 hover:text-bulb">
          <Crest src={m.home_crest} name={m.home_team} size={48} />{m.home_team}
        </Link>
        <span className="whitespace-nowrap tabular-nums">{score}</span>
        <Link href={`/team/${m.away_team_id}`} className="flex items-center gap-3 hover:text-bulb">
          {m.away_team}<Crest src={m.away_crest} name={m.away_team} size={48} />
        </Link>
      </h1>
    </article>
  )
}
