import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrange, espnPos, toLineup, type EspnRoster } from './espn.ts'

test('vị trí ESPN quy về G/D/M/F', () => {
  assert.deepEqual(['G', 'CD-R', 'LB', 'RWB', 'D', 'DM', 'CM', 'RM', 'AM', 'M', 'F', 'ST', 'LW', ''].map(espnPos),
    ['G', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'M', 'F', 'F', 'F', 'M'])
})

test('đội hình ESPN: đủ 11 người mới tính là đã công bố', () => {
  const p = (i: number, starter: boolean) => ({ starter, jersey: String(i), athlete: { id: String(100 + i), displayName: `Cầu thủ ${i}` }, position: { abbreviation: i === 1 ? 'G' : 'M' } })
  const full: EspnRoster = { homeAway: 'home', formation: '4-3-3', roster: [...Array.from({ length: 11 }, (_, i) => p(i + 1, true)), p(12, false)] }
  const l = toLineup(full)!
  assert.equal(l.formation, '4-3-3')
  assert.equal(l.start.length, 11)
  assert.deepEqual(l.start[0], { id: 101, name: 'Cầu thủ 1', number: 1, pos: 'G', grid: '1:1' })
  assert.deepEqual(l.subs.map((s) => s.number), [12])
  assert.equal(toLineup({ homeAway: 'away', roster: full.roster!.slice(0, 5) }), null)
})

test('tự xếp đội hình lên sân theo sơ đồ + vị trí (Roma 3-4-2-1, dữ liệu thật)', () => {
  const ps = [['Gollini', 'G', 1], ['Balerdi', 'CD', 5], ['Hermoso', 'CD-L', 6], ['Ghilardi', 'CD-R', 4], ['Wesley', 'LM', 3], ['Molina', 'RM', 2],
    ['Pisilli', 'CM-L', 8], ['Roon', 'CM-R', 7], ['Malen', 'F', 9], ['Pellegrini', 'CF-L', 11], ['Mora', 'CF-R', 10]] as const
  const start = ps.map(([n, a, place]) => ({ starter: true, formationPlace: place, athlete: { id: n, displayName: n }, position: { abbreviation: a } }))
  const grid = Object.fromEntries(arrange('3-4-2-1', start).map((g, i) => [ps[i][0], g]))
  assert.deepEqual(grid, {
    Gollini: '1:1', Hermoso: '2:1', Balerdi: '2:2', Ghilardi: '2:3',
    Wesley: '3:1', Pisilli: '3:2', Roon: '3:3', Molina: '3:4', Pellegrini: '4:1', Mora: '4:2', Malen: '5:1',
  })
  assert.ok(arrange('4-4-3', start).every((g) => g === null)) // sơ đồ không khớp 11 người → không đoán
})
