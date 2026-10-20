// Nhận định trước trận bằng LLM. Chỉ chạy phía server.
import Anthropic from '@anthropic-ai/sdk'
import { tokens, type Details, type PlayerRating } from './apif'
import { apif, fdGet, mapApifIds, type admin } from './apif-api'
import { getNews } from './feeds'
import { normalize, predict, type AiRaw } from './predict'
import { competitionLabel, vnDateTime, type Match } from './supabase'

type Admin = ReturnType<typeof admin>

// Mặc định Claude Haiku 5.5 cho rẻ (~$0,0013/trận); đặt PREDICT_MODEL=claude-opus-5-5 nếu muốn nhận định sâu hơn
export const PREDICT_MODEL = process.env.PREDICT_MODEL || 'claude-haiku-5-5'
// Server-side fallback "default" chỉ nhận các model này
const FALLBACK_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-opus-5', 'claude-fable-5-1']

const SCHEMA = {
  type: 'object',
  properties: {
    home_goals: { type: 'integer', description: 'Số bàn dự đoán của đội chủ nhà' },
    away_goals: { type: 'integer', description: 'Số bàn dự đoán của đội khách' },
    p_home: { type: 'integer', description: 'Xác suất đội chủ nhà thắng, phần trăm 0-100' },
    p_draw: { type: 'integer', description: 'Xác suất hoà, phần trăm 0-100' },
    p_away: { type: 'integer', description: 'Xác suất đội khách thắng, phần trăm 0-100' },
    p_btts: { type: 'integer', description: 'Xác suất cả hai đội cùng ghi bàn, phần trăm 0-100' },
    p_over25: { type: 'integer', description: 'Xác suất trận đấu có từ 3 bàn trở lên, phần trăm 0-100' },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    key_factors: { type: 'array', items: { type: 'string' }, description: '3 đến 5 yếu tố then chốt, mỗi yếu tố một câu ngắn có số liệu cụ thể' },
    preview: { type: 'string', description: 'Đoạn nhận định 80-120 từ' },
  },
  required: ['home_goals', 'away_goals', 'p_home', 'p_draw', 'p_away', 'p_btts', 'p_over25', 'confidence', 'key_factors', 'preview'],
  additionalProperties: false,
}

const SYSTEM = `Bạn là chuyên gia phân tích của chuyên mục nhận định trước trận trên một nhật báo bóng đá Việt Nam. Với mỗi trận, bạn nhận một hồ sơ số liệu và đưa ra dự đoán đã được hiệu chỉnh kỹ.

Cách dự đoán:
- Bóng đá ít bàn và nhiều bất ngờ: tỉ lệ hoà ở các giải lớn thường khoảng 22-28%, đội mạnh hơn hẳn hiếm khi vượt 75% khả năng thắng. Xác suất cần phản ánh đúng mức độ không chắc chắn.
- Hồ sơ có kết quả của một mô hình thống kê Poisson (số bàn kỳ vọng và xác suất). Dùng nó làm mốc, rồi điều chỉnh dựa trên phong độ, vị trí trên bảng xếp hạng, thành tích sân nhà/sân khách, đối đầu và tin tức. Nói rõ trong phần yếu tố khi bạn lệch đáng kể so với mô hình và vì sao.
- Tỉ số dự đoán phải là kết quả khả dĩ nhất và nhất quán với các xác suất bạn đưa ra.
- Độ tin cậy "high" chỉ khi nhiều nguồn số liệu cùng chỉ về một hướng; ít dữ liệu (đầu mùa, giải cúp) thì để "low".

- Mẫu nhỏ (1-3 trận ở một giải cúp) dễ đánh lừa cả mô hình thống kê. Khi chênh lệch đẳng cấp giữa hai CLB hoặc hai nền bóng đá là rõ ràng (ví dụ một đội đá ở 5 giải hàng đầu châu Âu, đội kia không), hãy để điều đó nặng ký hơn vài trận cúp gần đây.

- Danh sách chấn thương/treo giò trong hồ sơ là đáng tin: "chắc chắn vắng" là không ra sân, "có thể vắng" là bỏ ngỏ. Vắng trụ cột (cầu thủ ghi bàn, kiến tạo hoặc điểm chấm cao trong hồ sơ) đáng để điều chỉnh; vắng dự bị thì không.
- Khi hồ sơ có đội hình xuất phát chính thức, đó là thông tin quan trọng nhất và mới nhất: xem sơ đồ, trụ cột nào đá chính, ai ngồi dự bị hay vắng mặt, đội có xoay tua không (nhiều cầu thủ quen thuộc ngồi ngoài, thường gặp ở cúp hoặc trước trận lớn). Nêu rõ ảnh hưởng của đội hình trong phần yếu tố then chốt.
- Lịch sử đối đầu và xu hướng của trọng tài chỉ là yếu tố phụ, ảnh hưởng nhẹ; đối đầu từ nhiều mùa trước ít giá trị khi đội hình đã thay đổi.

Nguồn thông tin: số liệu cụ thể chỉ lấy từ hồ sơ. Bạn được dùng hiểu biết chung, ổn định về đẳng cấp CLB và giải đấu, nhưng không khẳng định chấn thương, đội hình, chuyển nhượng hay sự kiện không có trong hồ sơ. Tiêu đề tin tức có thể cũ hoặc không liên quan; chỉ dùng khi rõ ràng nói về một trong hai đội.

Văn phong: tiếng Việt tự nhiên, giọng bình luận của tờ báo (ngôi thứ ba, không xưng "tôi"), gọi tên đội đúng như trong hồ sơ. Mỗi yếu tố then chốt là một câu ngắn có con số cụ thể lấy từ hồ sơ; khi nói thứ hạng thì ghi đúng số (hạng 31/36), đừng diễn đạt thành "bét bảng" nếu không đúng.`

