import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { MatchDetails } from '@/components/details'
import { MatchList, Scoreboard } from '@/components/live'
import type { Details } from '@/lib/apif'
import { PredictionBar, pct } from '@/components/ui'
import { predict } from '@/lib/predict'
import { supabase, type Match } from '@/lib/supabase'

export default function MatchPage({ params }: PageProps<'/match/[id]'>) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Đang tải trận đấu…</p>}>
      <Detail params={params} />
    </Suspense>
  )
}

async function Detail({ params }: Pick<PageProps<'/match/[id]'>, 'params'>) {
  const { id } = await params
  if (!/^-?\d+$/.test(id)) notFound()
  const { data: m } = await supabase.from('matches').select('*').eq('id', id).maybeSingle<Match>()
  if (!m) notFound()

  const [a, b] = [m.home_team_id, m.away_team_id]
  const [{ data: h2h }, { data: details }] = await Promise.all([
    supabase
      .from('matches')
      .select('*')
      .or(`and(home_team_id.eq.${a},away_team_id.eq.${b}),and(home_team_id.eq.${b},away_team_id.eq.${a})`)
      .eq('status', 'FINISHED')
      .neq('id', m.id)
      .order('utc_date', { ascending: false })
      .limit(5),
    supabase.from('match_details').select('*').eq('match_id', m.id).maybeSingle<Details>(),
  ])

  const p = m.xg_home !== null && m.xg_away !== null ? predict(m.xg_home, m.xg_away) : null
  const outcome = (h: number, w: number) => Math.sign(h - w)

  return (
    <div className="space-y-6">
      <Scoreboard initial={m} />

      <MatchDetails matchId={m.id} initial={details} names={{ home: m.home_team, away: m.away_team }} />

      <section className="rounded-2xl border border-white/10 bg-navy-900/60 p-5">
        <h2 className="text-lg font-bold">Dự đoán tỉ số</h2>
        {p && m.xg_home !== null && m.xg_away !== null ? (
          <div className="mt-4 space-y-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-zinc-400">Tỉ số khả dĩ nhất</p>
                <p className="text-4xl font-black text-amber-300 tabular-nums">{p.top[0].home} - {p.top[0].away}</p>
              </div>
              <p className="text-right text-sm text-zinc-400">
                Bàn thắng kỳ vọng<br />
                <span className="text-base font-semibold text-zinc-200 tabular-nums">{m.xg_home.toFixed(2)} – {m.xg_away.toFixed(2)}</span>
              </p>
            </div>
            <PredictionBar xgHome={m.xg_home} xgAway={m.xg_away} labels />
            <div>
              <p className="mb-2 text-sm text-zinc-400">Các tỉ số có khả năng</p>
              <ul className="grid grid-cols-5 gap-2 text-center">
                {p.top.map((s) => (
                  <li key={`${s.home}-${s.away}`} className="rounded-lg bg-white/5 py-2">
                    <div className="font-bold tabular-nums">{s.home}-{s.away}</div>
                    <div className="text-xs text-zinc-400">{pct(s.p)}</div>
                  </li>
                ))}
              </ul>
            </div>
            {m.status === 'FINISHED' && m.home_score !== null && m.away_score !== null && (
              <p className="rounded-lg bg-white/5 px-3 py-2 text-sm">
                {p.top[0].home === m.home_score && p.top[0].away === m.away_score
                  ? '🎯 Dự đoán đúng tỉ số!'
                  : outcome(p.top[0].home, p.top[0].away) === outcome(m.home_score, m.away_score)
                    ? '✅ Dự đoán đúng kết quả thắng/hoà/thua.'
                    : '❌ Kết quả khác dự đoán.'}
              </p>
            )}
            <p className="text-xs text-zinc-500">
              Mô hình Poisson dựa trên hiệu suất ghi bàn/thủng lưới sân nhà–sân khách của hai đội trong giải, chốt lúc trận bắt đầu.
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-zinc-400">Chưa có dự đoán cho trận này (chỉ tính cho trận được đồng bộ trước giờ bóng lăn).</p>
        )}
      </section>

      {!!h2h?.length && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Đối đầu gần đây</h2>
          <MatchList initial={h2h} grouped={false} />
        </section>
      )}
    </div>
  )
}
