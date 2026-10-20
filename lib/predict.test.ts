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