// ---- Hồ sơ số liệu cho một trận ----
type Played = Pick<Match, 'utc_date' | 'competition_code' | 'home_team_id' | 'away_team_id' | 'home_team' | 'away_team' | 'home_score' | 'away_score'>
const dm = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })

function formLine(m: Played, teamId: number) {
  const home = m.home_team_id === teamId
  const [mine, theirs] = home ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!]
  const res = mine > theirs ? 'Thắng' : mine === theirs ? 'Hoà' : 'Thua'
  return `${dm(m.utc_date)} ${competitionLabel(m.competition_code) ?? m.competition_code}: ${m.home_team} ${m.home_score}-${m.away_score} ${m.away_team} (${home ? 'sân nhà' : 'sân khách'}, ${res})`
}

function record(ms: Played[], teamId: number, venue: 'home' | 'away') {
  const games = ms.filter((m) => (venue === 'home' ? m.home_team_id : m.away_team_id) === teamId)
  let w = 0, d = 0, l = 0, gf = 0, ga = 0
  for (const m of games) {
    const [f, a] = venue === 'home' ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!]
    gf += f; ga += a
    if (f > a) w++; else if (f === a) d++; else l++
  }
  return games.length ? `${games.length} trận: ${w} thắng, ${d} hoà, ${l} thua, ghi ${gf}, thủng ${ga}` : 'chưa có trận'
}

// ---- Các yếu tố bổ sung; mỗi hàm tự nuốt lỗi để một nguồn hỏng không chặn cả hồ sơ ----
const pct = (n: number, d: number) => `${Math.round((n / d) * 100)}%`

