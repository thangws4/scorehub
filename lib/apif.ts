// API-Football (api-sports.io): ghép trận với football-data và rút gọn dữ liệu chi tiết trận.

type ApifTeam = { id: number; name: string }
type ApifPlayerRef = { id: number | null; name: string | null }
export type ApifFixture = {
  fixture: { id: number; date: string; status: { short: string; elapsed: number | null } }
  teams: { home: ApifTeam; away: ApifTeam }
  events?: { time: { elapsed: number; extra: number | null }; team: ApifTeam; player: ApifPlayerRef; assist: ApifPlayerRef; type: string; detail: string }[]
  lineups?: {
    team: ApifTeam; formation: string | null; coach: { name: string | null }
    startXI: { player: { id: number; name: string; number: number; pos: string; grid: string | null } }[]
    substitutes: { player: { id: number; name: string; number: number; pos: string } }[]
  }[]
  statistics?: { team: ApifTeam; statistics: { type: string; value: number | string | null }[] }[]
  players?: {
    team: ApifTeam
    players: {
      player: { id: number; name: string }
      statistics: {
        games: { minutes: number | null; number: number; position: string; rating: string | null; substitute: boolean }
        goals: { total: number | null; assists: number | null; saves?: number | null }; cards: { yellow: number; red: number }
        offsides?: number | null; shots?: { total: number | null; on: number | null }
        passes?: { total: number | null; key: number | null; accuracy: string | number | null } // accuracy = SỐ đường chuyền đúng
        tackles?: { total: number | null; interceptions: number | null }; duels?: { total: number | null; won: number | null }
        dribbles?: { attempts: number | null; success: number | null }; fouls?: { drawn: number | null; committed: number | null }
      }[]
    }[]
  }[]
}

// Bỏ dấu, hậu tố CLB và từ vô nghĩa → tập từ khoá tên đội
const STOP = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'ssc', 'as', 'cd', 'ud', 'rc', 'sv', 'vfb', 'vfl', 'tsg', 'bv', 'club', 'de', 'del', 'calcio', 'the', 'and'])
export const tokens = (...names: string[]) =>
  names.join(' ').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t.length >= 3 && !STOP.has(t))

// 1 nếu 2 tên có chung từ khoá (tính cả tiền tố ≥ 4 ký tự: "atleti" ~ "atletico"), 0 nếu không
export function sameTeam(ours: string[], theirs: string) {
  const a = tokens(...ours)
  return tokens(theirs).some((t) => a.some((s) => s === t || (Math.min(s.length, t.length) >= 4 && (s.startsWith(t) || t.startsWith(s))))) ? 1 : 0
}

// Trận của API-Football trùng giờ bóng lăn (±15') và trùng cả 2 đội
export function findFixture(m: { utc_date: string; home: string[]; away: string[] }, fixtures: ApifFixture[]) {
  const t = Date.parse(m.utc_date)
  return fixtures.find((f) =>
    Math.abs(Date.parse(f.fixture.date) - t) <= 15 * 60e3 && sameTeam(m.home, f.teams.home.name) && sameTeam(m.away, f.teams.away.name))
}

export type Side = 'home' | 'away'
export type Lineup = {
  formation: string | null; coach: string | null
  start: { id: number; name: string; number: number; pos: string; grid: string | null }[]
  subs: { id: number; name: string; number: number; pos: string }[]
}
export type PlayerRating = {
  id: number; name: string; number: number; pos: string; rating: number | null
  minutes: number | null; goals: number; assists: number; yellow: number; red: number; sub: boolean
  // Số liệu chi tiết trong trận (có từ khi đồng bộ bản mới; trận cũ có thể thiếu)
  shots?: number; shotsOn?: number; passes?: number; passesOk?: number; keyPasses?: number
  tackles?: number; interceptions?: number; duels?: number; duelsWon?: number
  dribbles?: number; dribblesOk?: number; saves?: number; foulsDrawn?: number; foulsCommitted?: number; offsides?: number
}
export type Details = {
  elapsed: number | null
  events: { minute: number; extra: number | null; side: Side; type: string; detail: string; player: string | null; assist: string | null }[]
  lineups: Record<Side, Lineup> | null
  statistics: { type: string; home: string; away: string }[]
  players: Record<Side, PlayerRating[]> | null
}

