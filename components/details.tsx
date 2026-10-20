'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Details, Lineup, PlayerRating, Side } from '@/lib/apif'
import * as I from './icons'

const TABS = [
  ['events', 'Diễn biến'],
  ['lineups', 'Đội hình'],
  ['stats', 'Thống kê'],
  ['ratings', 'Chấm điểm'],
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
      <p className="rounded-2xl border border-dashed border-frame p-6 text-center text-sm text-chalk-400">
        Chưa có đội hình và thống kê. Đội hình thường công bố khoảng 60 phút trước giờ bóng lăn; thống kê và điểm cầu thủ cập nhật trong trận.
      </p>
    )

  return (
    <section className="border border-frame">
      {d.events.length > 0 && <Timeline d={d} names={names} />}
      <div className="flex overflow-x-auto border-b border-frame" role="tablist">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`shrink-0 flex-1 px-4 py-3 text-sm font-semibold ${tab === key ? 'border-b-2 border-turf-400 text-turf-400' : 'text-chalk-400 hover:text-bulb'}`}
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

const empty = (text: string) => <p className="py-6 text-center text-sm text-chalk-500">{text}</p>

// Thang màu điểm kiểu Sofascore
export function RatingBadge({ r, big }: { r: number | null; big?: boolean }) {
  if (r === null) return null
  // Thang chấm điểm như báo: ≥8 xuất sắc, ≥7 tốt, ≥6 trung bình, <6 kém
  const c = r >= 8 ? 'bg-away-500 text-panel' : r >= 7 ? 'bg-turf-500 text-panel' : r >= 6 ? 'bg-chalk-400 text-panel' : 'bg-signal text-panel'
  return <span className={`${c} rounded font-bold tabular-nums ${big ? 'px-2 py-0.5 text-sm' : 'px-1 text-[10px]'}`}>{r.toFixed(1)}</span>
}