// Trọng tài (football-data công bố vài ngày trước trận) + xu hướng mùa này từ các trận đã lưu
async function refereeLines(db: Admin, m: Match) {
  let referee = m.referee
  if (!referee && m.id > 0) {
    const r = await fdGet<{ referees?: { name: string; type: string }[] }>(`/matches/${m.id}`).catch(() => null)
    referee = r?.referees?.find((x) => x.type === 'REFEREE')?.name ?? null
    if (referee) await db.from('matches').update({ referee }).eq('id', m.id)
  }
  if (!referee) return ['Chưa công bố trọng tài']
  const { data: games } = await db.from('matches').select('id, competition_code, home_score, away_score')
    .eq('referee', referee).eq('status', 'FINISHED').not('home_score', 'is', null)
  const g = games ?? []
  const lines = [`Trọng tài chính: ${referee}`]
  if (g.length >= 3) {
    const home = g.filter((x) => x.home_score! > x.away_score!).length
    const draw = g.filter((x) => x.home_score === x.away_score).length
    const goals = g.reduce((s, x) => s + x.home_score! + x.away_score!, 0)
    lines.push(`Mùa này điều khiển ${g.length} trận trong dữ liệu: chủ nhà thắng ${pct(home, g.length)}, hoà ${pct(draw, g.length)}, khách thắng ${pct(g.length - home - draw, g.length)}, trung bình ${(goals / g.length).toFixed(2)} bàn/trận`)
    // Thẻ phạt: chỉ có ở các trận đã đồng bộ chi tiết
    const { data: det } = await db.from('match_details').select('events').in('match_id', g.map((x) => x.id))
    const withEvents = (det ?? []).filter((d) => Array.isArray(d.events) && d.events.length)
    if (withEvents.length >= 2) {
      const cards = withEvents.flatMap((d) => (d.events as { type: string; detail: string }[]).filter((e) => e.type === 'Card'))
      const red = cards.filter((c) => c.detail.includes('Red')).length
      lines.push(`Thẻ phạt trong ${withEvents.length} trận có chi tiết: trung bình ${((cards.length - red) / withEvents.length).toFixed(1)} thẻ vàng, ${(red / withEvents.length).toFixed(2)} thẻ đỏ/trận`)
    }
  } else lines.push('Ít dữ liệu về trọng tài này trong mùa (dưới 3 trận)')
  return lines
}

// Đối đầu nhiều mùa từ football-data (kèm trọng tài); trận ngoài football-data thì dùng DB
type FdH2h = { matches: { utcDate: string; competition: { code: string }; homeTeam: { name: string; shortName?: string }; awayTeam: { name: string; shortName?: string }; score: { fullTime: { home: number | null; away: number | null } }; referees?: { name: string; type: string }[] }[] }
async function h2hLines(m: Match, fallback: Played[]) {
  const data = m.id > 0 ? await fdGet<FdH2h>(`/matches/${m.id}/head2head?limit=10`).catch(() => null) : null
  const rows = data?.matches.filter((x) => x.score.fullTime.home !== null) ?? []
  if (rows.length) {
    let hw = 0, d = 0, aw = 0
    const lines = rows.map((x) => {
      const homeIsHome = (x.homeTeam.shortName ?? x.homeTeam.name) === m.home_team || x.homeTeam.name.includes(m.home_team)
      const [a, b] = homeIsHome ? [x.score.fullTime.home!, x.score.fullTime.away!] : [x.score.fullTime.away!, x.score.fullTime.home!]
      if (a > b) hw++; else if (a === b) d++; else aw++
      const ref = x.referees?.find((r) => r.type === 'REFEREE')?.name
      return `${x.utcDate.slice(0, 10)} ${competitionLabel(x.competition.code) ?? x.competition.code}: ${x.homeTeam.shortName ?? x.homeTeam.name} ${x.score.fullTime.home}-${x.score.fullTime.away} ${x.awayTeam.shortName ?? x.awayTeam.name}${ref ? ` (trọng tài ${ref})` : ''}`
    })
    return [`${rows.length} trận gần nhất: ${m.home_team} thắng ${hw}, hoà ${d}, ${m.away_team} thắng ${aw}`, ...lines]
  }
  if (fallback.length) return fallback.map((x) => `${dm(x.utc_date)}: ${x.home_team} ${x.home_score}-${x.away_score} ${x.away_team}`)
  return ['Chưa có trận đối đầu trong dữ liệu']
}

