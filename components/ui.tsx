import { LIVE, vnDay, vnTime, type Match } from '@/lib/supabase'
import { predict } from '@/lib/predict'

export function Crest({ src, name, size = 24 }: { src: string | null; name: string; size?: number }) {
  if (!src)
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-panel-hi font-bold text-chalk-300"
        style={{ width: size, height: size, fontSize: size * 0.4 }}
        aria-hidden
      >
        {name.slice(0, 2).toUpperCase()}
      </span>
    )
  // eslint-disable-next-line @next/next/no-img-element -- logo từ nhiều domain ngoài, không cần tối ưu ảnh
  return <img src={src} alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} loading="lazy" referrerPolicy="no-referrer" />
}

// Tỉ số trên ô số lật kiểu bảng điện; null = chưa đá
export function Flap({ value, dim, className = '' }: { value: number | null; dim?: boolean; className?: string }) {
  return (
    <span className={`flap ${dim ? 'dim' : ''} ${className}`} aria-label={value === null ? 'chưa có tỉ số' : String(value)}>
      {[...(value === null ? '-' : String(value))].map((c, i) => <span key={i} aria-hidden>{c}</span>)}
    </span>
  )
}

export function StatusBadge({ m, showDate }: { m: Match; showDate?: boolean }) {
  if (LIVE.includes(m.status))
    return (
      <span className="inline-flex items-center gap-1.5 font-sign text-sm font-bold text-signal">
        <span className="bulb-blink size-2 rounded-full bg-signal shadow-[0_0_6px_var(--color-signal)]" />
        {m.status === 'PAUSED' ? 'Nghỉ' : 'Live'}
      </span>
    )
  const label: Record<string, string> = { FINISHED: 'KT', POSTPONED: 'Hoãn', CANCELLED: 'Huỷ', SUSPENDED: 'Tạm dừng', AWARDED: 'Xử thắng' }
  if (label[m.status] && !showDate) return <span className="font-sign text-sm font-semibold text-chalk-500">{label[m.status]}</span>
  const d = vnDay(m.utc_date)
  return (
    <span className="whitespace-nowrap font-sign text-sm text-chalk-400">
      {showDate && <>{d.slice(8)}/{d.slice(5, 7)} </>}
      {vnTime(m.utc_date)}
      {/* đã có tỉ số thì không cần nhãn KT; chỉ ghi hoãn/huỷ… */}
      {showDate && m.status !== 'FINISHED' && label[m.status] && <> {label[m.status]}</>}
    </span>
  )
}

export const pct = (x: number) => `${Math.round(x * 100)}%`

export function PredictionBar({ xgHome, xgAway, labels }: { xgHome: number; xgAway: number; labels?: boolean }) {
  const p = predict(xgHome, xgAway)
  const parts = [
    { v: p.home, c: 'bg-turf-500', l: 'Thắng' },
    { v: p.draw, c: 'bg-chalk-500', l: 'Hoà' },
    { v: p.away, c: 'bg-away-500', l: 'Thua' },
  ]
  return (
    <div className="w-full">
      <div className="flex h-1.5 overflow-hidden rounded-full" role="img" aria-label={`Chủ nhà thắng ${pct(p.home)}, hoà ${pct(p.draw)}, khách thắng ${pct(p.away)}`}>
        {parts.map((x) => <span key={x.l} className={x.c} style={{ width: pct(x.v) }} />)}
      </div>
      {labels && (
        <div className="mt-2 flex justify-between text-sm tabular-nums">
          <span className="text-turf-400">Chủ nhà {pct(p.home)}</span>
          <span className="text-chalk-400">Hoà {pct(p.draw)}</span>
          <span className="text-away-400">Khách {pct(p.away)}</span>
        </div>
      )}
    </div>
  )
}

// Vị trí football-data (Goalkeeper, Centre-Back, Defence, Attacking Midfield, Offence…) → 4 nhóm
export const POSITIONS = ['Thủ môn', 'Hậu vệ', 'Tiền vệ', 'Tiền đạo']
export function positionGroup(pos: string | null): 0 | 1 | 2 | 3 {
  if (!pos) return 3
  if (/goal/i.test(pos)) return 0
  if (/back|defen/i.test(pos)) return 1
  if (/midfield/i.test(pos)) return 2
  return 3
}
export const positionVi = (pos: string | null) => (pos ? POSITIONS[positionGroup(pos)] : '—')

export const age = (dob: string | null) => (dob ? Math.floor((Date.now() - Date.parse(dob)) / 31557600000) : null)

// Ảnh cầu thủ in kiểu báo; chưa có ảnh thì hiện chữ cái đầu của họ
export function Avatar({ src, name, size = 28 }: { src?: string | null; name: string; size?: number }) {
  if (!src)
    return (
      <span className="grid shrink-0 place-items-center border border-frame/40 bg-panel-hi font-display text-chalk-400" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden>
        {name.split(' ').at(-1)?.[0]}
      </span>
    )
  // eslint-disable-next-line @next/next/no-img-element -- ảnh từ CDN của API-Football
  return <img src={src} alt="" width={size} height={size} className="print shrink-0 border border-frame/40 object-cover" style={{ width: size, height: size }} loading="lazy" referrerPolicy="no-referrer" />
}
