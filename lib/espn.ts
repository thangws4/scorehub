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

type EspnPlayer = { starter: boolean; jersey?: string; formationPlace?: string | number; athlete: { id: string; displayName: string }; position?: { abbreviation?: string } }
export type EspnRoster = { homeAway: 'home' | 'away'; formation?: string; roster?: EspnPlayer[] }
type EspnEvent = { id: string; date: string; competitions: { competitors: { homeAway: string; team: { displayName: string; shortDisplayName?: string } }[] }[] }

// Vị trí ESPN (G, CD-R, LB, CM, RW, F…) → G/D/M/F như API-Football
export function espnPos(a = '') {
  if (a.startsWith('G')) return 'G'
  if (/^C?DM/.test(a)) return 'M' // tiền vệ phòng ngự
  if (a.startsWith('D') || a.startsWith('CD') || a.endsWith('B')) return 'D' // LB, RWB, CB…
  if (/^(F|ST|CF|LW|RW|LF|RF)/.test(a)) return 'F'
  return 'M'
}

// Số thứ tự vị trí (kiểu Opta: 1 thủ môn, 2 hậu vệ phải, 3 hậu vệ trái, 4 tiền vệ trụ, 7/11 hai cánh, 10 hộ công, 9 tiền đạo)
// chỉ dùng để phân xử khi mã vị trí chung chung ("M", "D")
const PLACE_DEPTH: Record<number, number> = { 1: 0, 5: 1, 6: 1, 4: 2, 2: 3, 3: 3, 8: 4, 7: 5, 11: 5, 10: 6, 9: 7 }

// Độ sâu trên sân: 0 thủ môn → 5 tiền đạo
function depth(a: string, place: number) {
  const d = a === 'G' ? 0 : /^(CD|CB)/.test(a) ? 1 : /^C?DM/.test(a) ? 2 : /B$/.test(a) ? 1.5 : a === 'D' ? 1.2
    : /^(AM|CAM)/.test(a) ? 4 : /^(LW|RW|LF|RF)/.test(a) ? 4.5 : /^(F|ST|CF)/.test(a) ? 5 : 3
  return d + (PLACE_DEPTH[place] ?? 4) / 100
}

// Cánh: 1 trái → 5 phải ("CD-L" trung vệ lệch trái, "LB" hậu vệ trái, "RM" tiền vệ phải…)
function side(a: string, place: number) {
  if (a.endsWith('-L')) return 2
  if (a.endsWith('-R')) return 4
  if (a.startsWith('L')) return 1
  if (a.startsWith('R')) return 5
  return place === 3 || place === 11 ? 1 : place === 2 || place === 7 ? 5 : 3
}

// Tự xếp toạ độ "hàng:cột" (giống API-Football: hàng 1 là thủ môn, cột 1 là cánh trái) từ sơ đồ + vị trí.
// Sơ đồ không hợp lệ thì trả null → giao diện hiện dạng danh sách.
export function arrange(formation: string | undefined, start: EspnPlayer[]): (string | null)[] {
  const rows = [1, ...(formation ?? '').split('-').map(Number)]
  if (rows.some((n) => !Number.isInteger(n) || n < 1) || rows.reduce((a, b) => a + b, 0) !== start.length) return start.map(() => null)
  const info = start.map((p, i) => ({ i, a: p.position?.abbreviation ?? '', place: Number(p.formationPlace) || 0 }))
  const byDepth = info.toSorted((x, y) => depth(x.a, x.place) - depth(y.a, y.place))
  const grid: string[] = []
  let k = 0
  rows.forEach((n, r) => {
    byDepth.slice(k, k += n).sort((x, y) => side(x.a, x.place) - side(y.a, y.place) || x.place - y.place)
      .forEach((p, c) => { grid[p.i] = `${r + 1}:${c + 1}` })
  })
  return grid
}

export function toLineup(r: EspnRoster): Lineup | null {
  const ps = r.roster ?? []
  const start = ps.filter((p) => p.starter)
  if (start.length < 11) return null // chưa công bố
  const map = (p: EspnPlayer) => ({ id: Number(p.athlete.id), name: p.athlete.displayName, number: Number(p.jersey) || 0, pos: espnPos(p.position?.abbreviation) })
  const grid = arrange(r.formation, start)
  return { formation: r.formation ?? null, coach: null, start: start.map((p, i) => ({ ...map(p), grid: grid[i] })), subs: ps.filter((p) => !p.starter).map(map) }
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
