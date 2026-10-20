import { test } from 'node:test'
import assert from 'node:assert/strict'
import { espnPos, toLineup, type EspnRoster } from './espn.ts'

test('vị trí ESPN quy về G/D/M/F', () => {
  assert.deepEqual(['G', 'CD-R', 'LB', 'RWB', 'D', 'CM', 'RM', 'AM', 'M', 'F', 'ST', 'LW', ''].map(espnPos),
    ['G', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'F', 'F', 'F', 'M'])
})

test('đội hình ESPN: đủ 11 người mới tính là đã công bố', () => {
  const p = (i: number, starter: boolean) => ({ starter, jersey: String(i), athlete: { id: String(100 + i), displayName: `Cầu thủ ${i}` }, position: { abbreviation: i === 1 ? 'G' : 'M' } })
  const full: EspnRoster = { homeAway: 'home', formation: '4-3-3', roster: [...Array.from({ length: 11 }, (_, i) => p(i + 1, true)), p(12, false)] }
  const l = toLineup(full)!
  assert.equal(l.formation, '4-3-3')
  assert.equal(l.start.length, 11)
  assert.deepEqual(l.start[0], { id: 101, name: 'Cầu thủ 1', number: 1, pos: 'G', grid: null })
  assert.deepEqual(l.subs.map((s) => s.number), [12])
  assert.equal(toLineup({ homeAway: 'away', roster: full.roster!.slice(0, 5) }), null)
})