// Chấn thương / treo giò từ API-Football (gói Free: chỉ trận hôm qua → ngày mai; lỗi/hết quota thì bỏ qua)
async function absenceLines(db: Admin, m: Match) {
  if (!process.env.APIFOOTBALL_KEY) return null
  try {
    let aid = m.apif_id ?? null
    if (aid === null) {
      if (Math.abs(Date.parse(m.utc_date) - Date.now()) > 2 * 864e5) return null // ngoài khung gói Free, khỏi tốn request
      // ghép id cho cả ngày thi đấu trong 1 request
      const day = new Date(m.utc_date).toISOString().slice(0, 10)
      const { data: sameDay } = await db.from('matches').select('id, apif_id, utc_date, home_team, away_team, home_team_id, away_team_id')
        .gte('utc_date', `${day}T00:00:00Z`).lte('utc_date', `${day}T23:59:59Z`).is('apif_id', null)
      await mapApifIds(db, sameDay ?? [])
      aid = sameDay?.find((x) => x.id === m.id)?.apif_id ?? null
    }
    if (!aid) return null
    const list = await apif<{ team: { name: string }; player: { name: string; type: string; reason: string } }>(`/injuries?fixture=${aid}`)
    if (!list.length) return ['Nguồn dữ liệu không ghi nhận cầu thủ nào vắng mặt']
    const type = (t: string) => (t === 'Missing Fixture' ? 'chắc chắn vắng' : 'có thể vắng')
    return [...new Set(list.map((x) => `${x.team.name}: ${x.player.name}, ${type(x.player.type)} (${x.player.reason})`))] // API hay trả trùng
  } catch (e) {
    console.error('[ai] chấn thương', m.id, (e as Error).message)
    return null
  }
}

// Phong độ cá nhân: điểm trung bình trong các trận gần đây có số liệu chi tiết
async function playerFormLines(db: Admin, teamId: number, teamName: string, recent: (Played & { id: number })[]) {
  if (!recent.length) return []
  const { data } = await db.from('match_details').select('match_id, players').in('match_id', recent.map((r) => r.id)).not('players', 'is', null)
  const stats = new Map<string, { r: number[]; g: number; a: number }>()
  for (const d of data ?? []) {
    const side = recent.find((r) => r.id === d.match_id)!.home_team_id === teamId ? 'home' : 'away'
    for (const p of (d.players as Record<string, PlayerRating[]>)[side] ?? []) {
      if (!p.rating) continue
      const s = stats.get(p.name) ?? { r: [], g: 0, a: 0 }
      s.r.push(p.rating); s.g += p.goals; s.a += p.assists
      stats.set(p.name, s)
    }
  }
  const top = [...stats].filter(([, s]) => s.r.length >= 2)
    .map(([n, s]) => ({ n, avg: s.r.reduce((x, y) => x + y, 0) / s.r.length, ...s }))
    .sort((x, y) => y.avg - x.avg).slice(0, 4)
  return top.length ? [`${teamName}: ${top.map((p) => `${p.n} điểm TB ${p.avg.toFixed(1)} (${p.r.length} trận, ${p.g} bàn, ${p.a} kiến tạo)`).join('; ')}`] : []
}

