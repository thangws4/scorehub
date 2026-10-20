import type { Match } from '@/lib/supabase'

export type AiPrediction = {
  model: string; home_goals: number; away_goals: number; p_home: number; p_draw: number; p_away: number
  p_btts: number; p_over25: number; confidence: 'low' | 'medium' | 'high'; factors: string[]; preview: string; created_at: string
  with_lineups: boolean // viết sau khi công bố đội hình xuất phát
  previous: { home_goals: number; away_goals: number; p_home: number; p_draw: number; p_away: number } | null // bản trước khi có đội hình
}
const CONF = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' }
const sign = (a: number, b: number) => Math.sign(a - b)

// Nhận định trước trận do Claude viết từ số liệu ScoreHub
export function AiPreview({ ai, m }: { ai: AiPrediction; m: Match }) {
  const done = m.status === 'FINISHED' && m.home_score !== null && m.away_score !== null
  const exact = done && ai.home_goals === m.home_score && ai.away_goals === m.away_score
  const outcome = done && sign(ai.home_goals, ai.away_goals) === sign(m.home_score!, m.away_score!)
  const bars: [string, number, string][] = [[m.home_team, ai.p_home, 'bg-turf-500'], ['Hoà', ai.p_draw, 'bg-chalk-400'], [m.away_team, ai.p_away, 'bg-away-500']]

  return (
    <section className="border-2 border-frame p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-2xl">Nhận định AI</h2>
        <span className="text-xs italic text-chalk-400">Độ tin cậy: {CONF[ai.confidence]}</span>
      </div>
      <p className="mt-1 flex items-baseline gap-3">
        <span className="text-sm italic text-chalk-400">Tỉ số dự đoán</span>
        <span className="font-display text-4xl text-bulb">{ai.home_goals}–{ai.away_goals}</span>
      </p>
      {ai.with_lineups && (
        <p className="text-sm italic text-chalk-400">
          Theo đội hình xuất phát chính thức.
          {ai.previous && <> Trước khi có đội hình: <span className="whitespace-nowrap">{ai.previous.home_goals}–{ai.previous.away_goals} ({ai.previous.p_home}% / {ai.previous.p_draw}% / {ai.previous.p_away}%)</span>.</>}
        </p>
      )}

      <div className="mt-2 flex h-2 overflow-hidden" role="img" aria-label={`${m.home_team} thắng ${ai.p_home}%, hoà ${ai.p_draw}%, ${m.away_team} thắng ${ai.p_away}%`}>
        {bars.map(([k, v, c]) => <span key={k} className={c} style={{ width: `${v}%` }} />)}
      </div>
      <dl className="mt-1.5 grid grid-cols-3 text-center text-sm">
        {bars.map(([k, v]) => (
          <div key={k} className="min-w-0"><dt className="truncate text-xs italic text-chalk-400">{k}</dt><dd className="font-display text-xl">{v}%</dd></div>
        ))}
      </dl>
      <dl className="mt-2 grid grid-cols-2 border-t border-frame pt-2 text-center text-sm">
        <div><dt className="text-xs italic text-chalk-400">Cả hai đội ghi bàn</dt><dd className="font-display text-xl">{ai.p_btts}%</dd></div>
        <div><dt className="text-xs italic text-chalk-400">Trên 2,5 bàn</dt><dd className="font-display text-xl">{ai.p_over25}%</dd></div>
      </dl>

      {ai.factors.length > 0 && (
        <>
          <h3 className="mt-3 border-b border-frame text-lg">Yếu tố then chốt</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-snug">
            {ai.factors.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        </>
      )}
      <p className="mt-3 text-sm leading-relaxed">{ai.preview}</p>

      {done && (
        <p className="mt-3 border-t border-frame pt-2 text-sm font-semibold">
          {exact ? 'AI đoán đúng tỉ số.' : outcome ? 'AI đoán đúng kết quả thắng/hoà/thua.' : 'Kết quả khác nhận định của AI.'}
        </p>
      )}
      <p className="mt-2 text-xs italic text-chalk-500">Do mô hình AI {ai.model} viết từ số liệu của ScoreHub trước giờ bóng lăn. Chỉ để tham khảo, có thể sai.</p>
    </section>
  )
}
