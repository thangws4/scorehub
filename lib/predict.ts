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