export async function buildDossier(db: Admin, m: Match) {
  const ids = [m.home_team_id, m.away_team_id]
  const cols = 'id, utc_date, competition_code, home_team_id, away_team_id, home_team, away_team, home_score, away_score'
  const finished = (q: ReturnType<ReturnType<Admin['from']>['select']>) => q.eq('status', 'FINISHED').not('home_score', 'is', null)
  const [teams, table, homeRecent, awayRecent, season, h2h, scorers, assisters, own, votes, news, referee, absences] = await Promise.all([
    db.from('teams').select('id, name, venue').in('id', ids),
    // mọi giải của hai đội (kể cả giải quốc nội) để thấy chênh lệch đẳng cấp
    db.from('standings').select('competition_code, team_id, group_name, position, played, won, draw, lost, goals_for, goals_against, points').in('team_id', ids),
    finished(db.from('matches').select(cols)).or(`home_team_id.eq.${m.home_team_id},away_team_id.eq.${m.home_team_id}`).order('utc_date', { ascending: false }).limit(6),
    finished(db.from('matches').select(cols)).or(`home_team_id.eq.${m.away_team_id},away_team_id.eq.${m.away_team_id}`).order('utc_date', { ascending: false }).limit(6),
    finished(db.from('matches').select(cols)).eq('competition_code', m.competition_code)
      .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).order('utc_date', { ascending: false }).limit(60),
    finished(db.from('matches').select(cols))
      .or(`and(home_team_id.eq.${ids[0]},away_team_id.eq.${ids[1]}),and(home_team_id.eq.${ids[1]},away_team_id.eq.${ids[0]})`)
      .order('utc_date', { ascending: false }).limit(5),
    db.from('players').select('name, team_id, goals, assists').in('team_id', ids).gt('goals', 0).order('goals', { ascending: false }).limit(10),
    db.from('players').select('name, team_id, assists').in('team_id', ids).gt('assists', 0).order('assists', { ascending: false }).limit(10),
    db.from('match_details').select('lineups').eq('match_id', m.id).maybeSingle<Pick<Details, 'lineups'>>(),
    db.rpc('vote_counts', { mid: m.id }),
    getNews().catch(() => []),
    refereeLines(db, m).catch(() => null),
    absenceLines(db, m),
  ])
  const name = (id: number) => (id === m.home_team_id ? m.home_team : m.away_team)
  const venue = teams.data?.find((t) => t.id === m.home_team_id)?.venue
  const lines: string[] = [
    `# Trận đấu`,
    `${competitionLabel(m.competition_code) ?? m.competition}${m.matchday ? `, vòng ${m.matchday}` : ''}: ${m.home_team} (chủ nhà) gặp ${m.away_team} (khách)`,
    `Giờ bóng lăn: ${vnDateTime(m.utc_date)} (giờ Việt Nam)${venue ? `, sân ${venue}` : ''}`,
  ]

  // Số đội mỗi giải (để ghi hạng X/N)
  const comps = [...new Set((table.data ?? []).map((r) => r.competition_code))]
  const { data: sizes } = comps.length ? await db.from('standings').select('competition_code').in('competition_code', comps) : { data: [] }
  const size = (c: string) => (sizes ?? []).filter((r) => r.competition_code === c).length
  const DOMESTIC = ['PL', 'PD', 'SA', 'BL1', 'FL1']
  lines.push('', '# Bảng xếp hạng (mọi giải ScoreHub theo dõi)')
  for (const id of ids) {
    const rows = (table.data ?? []).filter((r) => r.team_id === id)
    for (const s of rows) {
      const comp = competitionLabel(s.competition_code) ?? s.competition_code
      lines.push(`${name(id)} ở ${comp}: hạng ${s.position}/${size(s.competition_code)}${s.group_name ? ` (${s.group_name})` : ''}, ${s.played} trận, ${s.won}-${s.draw}-${s.lost}, hiệu số ${s.goals_for}-${s.goals_against}, ${s.points} điểm`)
    }
    if (!rows.some((r) => DOMESTIC.includes(r.competition_code)))
      lines.push(`${name(id)}: không đá ở 5 giải VĐQG hàng đầu châu Âu mà ScoreHub theo dõi (Premier League, LaLiga, Serie A, Bundesliga, Ligue 1)`)
  }

  const comp = (season.data ?? []) as Played[]
  lines.push('', '# Thành tích trong giải mùa này',
    `${m.home_team} khi đá sân nhà: ${record(comp, m.home_team_id, 'home')}`,
    `${m.away_team} khi đá sân khách: ${record(comp, m.away_team_id, 'away')}`)

  for (const [id, recent] of [[m.home_team_id, homeRecent], [m.away_team_id, awayRecent]] as const) {
    lines.push('', `# 6 trận gần nhất của ${name(id)} (mọi giải, mới nhất trước)`)
    lines.push(...((recent.data ?? []) as Played[]).map((x) => formLine(x, id)))
    if (!recent.data?.length) lines.push('Chưa có dữ liệu')
  }

  lines.push('', '# Lịch sử đối đầu (nhiều mùa, mới nhất trước)', ...await h2hLines(m, (h2h.data ?? []) as Played[]))

  if (referee) lines.push('', '# Trọng tài', ...referee)

  if (absences) lines.push('', '# Chấn thương và treo giò (nguồn API-Football)', ...absences)

  const lu = own.data?.lineups
  if (lu) {
    const POS: Record<string, string> = { G: 'thủ môn', D: 'hậu vệ', M: 'tiền vệ', F: 'tiền đạo' }
    // Tên giữa hai nguồn khác nhau ("J. Diehl" / "Jonas Diehl") → so theo họ
    const surname = (n: string) => tokens(n).at(-1)
    const listed = (names: string[], key: string) => names.some((n) => tokens(n).includes(surname(key)!))
    lines.push('', '# Đội hình xuất phát chính thức (đã công bố)')
    for (const [s, id] of [['home', m.home_team_id], ['away', m.away_team_id]] as const) {
      const l = lu[s]
      lines.push(`${name(id)}${l.formation ? `, sơ đồ ${l.formation}` : ''}${l.coach ? `, HLV ${l.coach}` : ''}: ${l.start.map((p) => `${p.name} (${POS[p.pos] ?? p.pos})`).join(', ')}`)
      if (l.subs.length) lines.push(`${name(id)} dự bị: ${l.subs.map((p) => p.name).join(', ')}`)
      // Trụ cột (ghi bàn/kiến tạo nhiều nhất) không đá chính
      const key = [...new Set([...(scorers.data ?? []), ...(assisters.data ?? [])].filter((p) => p.team_id === id).map((p) => p.name))].filter(surname)
      const out = key.filter((k) => !listed(l.start.map((p) => p.name), k))
        .map((k) => `${k} (${listed(l.subs.map((p) => p.name), k) ? 'ngồi dự bị' : 'không có tên trong danh sách thi đấu'})`)
      if (out.length) lines.push(`${name(id)}, trụ cột không đá chính: ${out.join('; ')}`)
    }
  }

  type Recent = Played & { id: number }
  const form = (await Promise.all([
    playerFormLines(db, m.home_team_id, m.home_team, (homeRecent.data ?? []) as Recent[]),
    playerFormLines(db, m.away_team_id, m.away_team, (awayRecent.data ?? []) as Recent[]),
  ].map((p) => p.catch(() => [] as string[])))).flat()
  if (form.length) lines.push('', '# Cầu thủ phong độ cao (điểm chấm trung bình các trận gần đây, thang 10)', ...form)

  lines.push('', '# Cầu thủ ghi bàn và kiến tạo nhiều nhất (mùa này)')
  for (const id of ids) {
    const top = (scorers.data ?? []).filter((p) => p.team_id === id).slice(0, 3)
    const ast = (assisters.data ?? []).filter((p) => p.team_id === id).slice(0, 3)
    lines.push(`${name(id)} ghi bàn: ${top.length ? top.map((p) => `${p.name} ${p.goals} bàn, ${p.assists} kiến tạo`).join('; ') : 'không có dữ liệu'}`)
    if (ast.length) lines.push(`${name(id)} kiến tạo: ${ast.map((p) => `${p.name} ${p.assists}`).join('; ')}`)
  }

  if (m.xg_home !== null && m.xg_away !== null) {
    const p = predict(m.xg_home, m.xg_away)
    const pc = (x: number) => `${Math.round(x * 100)}%`
    lines.push('', '# Mô hình thống kê Poisson (mốc tham chiếu)',
      `Số bàn kỳ vọng: ${m.home_team} ${m.xg_home.toFixed(2)}, ${m.away_team} ${m.xg_away.toFixed(2)}`,
      `Xác suất: chủ nhà thắng ${pc(p.home)}, hoà ${pc(p.draw)}, khách thắng ${pc(p.away)}`,
      `Tỉ số khả dĩ: ${p.top.map((s) => `${s.home}-${s.away} (${pc(s.p)})`).join(', ')}`)
  }

  const v = Object.fromEntries(((votes.data ?? []) as { choice: string; n: number }[]).map((r) => [r.choice, Number(r.n)]))
  const total = (v.H ?? 0) + (v.D ?? 0) + (v.A ?? 0)
  if (total >= 5) lines.push('', `# Bình chọn của bạn đọc (${total} phiếu)`, `Chủ nhà thắng ${v.H ?? 0}, hoà ${v.D ?? 0}, khách thắng ${v.A ?? 0}`)

  // Tin tức: tiêu đề nhắc tới một trong hai đội (so theo từ khoá tên đội)
  const keys = ids.map((id) => tokens(name(id)).filter((t) => t.length >= 4))
  const related = news.filter((n) => keys.some((k) => k.length && k.every((t) => tokens(n.title).includes(t)))).slice(0, 6)
  if (related.length) {
    lines.push('', '# Tin tức gần đây có nhắc tới hai đội (có thể cũ hoặc không liên quan trận này)')
    lines.push(...related.map((n) => `- ${n.date ? dm(n.date) + ' ' : ''}${n.source}: ${n.title}. ${n.summary.slice(0, 200)}`))
  }
  return lines.join('\n')
}

