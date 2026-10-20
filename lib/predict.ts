// Ma trận tỉ số từ hai phân phối Poisson độc lập với số bàn kỳ vọng λ của mỗi đội
export function predict(xgHome: number, xgAway: number, maxGoals = 7) {
  const pmf = (l: number) => {
    const p = [Math.exp(-l)]
    for (let k = 1; k <= maxGoals; k++) p.push((p[k - 1] * l) / k)
    return p
  }
  const h = pmf(xgHome)
  const a = pmf(xgAway)
  let home = 0
  let draw = 0
  let away = 0
  const scores: { home: number; away: number; p: number }[] = []
  h.forEach((ph, i) =>
    a.forEach((pa, j) => {
      const p = ph * pa
      scores.push({ home: i, away: j, p })
      if (i > j) home += p
      else if (i === j) draw += p
      else away += p
    }),
  )
  const total = home + draw + away // chuẩn hoá phần đuôi bị cắt ở maxGoals
  scores.sort((x, y) => y.p - x.p)
  return {
    home: home / total,
    draw: draw / total,
    away: away / total,
    top: scores.slice(0, 5).map((s) => ({ ...s, p: s.p / total })),
  }
}

// ---- Chuẩn hoá đầu ra của model ----
export type AiRaw = {
  home_goals: number; away_goals: number; p_home: number; p_draw: number; p_away: number
  p_btts: number; p_over25: number; confidence: 'low' | 'medium' | 'high'; key_factors: string[]; preview: string
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)))

// Kẹp vào khoảng hợp lệ; 3 xác suất thắng/hoà/thua cộng đúng 100 (phần dư dồn vào khả năng lớn nhất)
export function normalize(raw: AiRaw) {
  const three = [clamp(raw.p_home, 0, 100), clamp(raw.p_draw, 0, 100), clamp(raw.p_away, 0, 100)]
  const sum = three.reduce((a, b) => a + b, 0) || 1
  const scaled = three.map((p) => Math.round((p / sum) * 100))
  scaled[scaled.indexOf(Math.max(...scaled))] += 100 - scaled.reduce((a, b) => a + b, 0)
  return {
    home_goals: clamp(raw.home_goals, 0, 9), away_goals: clamp(raw.away_goals, 0, 9),
    p_home: scaled[0], p_draw: scaled[1], p_away: scaled[2],
    p_btts: clamp(raw.p_btts, 0, 100), p_over25: clamp(raw.p_over25, 0, 100),
    confidence: (['low', 'medium', 'high'] as const).includes(raw.confidence) ? raw.confidence : 'low',
    factors: (raw.key_factors ?? []).map(String).filter(Boolean).slice(0, 5),
    preview: String(raw.preview ?? '').trim(),
  }
}
