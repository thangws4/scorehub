import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findFixture, sameTeam, toDetails, type ApifFixture } from './apif.ts'

test('ghép tên đội giữa football-data và API-Football', () => {
  assert.equal(sameTeam(['Atleti', 'Club Atlético de Madrid'], 'Atletico Madrid'), 1)
  assert.equal(sameTeam(['Barça', 'FC Barcelona'], 'Barcelona'), 1)
  assert.equal(sameTeam(['Man City', 'Manchester City FC'], 'Manchester City'), 1)
  assert.equal(sameTeam(['PSG', 'Paris Saint-Germain FC'], 'Paris Saint Germain'), 1)
  assert.equal(sameTeam(['Bayern', 'FC Bayern München'], 'Bayern Munich'), 1)
  assert.equal(sameTeam(['Man City', 'Manchester City FC'], 'Manchester United'), 1) // chung "manchester" → cần cả giờ + đội còn lại
  assert.equal(sameTeam(['Real Madrid', 'Real Madrid CF'], 'Real Betis'), 1)
  assert.equal(sameTeam(['Arsenal', 'Arsenal FC'], 'Chelsea'), 0)
})

const fx = (id: number, date: string, home: string, away: string) =>
  ({ fixture: { id, date, status: { short: 'NS', elapsed: null } }, teams: { home: { id: 1, name: home }, away: { id: 2, name: away } } }) as ApifFixture

test('findFixture: phải trùng giờ và trùng cả hai đội', () => {
  const list = [
    fx(1, '2026-10-20T19:00:00+00:00', 'Manchester United', 'Chelsea'),
    fx(2, '2026-10-20T19:00:00+00:00', 'Manchester City', 'Arsenal'),
    fx(3, '2026-10-21T19:00:00+00:00', 'Manchester City', 'Arsenal'),
  ]
  const m = { utc_date: '2026-10-20T19:00:00Z', home: ['Man City', 'Manchester City FC'], away: ['Arsenal', 'Arsenal FC'] }
  assert.equal(findFixture(m, list)?.fixture.id, 2)
  assert.equal(findFixture({ ...m, utc_date: '2026-10-22T19:00:00Z' }, list), undefined)
})

test('toDetails: chia đội nhà/khách, ghép thống kê, đổi rating sang số', () => {
  const f = {
    ...fx(9, '2026-10-20T19:00:00Z', 'A', 'B'),
    events: [{ time: { elapsed: 23, extra: null }, team: { id: 2, name: 'B' }, player: { id: 5, name: 'X' }, assist: { id: null, name: null }, type: 'Goal', detail: 'Normal Goal' }],
    statistics: [
      { team: { id: 1, name: 'A' }, statistics: [{ type: 'Ball Possession', value: '58%' }, { type: 'Total Shots', value: 12 }] },
      { team: { id: 2, name: 'B' }, statistics: [{ type: 'Ball Possession', value: '42%' }, { type: 'Total Shots', value: null }] },
    ],
    players: [1, 2].map((id) => ({
      team: { id, name: '' },
      players: [{ player: { id: id * 10, name: 'P' + id }, statistics: [{ games: { minutes: 90, number: 7, position: 'F', rating: '7.4', substitute: false }, goals: { total: null, assists: 1 }, cards: { yellow: 0, red: 0 } }] }],
    })),
  } as ApifFixture
  const d = toDetails(f)
  assert.equal(d.events[0].side, 'away')
  assert.deepEqual(d.statistics, [{ type: 'Ball Possession', home: '58%', away: '42%' }, { type: 'Total Shots', home: '12', away: '0' }])
  assert.equal(d.players?.home[0].rating, 7.4)
  f.players![1].players[0].statistics[0].games.rating = '0'
  assert.equal(toDetails(f).players?.away[0].rating, null) // dự bị không vào sân
  assert.equal(d.players?.away[0].goals, 0)
  assert.equal(d.lineups, null)
})

test('hồ sơ cầu thủ: từ khoá tìm kiếm, ghép theo ngày sinh, sự nghiệp', async () => {
  const { searchTerm, pickProfile, toCareer } = await import('./apif.ts')
  assert.equal(searchTerm('Erling Haaland'), 'haaland')
  assert.equal(searchTerm('Martin Ødegaard'), 'odegaard')
  assert.equal(searchTerm('Vinícius Júnior'), 'junior')
  const p = (id: number, name: string, date: string) =>
    ({ player: { id, name, firstname: null, lastname: null, birth: { date, place: null, country: null }, height: null, weight: null, photo: '' } })
  const list = [p(1100, 'E. Haaland', '2000-07-21'), p(315448, 'S. Haaland', '1998-01-15')]
  assert.equal(pickProfile(list, { name: 'Erling Haaland', dob: '2000-07-21' })?.player.id, 1100)
  assert.equal(pickProfile(list, { name: 'Erling Haaland', dob: '1999-01-01' }), undefined)
  assert.equal(pickProfile(list, { name: 'Erling Haaland', dob: null }), undefined)
  const career = toCareer([
    { team: { name: 'Borussia Dortmund', logo: '' }, seasons: [2021, 2020, 2019] },
    { team: { name: 'Norway U17', logo: '' }, seasons: [] },
    { team: { name: 'Manchester City', logo: '' }, seasons: [2026, 2025, 2022] },
  ])
  assert.deepEqual(career.map((c) => c.team), ['Manchester City', 'Borussia Dortmund'])
  assert.deepEqual(career[1].seasons, [2019, 2020, 2021])
})

test('cộng dồn sự nghiệp: điểm trung bình có trọng số theo số trận', async () => {
  const { totals } = await import('./apif.ts')
  const row = (apps: number, goals: number, rating: number | null) =>
    ({ season: 2024, league: '', logo: '', team: '', apps, lineups: apps, minutes: apps * 90, goals, assists: 0, yellow: 0, red: 0, rating })
  const t = totals([row(30, 20, 7.5), row(10, 2, 6.5), row(3, 1, null)])
  assert.equal(t.apps, 43)
  assert.equal(t.goals, 23)
  assert.equal(t.rating, 7.25) // (30×7.5 + 10×6.5) / 40, bỏ 3 trận không có điểm
  assert.equal(totals([]).rating, null)
})