function Events({ d }: { d: Details }) {
  if (!d.events.length) return empty('Chưa có diễn biến.')
  const icon = (type: string, detail: string) =>
    type === 'Goal' ? (detail === 'Missed Penalty' ? <I.Missed /> : <I.Ball />)
      : type === 'Card' ? <I.Card red={detail.includes('Red')} />
      : type === 'subst' ? <I.Swap className="text-turf-400" />
      : <I.Screen />
  const note = (type: string, detail: string) =>
    ({ 'Own Goal': 'phản lưới', Penalty: 'phạt đền', 'Missed Penalty': 'hỏng phạt đền' })[detail] ?? (type === 'Var' ? `VAR: ${detail}` : '')
  return (
    <ol className="space-y-2">
      {d.elapsed !== null && <li className="flex items-center justify-center gap-1 text-sm italic text-chalk-500"><I.Clock /> Phút {d.elapsed}&apos;</li>}
      {[...d.events].reverse().map((e, i) => (
        <li key={i} className={`flex items-center gap-3 text-sm ${e.side === 'away' ? 'flex-row-reverse text-right' : ''}`}>
          <span className="w-10 shrink-0 text-center font-bold tabular-nums text-chalk-400">{e.minute}{e.extra ? `+${e.extra}` : ''}&apos;</span>
          <span className="shrink-0 text-base" aria-hidden>{icon(e.type, e.detail)}</span>
          <span className="min-w-0">
            {e.type === 'subst' ? (
              // API-Football: player = người ra, assist = người vào
              <><span className="font-semibold text-turf-300">{e.assist}</span> vào <span className="text-chalk-400">· {e.player} ra</span></>
            ) : (
              <span className="font-semibold">{e.player}</span>
            )}
            {e.assist && e.type !== 'subst' && <span className="text-chalk-400"> · kiến tạo {e.assist}</span>}
            {note(e.type, e.detail) && <span className="text-chalk-500"> ({note(e.type, e.detail)})</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

const short = (name: string) => name.split(' ').at(-1)

type Mark = { goals: number; assists: number; yellow: number; red: number; rating: number | null; off?: number; on?: number }
const blank: Mark = { goals: 0, assists: 0, yellow: 0, red: 0, rating: null }

// Bàn, kiến tạo, thẻ, điểm theo id cầu thủ + phút thay người.
// Diễn biến chỉ có tên đầy đủ ("Andrew Robertson"), đội hình có tên rút gọn ("A. Robertson") → so theo họ trong cùng đội.
function marksFor(d: Details, side: Side) {
  const out = new Map<number, Mark>()
  for (const p of d.players?.[side] ?? []) out.set(p.id, { goals: p.goals, assists: p.assists, yellow: p.yellow, red: p.red, rating: p.rating })
  const lineup = d.lineups![side]
  const surname = (n: string) => n.replace(/^[^\s.]{1,2}\.\s+/, '')
  const find = (name: string | null) => (name ? [...lineup.start, ...lineup.subs].find((p) => name.endsWith(surname(p.name))) : undefined)
  for (const e of d.events) {
    if (e.type !== 'subst' || e.side !== side) continue
    const off = find(e.player) // API-Football: player = người ra, assist = người vào
    const on = find(e.assist)
    if (off) out.set(off.id, { ...(out.get(off.id) ?? blank), off: e.minute })
    if (on) out.set(on.id, { ...(out.get(on.id) ?? blank), on: e.minute })
  }
  return out
}

const describe = (name: string, m?: Mark) =>
  [name, m?.goals && `${m.goals} bàn`, m?.assists && `${m.assists} kiến tạo`, m?.red ? 'thẻ đỏ' : m?.yellow && 'thẻ vàng',
    m?.off && `thay ra phút ${m.off}`, m?.on && `vào sân phút ${m.on}`, m?.rating && `điểm ${m.rating.toFixed(1)}`].filter(Boolean).join(', ')

function Cards({ m }: { m?: Mark }) {
  if (!m?.yellow && !m?.red) return null
  return (
    <span className="flex text-sm" aria-hidden>
      {m.yellow > 0 && <I.Card />}
      {m.red > 0 && <I.Card red />}
    </span>
  )
}

function Events_({ m }: { m?: Mark }) {
  if (!m) return null
  return (
    <span className="flex flex-wrap items-center justify-center gap-0.5 text-[11px] leading-none" aria-hidden>
      {Array.from({ length: m.goals }, (_, i) => <I.Ball key={'g' + i} />)}
      {Array.from({ length: m.assists }, (_, i) => <I.Assist key={'a' + i} />)}
      {m.off !== undefined && <span className="font-bold text-signal">▼{m.off}&apos;</span>}
      {m.on !== undefined && <span className="font-bold text-turf-400">▲{m.on}&apos;</span>}
    </span>
  )
}

function Pitch({ lineup, side, marks }: { lineup: Lineup; side: Side; marks: Map<number, Mark> }) {
  // grid "hàng:cột" — hàng 1 là thủ môn, cột 1 là cánh TRÁI của đội (đã đối chiếu dữ liệu thật: hậu vệ trái ở "2:1").
  // Đội nhà đá xuống: cánh trái nằm bên phải màn hình. Đội khách đá lên: thủ môn ở dưới, cánh trái bên trái.
  const dir = side === 'home' ? -1 : 1
  const rows = Object.values(Object.groupBy(lineup.start, (p) => Number(p.grid?.split(':')[0] ?? 0)))
    .map((r) => r!.sort((a, b) => dir * (Number(a.grid?.split(':')[1]) - Number(b.grid?.split(':')[1]))))
  if (side === 'away') rows.reverse()
  return (
    <div className={`flex flex-col gap-3 py-3 ${side === 'home' ? '' : 'border-t-2 border-frame/60'}`}>
      {rows.map((row, i) => (
        <div key={i} className="flex justify-around">
          {row.map((p) => {
            const m = marks.get(p.id)
            return (
              <div key={p.id} className="flex w-16 flex-col items-center gap-0.5 text-center" role="img" aria-label={describe(p.name, m)}>
                <span className={`relative grid size-7 place-items-center rounded-full font-sign text-sm font-bold ${side === 'home' ? 'bg-turf-400 text-panel' : 'bg-away-400 text-panel'} ${m?.red ? 'opacity-50' : ''}`}>
                  {p.number}
                  <span className="absolute -left-2.5 -top-1.5"><Cards m={m} /></span>
                  <span className="absolute -right-3 -top-2"><RatingBadge r={m?.rating ?? null} /></span>
                </span>
                <span className="w-full truncate text-[11px] font-medium text-chalk-100">{short(p.name)}</span>
                <Events_ m={m} />
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Legend() {
  return (
    <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-chalk-400">
      <span className="flex items-center gap-1"><I.Ball /> Bàn thắng</span>
      <span className="flex items-center gap-1"><I.Assist /> Kiến tạo</span>
      <span className="flex items-center gap-1"><I.Card /> Thẻ vàng</span>
      <span className="flex items-center gap-1"><I.Card red /> Thẻ đỏ</span>
      <span><b className="text-signal">▼</b> Thay ra</span>
      <span><b className="text-turf-300">▲</b> Vào sân</span>
    </p>
  )
}

function Lineups({ d, names }: { d: Details; names: Record<Side, string> }) {
  if (!d.lineups) return empty('Chưa công bố đội hình.')
  const sides = ['home', 'away'] as const
  const marks = { home: marksFor(d, 'home'), away: marksFor(d, 'away') }
  const hasGrid = d.lineups.home.start.every((p) => p.grid)
  const row = (p: { id: number; name: string; number: number }, m?: Mark) => (
    <li key={p.id} className="flex items-center gap-1.5" aria-label={describe(p.name, m)}>
      <span className="inline-block w-6 shrink-0 text-chalk-500">{p.number}</span>
      <span className={`truncate ${m?.on !== undefined ? 'text-chalk-100' : ''}`}>{p.name}</span>
      <Cards m={m} />
      <Events_ m={m} />
      <RatingBadge r={m?.rating ?? null} />
    </li>
  )
  return (
    <div className="space-y-4">
      <div className="flex justify-between font-sign text-base">
        {sides.map((s) => (
          <span key={s} className={s === 'away' ? 'text-right' : ''}>
            <b>{names[s]}</b> <span className="text-bulb">{d.lineups![s].formation}</span>
          </span>
        ))}
      </div>
      {hasGrid && (
        <>
          {/* Sân cỏ cắt sọc */}
          <div className="border-2 border-frame halftone px-1">
            {sides.map((s) => <Pitch key={s} lineup={d.lineups![s]} side={s} marks={marks[s]} />)}
          </div>
          <Legend />
        </>
      )}
      <div className="grid grid-cols-2 gap-4 text-sm">
        {sides.map((s) => (
          <div key={s}>
            {!hasGrid && (
              <>
                <h3 className="mb-1 text-base text-chalk-300">Đá chính</h3>
                <ul className="mb-3 space-y-1">{d.lineups![s].start.map((p) => row(p, marks[s].get(p.id)))}</ul>
              </>
            )}
            <h3 className="mb-1 text-base text-chalk-300">Dự bị</h3>
            <ul className="space-y-1 text-chalk-300">{d.lineups![s].subs.map((p) => row(p, marks[s].get(p.id)))}</ul>
            {d.lineups![s].coach && <p className="mt-2 text-xs text-chalk-500">HLV: {d.lineups![s].coach}</p>}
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
              <b className={h > a ? 'text-turf-400' : ''}>{s.home}</b>
              <span className="text-chalk-400">{STAT_VI[s.type] ?? s.type}</span>
              <b className={a > h ? 'text-away-400' : ''}>{s.away}</b>
            </div>
            <div className="mt-1 flex h-1.5 gap-1">
              <span className="flex flex-1 justify-end overflow-hidden rounded-full bg-panel-hi"><span className="bg-turf-400" style={{ width: `${share}%` }} /></span>
              <span className="flex-1 overflow-hidden rounded-full bg-panel-hi"><span className="block h-full bg-away-400" style={{ width: `${100 - share}%` }} /></span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// Chấm điểm + số liệu cá nhân trong trận (bảng cho mỗi đội, cột phụ ẩn trên điện thoại)
type Row = PlayerRating & { side: Side }
const LEADERS: [key: keyof PlayerRating, label: string][] = [
  ['shots', 'Sút nhiều nhất'], ['keyPasses', 'Chuyền quyết định'], ['tackles', 'Tắc bóng'], ['duelsWon', 'Thắng tranh chấp'], ['dribblesOk', 'Rê bóng thành công'], ['saves', 'Cứu thua'],
]
const n = (v: number | undefined) => v ?? '—'
const pair = (ok: number | undefined, all: number | undefined) => (all === undefined ? '—' : `${ok ?? 0}/${all}`)

function Ratings({ d, names }: { d: Details; names: Record<Side, string> }) {
  if (!d.players) return empty('Chưa có điểm cầu thủ.')
  const all: Row[] = (['home', 'away'] as const).flatMap((s) => d.players![s].filter((p) => p.minutes).map((p) => ({ ...p, side: s })))
  const best = all.reduce<Row | null>((b, p) => ((p.rating ?? 0) > (b?.rating ?? 0) ? p : b), null)
  const detailed = all.some((p) => p.shots !== undefined) // trận đồng bộ trước bản này chưa có số liệu chi tiết
  const leaders = detailed
    ? LEADERS.map(([key, label]) => {
        const top = all.reduce<Row | null>((b, p) => (((p[key] as number) ?? 0) > ((b?.[key] as number) ?? 0) ? p : b), null)
        return top && (top[key] as number) > 0 ? { label, p: top, v: top[key] as number } : null
      }).filter((x) => x !== null)
    : []
  const th = 'px-1.5 py-1 text-right font-normal'
  const td = 'px-1.5 text-right'

  return (
    <div className="space-y-5">
      {best?.rating && (
        <p className="border-l-4 border-bulb bg-panel-hi px-4 py-2">
          <I.Star filled className="mr-1 inline align-[-2px] text-bulb" /> Cầu thủ hay nhất trận: <b>{best.name}</b> ({names[best.side]}) <RatingBadge r={best.rating} big />
        </p>
      )}
      {leaders.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {leaders.map((l) => (
            <div key={l.label} className="border-t border-frame pt-1">
              <dt className="text-xs italic text-chalk-400">{l.label}</dt>
              <dd className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold">{l.p.name.split(' ').at(-1)}</span>
                <span className="font-display text-xl">{l.v}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {(['home', 'away'] as const).map((s) => (
        <table key={s} className="w-full text-sm tabular-nums">
          <caption className="mb-1 text-left font-display text-xl">{names[s]}</caption>
          <thead className="border-y-2 border-frame text-xs italic text-chalk-400">
            <tr>
              <th className="py-1 text-left font-normal">Cầu thủ</th>
              <th className={`${th} hidden sm:table-cell`}>Phút</th>
              <th className={`${th} w-11`} title="Sút trúng đích / tổng cú sút">Sút</th>
              <th className={`${th} w-16`} title="Chuyền chính xác / tổng đường chuyền">Chuyền</th>
              <th className={`${th} hidden md:table-cell`} title="Đường chuyền tạo cơ hội">CQĐ</th>
              <th className={`${th} hidden md:table-cell`} title="Tắc bóng / cắt bóng">Tắc/Cắt</th>
              <th className={`${th} hidden lg:table-cell`} title="Tranh chấp thắng / tổng">Tr.chấp</th>
              <th className={`${th} hidden lg:table-cell`} title="Rê bóng thành công / số lần">Rê bóng</th>
              <th className={`${th} hidden md:table-cell`} title="Cứu thua">Cứu</th>
              <th className={`${th} w-12`}>Điểm</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-frame/25">
            {d.players![s].filter((p) => p.minutes).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).map((p) => (
              <tr key={p.id}>
                <td className="max-w-0 py-1.5 sm:max-w-none">
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="w-5 shrink-0 text-chalk-500 sm:w-6">{p.number}</span>
                    {/* điện thoại: chỉ họ để không bị cắt cụt */}
                    <span className="truncate sm:hidden">{p.name.split(' ').at(-1)}</span>
                    <span className="hidden truncate sm:inline">{p.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-0.5" aria-hidden>
                      {Array.from({ length: p.goals }, (_, i) => <I.Ball key={'g' + i} />)}
                      {Array.from({ length: p.assists }, (_, i) => <I.Assist key={'a' + i} />)}
                      {p.yellow > 0 && <I.Card />}{p.red > 0 && <I.Card red />}
                    </span>
                  </span>
                </td>
                <td className={`${td} hidden text-chalk-400 sm:table-cell`}>{p.minutes}&apos;</td>
                <td className={td}>{pair(p.shotsOn, p.shots)}</td>
                <td className={td}>{pair(p.passesOk, p.passes)}</td>
                <td className={`${td} hidden md:table-cell`}>{n(p.keyPasses)}</td>
                <td className={`${td} hidden md:table-cell`}>{p.tackles === undefined ? '—' : `${p.tackles}/${p.interceptions ?? 0}`}</td>
                <td className={`${td} hidden lg:table-cell`}>{pair(p.duelsWon, p.duels)}</td>
                <td className={`${td} hidden lg:table-cell`}>{pair(p.dribblesOk, p.dribbles)}</td>
                <td className={`${td} hidden md:table-cell`}>{p.pos === 'G' ? n(p.saves) : ''}</td>
                <td className="pl-1.5 text-right"><RatingBadge r={p.rating} big /></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {!detailed && <p className="text-sm italic text-chalk-400">Trận này được đồng bộ trước khi có số liệu chi tiết; số liệu sẽ đầy đủ ở các trận đồng bộ từ nay.</p>}
    </div>
  )
}

// Dòng thời gian trận: trục phút 0 → 90+, sự kiện đội nhà phía trên, đội khách phía dưới
function Timeline({ d, names }: { d: Details; names: Record<Side, string> }) {
  const end = Math.max(90, d.elapsed ?? 0, ...d.events.map((e) => e.minute + (e.extra ?? 0)))
  const at = (e: Details['events'][number]) => `${((e.minute + (e.extra ?? 0)) / end) * 100}%`
  const icon = (e: Details['events'][number]) =>
    e.type === 'Goal' ? (e.detail === 'Missed Penalty' ? <I.Missed /> : <I.Ball />)
      : e.type === 'Card' ? <I.Card red={e.detail.includes('Red')} />
      : e.type === 'subst' ? <I.Swap className="text-turf-400" /> : <I.Screen />
  const title = (e: Details['events'][number]) =>
    `${e.minute}${e.extra ? `+${e.extra}` : ''}' ${e.type === 'subst' ? `${e.assist} vào, ${e.player} ra` : e.player ?? ''}`
  const lane = (side: Side) => (
    <div className="relative h-6">
      {d.events.filter((e) => e.side === side).map((e, i) => (
        <span key={i} title={title(e)} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-base" style={{ left: at(e) }}>
          {icon(e)}<span className="sr-only">{names[side]}: {title(e)}</span>
        </span>
      ))}
    </div>
  )
  // phút 90+ (kể cả bù giờ) coi như đã hết giờ chính thức → thanh đầy
  const live = d.elapsed !== null && d.elapsed < 90
  return (
    <div className="border-b border-frame px-4 pb-2 pt-3" aria-label="Dòng thời gian trận">
      <div className="mb-1 flex justify-between text-sm font-semibold"><span>{names.home}</span><span className="text-chalk-400">{names.away}</span></div>
      {lane('home')}
      <div className="relative h-1.5 bg-panel-hi">
        <div className="absolute inset-y-0 left-0 bg-chalk-100" style={{ width: `${((live ? d.elapsed! : end) / end) * 100}%` }} />
        <div className="absolute -top-1 bottom-[-4px] w-px bg-bulb" style={{ left: `${(45 / end) * 100}%` }} title="Hết hiệp 1" />
      </div>
      {lane('away')}
      <div className="relative h-4 text-xs text-chalk-400">
        <span className="absolute left-0">0&apos;</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${(45 / end) * 100}%` }}>HT</span>
        <span className="absolute right-0">{live ? `${d.elapsed}'` : `${end}'`}</span>
      </div>
    </div>
  )
}
