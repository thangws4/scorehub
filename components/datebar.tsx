'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Calendar } from './icons'

// Ngày dạng YYYY-MM-DD (giờ Việt Nam), cộng/trừ ngày theo UTC để không lệch múi giờ
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const dow = (d: string) => new Date(d + 'T00:00:00Z').getUTCDay()
const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`
// Link trang chủ giữ bộ lọc giải đang chọn
const link = (d: string, c: string) => `/?${new URLSearchParams({ ...(c && { c }), date: d })}`

// Dải 7 ngày quanh ngày đang chọn + lịch tháng tự vẽ (thay popup mặc định của trình duyệt)
export function DateBar({ date, today, c }: { date: string; today: string; c: string }) {
  const days = [-3, -2, -1, 0, 1, 2, 3].map((n) => [n, shift(date, n)] as const)
  return (
    <div className="flex items-stretch">
      <Link href={link(shift(date, -1), c)} className="grid place-items-center px-1.5 text-xl hover:text-bulb" aria-label="Ngày trước">‹</Link>
      <ol className="flex">
        {days.map(([n, d]) => (
          // điện thoại: 5 ngày để không phải kéo ngang
          <li key={d} className={Math.abs(n) === 3 ? 'hidden sm:block' : ''}>
            <Link
              href={link(d, c)}
              aria-current={d === date ? 'date' : undefined}
              className={`flex w-12 flex-col items-center border-l border-frame/30 py-0.5 leading-tight first:border-l-0 sm:w-14 ${d === date ? 'bg-chalk-100 text-panel' : 'hover:bg-panel-hi'}`}
            >
              <span className={`text-xs ${d === date ? '' : 'text-chalk-400'}`}>{d === today ? 'Hôm nay' : WEEKDAY[dow(d)]}</span>
              <span className="font-display text-lg">{dm(d)}</span>
            </Link>
          </li>
        ))}
      </ol>
      <Link href={link(shift(date, 1), c)} className="grid place-items-center px-1.5 text-xl hover:text-bulb" aria-label="Ngày sau">›</Link>
      <MonthPicker date={date} today={today} c={c} />
    </div>
  )
}

function MonthPicker({ date, today, c }: { date: string; today: string; c: string }) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(date.slice(0, 7)) // YYYY-MM đang xem
  const box = useRef<HTMLDivElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const first = `${month}-01`
  const lead = (dow(first) + 6) % 7 // tuần bắt đầu từ thứ Hai
  const inMonth = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: inMonth }, (_, i) => shift(first, i))]
  const moveMonth = (n: number) => {
    const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 1 + n, 1))
    setMonth(d.toISOString().slice(0, 7))
  }
  const pick = (d: string) => {
    setOpen(false)
    router.push(link(d, c))
  }

  return (
    <div ref={box} className="relative border-l border-frame">
      <button
        onClick={() => { setMonth(date.slice(0, 7)); setOpen(!open) }}
        aria-expanded={open}
        aria-label="Chọn ngày trên lịch"
        className="grid h-full place-items-center px-3 text-xl hover:text-bulb"
      >
        <Calendar />
      </button>
      {open && (
        <div role="dialog" aria-label="Lịch" className="absolute right-0 top-full z-50 mt-1 w-72 border-2 border-frame bg-panel p-3 shadow-[4px_4px_0_var(--color-frame)]">
          <div className="mb-2 flex items-center justify-between">
            <button onClick={() => moveMonth(-1)} className="px-2 text-xl hover:text-bulb" aria-label="Tháng trước">‹</button>
            <span className="font-display text-xl">Tháng {+month.slice(5, 7)}, {month.slice(0, 4)}</span>
            <button onClick={() => moveMonth(1)} className="px-2 text-xl hover:text-bulb" aria-label="Tháng sau">›</button>
          </div>
          <div className="grid grid-cols-7 border-b border-frame pb-1 text-center text-xs italic text-chalk-400">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-0.5 text-center">
            {cells.map((d, i) =>
              d ? (
                <button
                  key={d}
                  onClick={() => pick(d)}
                  aria-label={d}
                  aria-current={d === date ? 'date' : undefined}
                  className={`py-1 tabular-nums ${d === date ? 'bg-chalk-100 font-bold text-panel' : d === today ? 'font-bold text-bulb ring-1 ring-bulb' : 'hover:bg-panel-hi'}`}
                >
                  {+d.slice(8)}
                </button>
              ) : <span key={'e' + i} />,
            )}
          </div>
          <div className="mt-2 flex justify-end border-t border-frame pt-2">
            <button onClick={() => pick(today)} className="font-semibold text-bulb hover:underline">Về hôm nay</button>
          </div>
        </div>
      )}
    </div>
  )
}