// ---- Nhà cung cấp OpenAI-compatible (Google Gemini, Groq, OpenRouter…) ----
// Mặc định Google Gemini (gói miễn phí dùng được các model Flash); đổi AI_BASE_URL + AI_MODEL để dùng hãng khác
export const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/$/, '')
export const AI_MODEL = process.env.AI_MODEL || 'gemini-3.8-flash'
export const aiConfigured = () => !!(process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY)

// Model đôi khi bọc JSON trong ```json … ``` → bóc ra trước khi parse
export const parseJson = (s: string) => JSON.parse(s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as AiRaw

async function callOpenAICompatible(prompt: string) {
  const call = (responseFormat: object, extra = '') =>
    fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'system', content: SYSTEM + extra }, { role: 'user', content: prompt }],
        response_format: responseFormat,
      }),
    })
  // JSON theo schema; hãng/model nào không hỗ trợ (4xx) thì lùi về JSON thường + mô tả khoá trong prompt
  let res = await call({ type: 'json_schema', json_schema: { name: 'match_prediction', strict: true, schema: SCHEMA } })
  if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
    res = await call({ type: 'json_object' }, `\n\nTrả về đúng một object JSON với các khoá: ${Object.entries(SCHEMA.properties).map(([k, v]) => `${k} (${'description' in v ? v.description : v.type})`).join('; ')}. confidence là một trong "low", "medium", "high".`)
  }
  if (!res.ok) throw new Error(`${AI_MODEL}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  const data = await res.json() as { model?: string; choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
  const choice = data.choices?.[0]
  if (!choice?.message?.content) throw new Error(`${AI_MODEL}: không có nội dung (${choice?.finish_reason ?? 'không rõ'})`)
  if (choice.finish_reason === 'length') throw new Error(`${AI_MODEL}: câu trả lời bị cắt do giới hạn độ dài`)
  console.log('[ai]', data.model ?? AI_MODEL, `in ${data.usage?.prompt_tokens ?? '?'} / out ${data.usage?.completion_tokens ?? '?'} tokens`)
  return { model: data.model ?? AI_MODEL, raw: parseJson(choice.message.content) }
}

// Tạo nhận định: có AI_API_KEY thì dùng nhà cung cấp OpenAI-compatible (mặc định Gemini), nếu không thì Claude
export async function aiPredict(db: Admin, m: Match) {
  const dossier = await buildDossier(db, m)
  const prompt = `Hồ sơ trận đấu:\n\n${dossier}\n\nHãy đưa ra nhận định và dự đoán cho trận này.`
  if (process.env.AI_API_KEY) {
    const { model, raw } = await callOpenAICompatible(prompt)
    return { match_id: m.id, model, ...normalize(raw) }
  }
  const client = new Anthropic()
  const useFallback = FALLBACK_MODELS.includes(PREDICT_MODEL)
  const res = await client.beta.messages.create({
    model: PREDICT_MODEL,
    max_tokens: 16000,
    // Server-side fallback: nếu model từ chối (rất hiếm với nội dung bóng đá) thì API tự chạy lại bằng model phù hợp
    ...(useFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: prompt }],
  })
  if (res.stop_reason === 'refusal') throw new Error(`Model từ chối (${res.stop_details?.category ?? 'không rõ'})`)
  if (res.stop_reason === 'max_tokens') throw new Error('Hết max_tokens trước khi trả lời xong')
  const text = res.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') throw new Error('Không có nội dung trả về')
  const out = normalize(JSON.parse(text.text) as AiRaw)
  console.log('[ai]', m.id, res.model, `in ${res.usage.input_tokens} / out ${res.usage.output_tokens} tokens`)
  return { match_id: m.id, model: res.model, ...out }
}
