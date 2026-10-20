'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Details, Lineup, PlayerRating, Side } from '@/lib/apif'

const TABS = [
  ['events', 'Diễn biến'],
  ['lineups', 'Đội hình'],
  ['stats', 'Thống kê'],
  ['ratings', 'Điểm cầu thủ'],
] as const

// Đội hình, diễn biến, thống kê, điểm cầu thủ — tự cập nhật qua Realtime mỗi lần /api/sync?source=details chạy
export function MatchDetails({ matchId, initial, names }: { matchId: number; initial: Details | null; names: Record<Side, string> }) {
  const [d, setD] = useState(initial)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(initial?.events.length ? 'events' : 'lineups')

  useEffect(() => {
    const channel = supabase
      .channel(`details-${matchId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'match_details', filter: `match_id=eq.${matchId}` }, ({ new: row }) =>
        setD(row as Details))
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [matchId])

  if (!d)
    return (
      <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-400">
        Chưa có đội hình và thống kê. Đội hình thường công bố khoảng 60 phút trước giờ bóng lăn; thống kê và điểm cầu thủ cập nhật trong trận.
      </p>
    )

  return (
    <section className="rounded-2xl border border-white/10 bg-navy-900/60">
      <div className="flex overflow-x-auto border-b border-white/10" role="tablist">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`shrink-0 flex-1 px-4 py-3 text-sm font-semibold ${tab === key ? 'border-b-2 border-brand-400 text-brand-400' : 'text-zinc-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="p-4">
        {tab === 'events' && <Events d={d} />}
        {tab === 'lineups' && <Lineups d={d} names={names} />}
        {tab === 'stats' && <Stats d={d} />}
        {tab === 'ratings' && <Ratings d={d} names={names} />}
      </div>
    </section>
  )
}

const empty = (text: string) => <p className="py-6 text-center text-sm text-zinc-500">{text}</p>

// Thang màu điểm kiểu Sofascore
export function RatingBadge({ r, big }: { r: number | null; big?: boolean }) {
  if (r === null) return null
  const c = r >= 8 ? 'bg-sky-500' : r >= 7 ? 'bg-brand-500 text-navy-950' : r >= 6 ? 'bg-amber-400 text-navy-950' : 'bg-red-500'
  return <span className={`${c} rounded font-bold tabular-nums ${big ? 'px-2 py-0.5 text-sm' : 'px-1 text-[10px]'}`}>{r.toFixed(1)}</span>
}

function Events({ d }: { d: Details }) {
  if (!d.events.length) return empty('Chưa có diễn biến.')
  const icon = (type: string, detail: string) =>
    type === 'Goal' ? (detail === 'Missed Penalty' ? '❌' : '⚽') : type === 'Card' ? (detail.includes('Red') ? '🟥' : '🟨') : type === 'subst' ? '🔁' : '📺'
  const note = (type: string, detail: string) =>
    ({ 'Own Goal': 'phản lưới', Penalty: 'phạt đền', 'Missed Penalty': 'hỏng phạt đền' })[detail] ?? (type === 'Var' ? `VAR: ${detail}` : '')
  return (
    <ol className="space-y-2">
      {d.elapsed !== null && <li className="text-center text-xs text-zinc-500">⏱ Phút {d.elapsed}&apos;</li>}
      {[...d.events].reverse().map((e, i) => (
        <li key={i} className={`flex items-center gap-3 text-sm ${e.side === 'away' ? 'flex-row-reverse text-right' : ''}`}>
          <span className="w-10 shrink-0 text-center font-bold tabular-nums text-zinc-400">{e.minute}{e.extra ? `+${e.extra}` : ''}&apos;</span>
          <span aria-hidden>{icon(e.type, e.detail)}</span>
          <span className="min-w-0">
            {e.type === 'subst' ? (
              // API-Football: player = người ra, assist = người vào
              <><span className="font-semibold text-brand-300">{e.assist}</span> vào <span className="text-zinc-400">· {e.player} ra</span></>
            ) : (
              <span className="font-semibold">{e.player}</span>
            )}
            {e.assist && e.type !== 'subst' && <span className="text-zinc-400"> · kiến tạo {e.assist}</span>}
            {note(e.type, e.detail) && <span className="text-zinc-500"> ({note(e.type, e.detail)})</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

const short = (name: string) => name.split(' ').at(-1)

function Pitch({ lineup, side, ratings }: { lineup: Lineup; side: Side; ratings: Map<number, number | null> }) {
  // grid "hàng:cột" — hàng 1 là thủ môn, cột 1 là cánh TRÁI của đội (đã đối chiếu dữ liệu thật: hậu vệ trái ở "2:1").
  // Đội nhà đá xuống: cánh trái nằm bên phải màn hình. Đội khách đá lên: thủ môn ở dưới, cánh trái bên trái.
  const dir = side === 'home' ? -1 : 1
  const rows = Object.values(Object.groupBy(lineup.start, (p) => Number(p.grid?.split(':')[0] ?? 0)))
    .map((r) => r!.sort((a, b) => dir * (Number(a.grid?.split(':')[1]) - Number(b.grid?.split(':')[1]))))
  if (side === 'away') rows.reverse()
  return (
    <div className={`flex flex-col gap-3 py-3 ${side === 'home' ? '' : 'border-t border-white/30'}`}>
      {rows.map((row, i) => (
        <div key={i} className="flex justify-around">
          {row.map((p) => (
            <div key={p.id} className="flex w-16 flex-col items-center gap-0.5 text-center">
              <span className={`relative grid size-7 place-items-center rounded-full text-xs font-bold ${side === 'home' ? 'bg-brand-400 text-navy-950' : 'bg-sky-400 text-navy-950'}`}>
                {p.number}
                <span className="absolute -right-3 -top-2"><RatingBadge r={ratings.get(p.id) ?? null} /></span>
              </span>
              <span className="w-full truncate text-[11px] text-white">{short(p.name)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function Lineups({ d, names }: { d: Details; names: Record<Side, string> }) {
  if (!d.lineups) return empty('Chưa công bố đội hình.')
  const ratings = new Map([...(d.players?.home ?? []), ...(d.players?.away ?? [])].map((p) => [p.id, p.rating]))
  const sides = ['home', 'away'] as const
  const hasGrid = d.lineups.home.start.every((p) => p.grid)
  return (
    <div className="space-y-4">
      <div className="flex justify-between text-sm">
        {sides.map((s) => (
          <span key={s} className={s === 'away' ? 'text-right' : ''}>
            <b>{names[s]}</b> <span className="text-zinc-400">{d.lineups![s].formation}</span>
          </span>
        ))}
      </div>
      {hasGrid && (
        <div className="rounded-xl border border-white/20 bg-gradient-to-b from-green-800 via-green-700 to-green-800 px-1">
          {sides.map((s) => <Pitch key={s} lineup={d.lineups![s]} side={s} ratings={ratings} />)}
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 text-sm">
        {sides.map((s) => (
          <div key={s}>
            {!hasGrid && (
              <>
                <p className="mb-1 text-xs font-semibold uppercase text-zinc-400">Đá chính</p>
                <ul className="mb-3 space-y-0.5">{d.lineups![s].start.map((p) => <li key={p.id}><span className="inline-block w-6 text-zinc-500">{p.number}</span>{p.name}</li>)}</ul>
              </>
            )}
            <p className="mb-1 text-xs font-semibold uppercase text-zinc-400">Dự bị</p>
            <ul className="space-y-0.5 text-zinc-300">
              {d.lineups![s].subs.map((p) => (
                <li key={p.id} className="flex items-center gap-1">
                  <span className="inline-block w-6 text-zinc-500">{p.number}</span>
                  <span className="truncate">{p.name}</span>
                  <RatingBadge r={ratings.get(p.id) ?? null} />
                </li>
              ))}
            </ul>
            {d.lineups![s].coach && <p className="mt-2 text-xs text-zinc-500">HLV: {d.lineups![s].coach}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

const STAT_VI: Record<string, string> = {
  'Ball Possession': 'Kiểm soát bóng', 'Total Shots': 'Tổng cú sút', 'Shots on Goal': 'Sút trúng đích',
  'Shots off Goal': 'Sút ra ngoài', 'Blocked Shots': 'Sút bị chặn', 'Shots insidebox': 'Sút trong vòng cấm',
  'Shots outsidebox': 'Sút ngoài vòng cấm', Fouls: 'Phạm lỗi', 'Corner Kicks': 'Phạt góc', Offsides: 'Việt vị',
  'Yellow Cards': 'Thẻ vàng', 'Red Cards': 'Thẻ đỏ', 'Goalkeeper Saves': 'Cứu thua', 'Total passes': 'Đường chuyền',
  'Passes accurate': 'Chuyền chính xác', 'Passes %': 'Tỉ lệ chuyền đúng', expected_goals: 'Bàn thắng kỳ vọng (xG)',
  goals_prevented: 'Bàn thua ngăn chặn',
}

function Stats({ d }: { d: Details }) {
  if (!d.statistics.length) return empty('Chưa có thống kê.')
  return (
    <ul className="space-y-3">
      {d.statistics.map((s) => {
        const h = parseFloat(s.home) || 0
        const a = parseFloat(s.away) || 0
        const share = h + a ? (h / (h + a)) * 100 : 50
        return (
          <li key={s.type}>
            <div className="flex justify-between text-sm tabular-nums">
              <b className={h > a ? 'text-brand-400' : ''}>{s.home}</b>
              <span className="text-zinc-400">{STAT_VI[s.type] ?? s.type}</span>
              <b className={a > h ? 'text-sky-400' : ''}>{s.away}</b>
            </div>
            <div className="mt-1 flex h-1.5 gap-1">
              <span className="flex flex-1 justify-end overflow-hidden rounded-full bg-white/10"><span className="bg-brand-400" style={{ width: `${share}%` }} /></span>
              <span className="flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-sky-400" style={{ width: `${100 - share}%` }} /></span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Ratings({ d, names }: { d: Details; names: Record<Side, string> }) {
  if (!d.players) return empty('Chưa có điểm cầu thủ.')
  const all = (['home', 'away'] as const).flatMap((s) => d.players![s].filter((p) => p.minutes).map((p) => ({ ...p, side: s })))
  const best = all.reduce<(PlayerRating & { side: Side }) | null>((b, p) => ((p.rating ?? 0) > (b?.rating ?? 0) ? p : b), null)
  return (
    <div className="space-y-4">
      {best?.rating && (
        <p className="rounded-xl bg-brand-400/10 px-4 py-3 text-sm">
          ⭐ Cầu thủ hay nhất: <b>{best.name}</b> ({names[best.side]}) <RatingBadge r={best.rating} big />
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {(['home', 'away'] as const).map((s) => (
          <div key={s}>
            <p className="mb-2 text-sm font-semibold">{names[s]}</p>
            <ul className="divide-y divide-white/5 text-sm">
              {d.players![s].filter((p) => p.minutes).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate">
                    <span className="inline-block w-6 text-zinc-500">{p.number}</span>
                    {p.name}
                    <span className="ml-1 text-xs">{'⚽'.repeat(p.goals)}{p.assists ? ` 🅰️${p.assists > 1 ? p.assists : ''}` : ''}{p.yellow ? ' 🟨' : ''}{p.red ? ' 🟥' : ''}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">{p.minutes}&apos; <RatingBadge r={p.rating} big /></span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}
