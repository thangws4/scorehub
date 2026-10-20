'use client'

import { useEffect, useState } from 'react'
import { ensureUser, supabase } from '@/lib/supabase'

type Choice = 'H' | 'D' | 'A'
const toCounts = (rows: unknown) => {
  const c = { H: 0, D: 0, A: 0 }
  for (const r of (rows ?? []) as { choice: Choice; n: number }[]) c[r.choice] = Number(r.n)
  return c
}

// Bình chọn của người xem; mỗi người 1 phiếu, đổi được tới giờ bóng lăn (RLS kiểm tra phía DB)
export function Vote({ matchId, open, home, away }: { matchId: number; open: boolean; home: string; away: string }) {
  const [counts, setCounts] = useState<Record<Choice, number>>({ H: 0, D: 0, A: 0 })
  const [mine, setMine] = useState<Choice | null>(null)
  const [error, setError] = useState('')

  const load = () => supabase.rpc('vote_counts', { mid: matchId }).then(({ data }) => setCounts(toCounts(data)))

  useEffect(() => {
    supabase.rpc('vote_counts', { mid: matchId }).then(({ data }) => setCounts(toCounts(data)))
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return
      const { data: v } = await supabase.from('match_votes').select('choice').eq('match_id', matchId).maybeSingle()
      if (v) setMine(v.choice as Choice)
    })
  }, [matchId])

  async function vote(choice: Choice) {
    setError('')
    try {
      await ensureUser()
      const { error } = await supabase.from('match_votes').upsert({ match_id: matchId, choice })
      if (error) throw error
      setMine(choice)
      await load()
    } catch {
      setError('Không gửi được phiếu. Trận có thể đã bắt đầu.')
    }
  }

  const total = counts.H + counts.D + counts.A
  const options: [Choice, string][] = [['H', home], ['D', 'Hoà'], ['A', away]]
  const showResult = !!mine || !open
  if (!open && total === 0) return null // trận đã đá mà không ai bầu: không chiếm chỗ

  return (
    <section className="border border-frame p-4">
      <h2 className="text-2xl">Ai sẽ thắng?</h2>
      <p className="text-sm italic text-chalk-400">
        {open ? (mine ? 'Bạn đã bầu. Có thể đổi phiếu trước giờ bóng lăn.' : 'Bầu để xem bạn đọc nghĩ gì.') : 'Đã khoá bình chọn.'}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {options.map(([c, label]) => {
          const pct = total ? Math.round((counts[c] / total) * 100) : 0
          return (
            <button
              key={c}
              onClick={() => vote(c)}
              disabled={!open}
              aria-pressed={mine === c}
              className={`relative overflow-hidden border px-2 py-2 text-center ${mine === c ? 'border-2 border-bulb' : 'border-frame'} ${open ? 'hover:bg-panel-hi' : 'cursor-default'}`}
            >
              {showResult && <span className="absolute inset-y-0 left-0 bg-panel-hi" style={{ width: `${pct}%` }} aria-hidden />}
              <span className="relative block truncate font-semibold">{label}</span>
              {showResult && <span className="relative font-display text-2xl">{pct}%</span>}
            </button>
          )
        })}
      </div>
      {showResult && <p className="mt-2 text-right text-sm text-chalk-400">{total.toLocaleString('vi-VN')} phiếu</p>}
      {error && <p className="mt-2 text-sm text-signal" role="alert">{error}</p>}
    </section>
  )
}
