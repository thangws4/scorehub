import { test } from 'node:test'
import assert from 'node:assert/strict'
import { predict } from './predict.ts'

test('xác suất cộng lại bằng 1 và đối xứng khi λ bằng nhau', () => {
  const p = predict(1.3, 1.3)
  assert.ok(Math.abs(p.home + p.draw + p.away - 1) < 1e-9)
  assert.ok(Math.abs(p.home - p.away) < 1e-9)
})

test('tỉ số khả dĩ nhất với λ = 1.5 / 1.2 là 1-1', () => {
  const t = predict(1.5, 1.2).top[0]
  assert.deepEqual([t.home, t.away], [1, 1])
})

test('đội mạnh hơn hẳn được dự đoán thắng', () => {
  const p = predict(2.5, 0.6)
  assert.ok(p.home > 0.7)
  assert.deepEqual([p.top[0].home, p.top[0].away], [2, 0])
})

test('chuẩn hoá nhận định AI: kẹp giá trị, thắng + hoà + thua = 100', async () => {
  const { normalize } = await import('./predict.ts')
  const base = { home_goals: 2, away_goals: 1, p_btts: 55, p_over25: 48, confidence: 'medium' as const, key_factors: ['a', 'b', 'c'], preview: ' x ' }
  const a = normalize({ ...base, p_home: 50, p_draw: 30, p_away: 30 }) // tổng 110
  assert.equal(a.p_home + a.p_draw + a.p_away, 100)
  assert.ok(a.p_home > a.p_draw)
  const b = normalize({ ...base, p_home: 33, p_draw: 33, p_away: 33 }) // tổng 99 → dư dồn vào một ô
  assert.equal(b.p_home + b.p_draw + b.p_away, 100)
  const c = normalize({ ...base, home_goals: -2, away_goals: 15, p_home: 120, p_draw: -5, p_away: 0, p_btts: 140, confidence: 'sure' as never, key_factors: ['1', '2', '3', '4', '5', '6', '7'] })
  assert.deepEqual([c.home_goals, c.away_goals, c.p_btts, c.confidence, c.factors.length], [0, 9, 100, 'low', 5])
  assert.equal(c.p_home, 100)
  assert.equal(a.preview, 'x')
})