// Rút gọn 1 fixture thành dữ liệu UI cần (payload Realtime nhỏ)
export function toDetails(f: ApifFixture): Details {
  const side = (team: ApifTeam): Side => (team.id === f.teams.home.id ? 'home' : 'away')
  const bySide = <T, R>(arr: T[] | undefined, team: (x: T) => ApifTeam, map: (x: T) => R) => {
    if (!arr?.length) return null
    const out = {} as Record<Side, R>
    for (const x of arr) out[side(team(x))] = map(x)
    return out.home && out.away ? out : null
  }
  const stats = (f.statistics ?? []).map((s) => ({ side: side(s.team), list: s.statistics }))
  const home = stats.find((s) => s.side === 'home')?.list ?? []
  const away = stats.find((s) => s.side === 'away')?.list ?? []
  return {
    elapsed: f.fixture.status.elapsed,
    events: (f.events ?? []).map((e) => ({
      minute: e.time.elapsed, extra: e.time.extra, side: side(e.team), type: e.type, detail: e.detail,
      player: e.player.name, assist: e.assist.name,
    })),
    lineups: bySide(f.lineups, (l) => l.team, (l) => ({
      formation: l.formation, coach: l.coach.name,
      start: l.startXI.map(({ player: p }) => ({ id: p.id, name: p.name, number: p.number, pos: p.pos, grid: p.grid })),
      subs: l.substitutes.map(({ player: p }) => ({ id: p.id, name: p.name, number: p.number, pos: p.pos })),
    })),
    statistics: home.map((s) => ({
      type: s.type,
      home: String(s.value ?? 0),
      away: String(away.find((a) => a.type === s.type)?.value ?? 0),
    })),
    players: bySide(f.players, (p) => p.team, (p) => p.players.map(({ player, statistics: [s] }) => ({
      id: player.id, name: player.name, number: s.games.number, pos: s.games.position,
      rating: Number(s.games.rating) || null, minutes: s.games.minutes, // dự bị không vào sân: API trả "0"
      goals: s.goals.total ?? 0, assists: s.goals.assists ?? 0, yellow: s.cards.yellow, red: s.cards.red, sub: s.games.substitute,
      shots: s.shots?.total ?? 0, shotsOn: s.shots?.on ?? 0, passes: s.passes?.total ?? 0, passesOk: Number(s.passes?.accuracy) || 0,
      keyPasses: s.passes?.key ?? 0, tackles: s.tackles?.total ?? 0, interceptions: s.tackles?.interceptions ?? 0,
      duels: s.duels?.total ?? 0, duelsWon: s.duels?.won ?? 0, dribbles: s.dribbles?.attempts ?? 0, dribblesOk: s.dribbles?.success ?? 0,
      saves: s.goals.saves ?? 0, foulsDrawn: s.fouls?.drawn ?? 0, foulsCommitted: s.fouls?.committed ?? 0, offsides: s.offsides ?? 0,
    }))),
  }
}

// ---- Hồ sơ cầu thủ ----
export type ApifProfile = {
  player: { id: number; name: string; firstname: string | null; lastname: string | null; birth: { date: string | null; place: string | null; country: string | null }; height: string | null; weight: string | null; photo: string }
}
export type ApifPlayerSeason = {
  statistics: {
    team: { name: string; logo: string }; league: { name: string; logo: string; country: string }
    games: { appearences: number | null; lineups: number | null; minutes: number | null; rating: string | null }
    goals: { total: number | null; assists: number | null }; cards: { yellow: number | null; red: number | null }
  }[]
}
export type SeasonStat = { season: number; league: string; logo: string; team: string; apps: number; lineups: number; minutes: number; goals: number; assists: number; yellow: number; red: number; rating: number | null }
export type CareerStint = { team: string; logo: string; seasons: number[] }

// Từ khoá tìm kiếm: họ, bỏ dấu (API chỉ nhận chữ cái, tối thiểu 3 ký tự)
export const searchTerm = (name: string) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').replace(/[^a-zA-Z ]/g, ' ').trim().split(/\s+/)
    .filter((t) => t.length >= 3).at(-1)?.toLowerCase() ?? null

// Chọn đúng người: trùng ngày sinh là bắt buộc (nhiều cầu thủ trùng họ), rồi ưu tiên trùng thêm tên
export function pickProfile(list: ApifProfile[], who: { name: string; dob: string | null }) {
  if (!who.dob) return undefined
  const same = list.filter((p) => p.player.birth.date === who.dob)
  return same.find((p) => sameTeam([who.name], `${p.player.firstname ?? ''} ${p.player.lastname ?? ''} ${p.player.name}`)) ?? (same.length === 1 ? same[0] : undefined)
}

export const toSeasonStats = (r: ApifPlayerSeason[], season: number): SeasonStat[] =>
  r.flatMap((x) => x.statistics)
    .filter((s) => s.games.appearences)
    .map((s) => ({
      season, league: s.league.name, logo: s.league.logo, team: s.team.name,
      apps: s.games.appearences ?? 0, lineups: s.games.lineups ?? 0, minutes: s.games.minutes ?? 0,
      goals: s.goals.total ?? 0, assists: s.goals.assists ?? 0, yellow: s.cards.yellow ?? 0, red: s.cards.red ?? 0,
      rating: Number(s.games.rating) || null,
    }))
    .sort((a, b) => b.apps - a.apps)

export const toCareer = (r: { team: { name: string; logo: string }; seasons: number[] }[]): CareerStint[] =>
  r.filter((x) => x.seasons.length).map((x) => ({ team: x.team.name, logo: x.team.logo, seasons: [...x.seasons].sort((a, b) => a - b) }))
    .sort((a, b) => b.seasons.at(-1)! - a.seasons.at(-1)! || b.seasons[0] - a.seasons[0])

// Cộng dồn nhiều dòng thống kê (một mùa hoặc cả sự nghiệp); điểm TB có trọng số theo số trận có điểm
export function totals(rows: SeasonStat[]) {
  const t = rows.reduce((a, r) => ({
    apps: a.apps + r.apps, lineups: a.lineups + r.lineups, minutes: a.minutes + r.minutes, goals: a.goals + r.goals,
    assists: a.assists + r.assists, yellow: a.yellow + r.yellow, red: a.red + r.red,
    rated: a.rated + (r.rating ? r.apps : 0), ratingSum: a.ratingSum + (r.rating ?? 0) * r.apps,
  }), { apps: 0, lineups: 0, minutes: 0, goals: 0, assists: 0, yellow: 0, red: 0, rated: 0, ratingSum: 0 })
  return { ...t, rating: t.rated ? Math.round((t.ratingSum / t.rated) * 100) / 100 : null }
}
