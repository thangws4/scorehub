// Đội hình xuất phát dự phòng từ ESPN (API công khai, không cần key) khi API-Football hết quota hoặc không có trận.
import { sameTeam, type Lineup, type Side } from './apif.ts'

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
// Mã giải ScoreHub → mã giải ESPN (VN không có giải cố định nên bỏ qua)
export const ESPN_LEAGUE: Record<string, string> = {
  CL: 'uefa.champions', EL: 'uefa.europa', UECL: 'uefa.europa.conf', WC: 'fifa.world',
  PL: 'eng.1', FAC: 'eng.fa', EFL: 'eng.league_cup', CS: 'eng.charity',
  PD: 'esp.1', CDR: 'esp.copa_del_rey', SCE: 'esp.super_cup',
  SA: 'ita.1', BL1: 'ger.1', FL1: 'fra.1', MLS: 'usa.1', SPL: 'ksa.1',
}

type EspnPlayer = { starter: boolean; jersey?: string; athlete: { id: string; displayName: string }; position?: { abbreviation?: string } }
export type EspnRoster = { homeAway: 'home' | 'away'; formation?: string; roster?: EspnPlayer[] }
type EspnEvent = { id: string; date: string; competitions: { competitors: { homeAway: string; team: { displayName: string; shortDisplayName?: string } }[] }[] }

// Vị trí ESPN (G, CD-R, LB, CM, RW, F…) → G/D/M/F như API-Football
export function espnPos(a = '') {
  if (a.startsWith('G')) return 'G'
  if (a.startsWith('D') || a.startsWith('CD') || a.endsWith('B')) return 'D' // LB, RWB, CB…
  if (/^(F|ST|CF|LW|RW|LF|RF)/.test(a)) return 'F'
  return 'M'
}

// ponytail: ESPN chỉ có số thứ tự vị trí (formationPlace) chứ không có toạ độ sân → grid null, giao diện hiện dạng danh sách
export function toLineup(r: EspnRoster): Lineup | null {
  const ps = r.roster ?? []
  const start = ps.filter((p) => p.starter)
  if (start.length < 11) return null // chưa công bố
  const map = (p: EspnPlayer) => ({ id: Number(p.athlete.id), name: p.athlete.displayName, number: Number(p.jersey) || 0, pos: espnPos(p.position?.abbreviation) })
  return { formation: r.formation ?? null, coach: null, start: start.map((p) => ({ ...map(p), grid: null })), subs: ps.filter((p) => !p.starter).map(map) }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) throw new Error(`ESPN ${path}: HTTP ${res.status}`)
  return res.json()
}

// home/away: các tên của đội (tên ngắn + tên đầy đủ), vì ESPN gọi "Barcelona" còn ScoreHub gọi "Barça"
type Want = { id: number; competition_code: string; utc_date: string; home: string[]; away: string[] }

// Đội hình cho các trận cần: 1 request bảng tỉ số / giải / ngày + 1 request / trận
export async function espnLineups(matches: Want[]) {
  const out = new Map<number, Record<Side, Lineup>>()
  const groups = Object.groupBy(matches.filter((m) => ESPN_LEAGUE[m.competition_code]),
    (m) => `${ESPN_LEAGUE[m.competition_code]}/${m.utc_date.slice(0, 10).replaceAll('-', '')}`)
  for (const [key, ms] of Object.entries(groups)) {
    const [league, day] = key.split('/')
    try {
      const { events } = await get<{ events: EspnEvent[] }>(`/${league}/scoreboard?dates=${day}`)
      for (const m of ms!) {
        const e = events.find((e) => {
          const c = e.competitions[0].competitors
          const name = (side: string) => { const t = c.find((x) => x.homeAway === side)!.team; return t.shortDisplayName ? `${t.displayName} ${t.shortDisplayName}` : t.displayName }
          // cùng giải + cùng giờ: chỉ cần khớp một đội
          return Math.abs(Date.parse(e.date) - Date.parse(m.utc_date)) <= 15 * 60e3 && (sameTeam(m.home, name('home')) || sameTeam(m.away, name('away')))
        })
        if (!e) continue
        const { rosters } = await get<{ rosters?: EspnRoster[] }>(`/${league}/summary?event=${e.id}`)
        const home = rosters?.find((r) => r.homeAway === 'home'), away = rosters?.find((r) => r.homeAway === 'away')
        const lineups = home && away && { home: toLineup(home), away: toLineup(away) }
        if (lineups?.home && lineups.away) out.set(m.id, lineups as Record<Side, Lineup>)
      }
    } catch (err) {
      console.error('[espn]', key, (err as Error).message)
    }
  }
  return out
}
