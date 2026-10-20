import webpush from 'web-push'
import { findFixture, toDetails, type ApifFixture } from '@/lib/apif'
import { admin, apif, ensureProfile } from '@/lib/apif-api'
import { aiConfigured, aiPredict, buildDossier } from '@/lib/ai-predict'
import { LIVE, type Match } from '@/lib/supabase'

// Cho phép chạy lâu: nhận định AI vài trận / lần có thể mất 1–2 phút
export const maxDuration = 300

// Thứ tự ưu tiên giải khi quota/chi phí có hạn (giải không có trong danh sách xếp cuối)
const RANK = ['CL', 'PL', 'PD', 'SA', 'BL1', 'FL1', 'EL', 'FAC', 'CDR', 'EFL', 'UECL', 'WC']

// Đồng bộ dữ liệu. Gọi bằng cron với header `Authorization: Bearer $CRON_SECRET`:
//   /api/sync                    tỉ số các trận hôm qua → ngày mai (football-data, 1 request) — chạy mỗi phút
//   /api/sync?competition=PL     cả mùa + đội hình + vua phá lưới + bảng xếp hạng của 1 giải (football-data, 4 request) — mỗi ngày
//   /api/sync?source=standings   bảng xếp hạng các giải đang diễn ra (football-data, 1 request/giải) — mỗi giờ
//   /api/sync?source=tsdb        C2, C3, MLS, Saudi Pro League, cúp Anh & Tây Ban Nha, ĐT Việt Nam (TheSportsDB) — mỗi 5–15 phút
//   /api/sync?source=details     đội hình ra sân, diễn biến, thống kê, điểm cầu thủ (API-Football) — mỗi 1–5 phút;
//                                không gọi API nếu không có trận nào đang/sắp/vừa đá
//   /api/sync?source=ai          nhận định AI (Claude) cho trận sắp đá trong 36 giờ, tối đa AI_MAX_PER_RUN trận — mỗi giờ
//   /api/sync?source=profiles    ảnh + hồ sơ cho cầu thủ ghi nhiều bàn chưa có (API-Football, 1 request/cầu thủ) — mỗi giờ

const FD = 'https://api.football-data.org/v4'
const TSDB = `https://www.thesportsdb.com/api/v1/json/${process.env.THESPORTSDB_KEY || '123'}`
// TheSportsDB league id → mã giải hiển thị. 4481 = Europa League, 5071 = Conference League, 4346 = MLS, 4668 = Saudi Pro League
const TSDB_LEAGUES: Record<string, string> = { 4481: 'EL', [process.env.TSDB_CONFERENCE_ID || '5071']: 'UECL', 4346: 'MLS', 4668: 'SPL',
  4482: 'FAC', 4570: 'EFL', 4571: 'CS', 4483: 'CDR', 4511: 'SCE', // FA Cup, Cúp Liên đoàn, Siêu cúp Anh, Copa del Rey, Siêu cúp TBN
}
// Tên hiển thị gọn thay cho tên dài của TheSportsDB ("American Major League Soccer", "Saudi-Arabian Pro League")
const TSDB_NAMES: Record<string, string> = {
  MLS: 'Major League Soccer', SPL: 'Saudi Pro League', FAC: 'FA Cup', EFL: 'Carabao Cup', CS: 'Community Shield',
  CDR: 'Copa del Rey', SCE: 'Supercopa de España',
}
const TSDB_TEAMS = ['140161'] // ĐT Việt Nam

type Row = Record<string, unknown>
type FdTeam = { id: number | null; name: string; shortName?: string; crest?: string }
type FdMatch = {
  id: number; utcDate: string; status: string
  competition: { code: string; name: string }
  homeTeam: FdTeam; awayTeam: FdTeam
  score: { fullTime: { home: number | null; away: number | null } }
  matchday: number | null
}
type FdPerson = { id: number; name: string; position?: string; section?: string; dateOfBirth?: string; nationality?: string }
type TsdbEvent = {
  idEvent: string; strTimestamp: string; idLeague: string; strLeague: string; strStatus: string | null
  idHomeTeam: string; idAwayTeam: string; strHomeTeam: string; strAwayTeam: string
  strHomeTeamBadge: string | null; strAwayTeamBadge: string | null
  intHomeScore: string | null; intAwayScore: string | null; intRound: string | null
  idAPIfootball: string | null
}

const TSDB_STATUS: Record<string, string> = {
  NS: 'TIMED', 'Not Started': 'TIMED', TBD: 'TIMED', '1H': 'IN_PLAY', '2H': 'IN_PLAY', LIVE: 'IN_PLAY',
  HT: 'PAUSED', BT: 'PAUSED', ET: 'EXTRA_TIME', P: 'PENALTY_SHOOTOUT', FT: 'FINISHED', AET: 'FINISHED',
  PEN: 'FINISHED', 'Match Finished': 'FINISHED', PST: 'POSTPONED', CANC: 'CANCELLED', ABD: 'SUSPENDED',
}

type Admin = ReturnType<typeof admin>

async function getJson<T>(url: string, headers?: HeadersInit): Promise<T> {
  const res = await fetch(url, { headers })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.json()
}
const fd = <T,>(path: string) => getJson<T>(FD + path, { 'X-Auth-Token': process.env.FOOTBALL_DATA_API_KEY ?? '' })

async function upsert(db: Admin, table: string, rows: Row[], key = ['id']) {
  if (!rows.length) return
  // tránh trùng khoá trong cùng 1 lệnh upsert
  const unique = [...new Map(rows.map((r) => [key.map((k) => r[k]).join('|'), r])).values()]
  const { error } = await db.from(table).upsert(unique, { onConflict: key.join(',') })
  if (error) throw new Error(`${table}: ${error.message}`)
}

function fdRows(matches: FdMatch[]) {
  const ok = matches.filter((m) => m.homeTeam.id && m.awayTeam.id) // bỏ trận chưa rõ đội (vòng loại trực tiếp)
  const team = (t: FdTeam) => ({ id: t.id, name: t.name, short_name: t.shortName ?? t.name, crest: t.crest ?? null })
  return {
    teams: ok.flatMap((m) => [team(m.homeTeam), team(m.awayTeam)]),
    matches: ok.map((m) => ({
      id: m.id,
      competition: m.competition.name,
      competition_code: m.competition.code,
      utc_date: m.utcDate,
      status: m.status,
      home_team_id: m.homeTeam.id,
      away_team_id: m.awayTeam.id,
      home_team: m.homeTeam.shortName ?? m.homeTeam.name,
      away_team: m.awayTeam.shortName ?? m.awayTeam.name,
      home_crest: m.homeTeam.crest ?? null,
      away_crest: m.awayTeam.crest ?? null,
      home_score: m.score.fullTime.home,
      away_score: m.score.fullTime.away,
      matchday: m.matchday,
    })),
  }
}

// ID của TheSportsDB được lưu âm để không bao giờ trùng với ID của football-data.
// ponytail: cùng một CLB ở 2 nguồn là 2 đội khác nhau (theo dõi Man Utd ở PL không nhận thông báo trận C2); cần bảng ánh xạ id nếu muốn gộp.
function tsdbRows(events: TsdbEvent[]) {
  const num = (s: string | null) => (s === null || s === '' ? null : Number(s))
  return {
    teams: events.flatMap((e) => [
      { id: -Number(e.idHomeTeam), name: e.strHomeTeam, short_name: e.strHomeTeam, crest: e.strHomeTeamBadge },
      { id: -Number(e.idAwayTeam), name: e.strAwayTeam, short_name: e.strAwayTeam, crest: e.strAwayTeamBadge },
    ]),
    matches: events.map((e) => ({
      id: -Number(e.idEvent),
      competition: TSDB_NAMES[TSDB_LEAGUES[e.idLeague]] ?? e.strLeague,
      competition_code: TSDB_LEAGUES[e.idLeague] ?? `TSDB${e.idLeague}`,
      utc_date: e.strTimestamp.endsWith('Z') ? e.strTimestamp : `${e.strTimestamp}Z`,
      status: TSDB_STATUS[e.strStatus ?? ''] ?? (num(e.intHomeScore) === null ? 'TIMED' : 'FINISHED'),
      home_team_id: -Number(e.idHomeTeam),
      away_team_id: -Number(e.idAwayTeam),
      home_team: e.strHomeTeam,
      away_team: e.strAwayTeam,
      home_crest: e.strHomeTeamBadge,
      away_crest: e.strAwayTeamBadge,
      home_score: num(e.intHomeScore),
      away_score: num(e.intAwayScore),
      // Cúp ghi vòng theo mã riêng (128 = vòng 1/64, 200 = chung kết…) → chỉ nhận số vòng thường
      matchday: (num(e.intRound) ?? 99) < 60 ? num(e.intRound) : null,
      apif_id: num(e.idAPIfootball), // TheSportsDB cho sẵn id API-Football → khỏi phải ghép theo tên
    })),
  }
}

async function syncLive(db: Admin) {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
  const { matches } = await fd<{ matches: FdMatch[] }>(`/matches?dateFrom=${day(-1)}&dateTo=${day(1)}`)
  const rows = fdRows(matches)
  await upsert(db, 'teams', rows.teams)
  await upsert(db, 'matches', rows.matches)
  return rows.matches.length
}

async function syncCompetition(db: Admin, code: string) {
  const { matches } = await fd<{ matches: FdMatch[] }>(`/competitions/${code}/matches`)
  const rows = fdRows(matches)
  await upsert(db, 'teams', rows.teams)
  await upsert(db, 'matches', rows.matches)

  type FdTeamFull = FdTeam & { venue?: string; founded?: number; website?: string; coach?: { name?: string }; squad?: FdPerson[] }
  const { teams } = await fd<{ teams: FdTeamFull[] }>(`/competitions/${code}/teams`)
  await upsert(db, 'teams', teams.map((t) => ({
    id: t.id, name: t.name, short_name: t.shortName ?? t.name, crest: t.crest ?? null,
    venue: t.venue ?? null, founded: t.founded ?? null, website: t.website ?? null, coach: t.coach?.name ?? null,
  })))
  await upsert(db, 'players', teams.flatMap((t) => (t.squad ?? []).map((p) => ({
    id: p.id, team_id: t.id, name: p.name, position: p.position ?? null,
    date_of_birth: p.dateOfBirth ?? null, nationality: p.nationality ?? null,
  }))))

  // ponytail: số bàn lấy theo giải được đồng bộ gần nhất (cầu thủ đá cả PL và C1 sẽ bị ghi đè); cần bảng player_stats theo giải nếu muốn tách.
  type Scorer = { player: FdPerson; team: { id: number }; goals: number; assists: number | null }
  const { scorers } = await fd<{ scorers: Scorer[] }>(`/competitions/${code}/scorers?limit=50`)
  await upsert(db, 'players', scorers.map((s) => ({
    id: s.player.id, team_id: s.team.id, name: s.player.name, position: s.player.section ?? s.player.position ?? null,
    date_of_birth: s.player.dateOfBirth ?? null, nationality: s.player.nationality ?? null,
    goals: s.goals, assists: s.assists ?? 0,
  })))

  await syncStandings(db, code)
  return rows.matches.length
}

// Bảng xếp hạng 1 giải (1 request) — chạy riêng mỗi giờ bằng ?source=standings
const FD_TABLES = ['PL', 'PD', 'SA', 'BL1', 'FL1', 'CL', 'WC']
async function syncStandings(db: Admin, code: string) {
  type FdStanding = { position: number; team: FdTeam & { id: number }; playedGames: number; won: number; draw: number; lost: number; points: number; goalsFor: number; goalsAgainst: number }
  const { standings } = await fd<{ standings: { type: string; group: string | null; table: FdStanding[] }[] }>(`/competitions/${code}/standings`)
  const tables = standings.filter((s) => s.type === 'TOTAL')
  const multi = tables.length > 1 // World Cup: nhiều bảng đấu; giải VĐQG/C1: 1 bảng
  const ranked = tables.flatMap((s) => s.table.map((r) => ({ ...r, group: multi ? (s.group ?? '') : '' })))
  await upsert(db, 'teams', ranked.map((r) => ({ id: r.team.id, name: r.team.name, short_name: r.team.shortName ?? r.team.name, crest: r.team.crest ?? null })))
  await db.from('standings').delete().eq('competition_code', code) // thay cả bảng (đội có thể đổi bảng/bị loại)
  await upsert(db, 'standings', ranked.map((r) => ({
    competition_code: code, group_name: r.group, position: r.position, team_id: r.team.id,
    played: r.playedGames, won: r.won, draw: r.draw, lost: r.lost,
    goals_for: r.goalsFor, goals_against: r.goalsAgainst, points: r.points,
  })), ['competition_code', 'group_name', 'team_id'])
  return ranked.length
}

// Chỉ giải đang có trận trong ±30 ngày (World Cup đã xong thì bỏ qua), lần lượt để không vượt 10 request/phút
async function syncAllStandings(db: Admin) {
  const since = new Date(Date.now() - 30 * 864e5).toISOString(), until = new Date(Date.now() + 30 * 864e5).toISOString()
  const { data } = await db.from('matches').select('competition_code').in('competition_code', FD_TABLES).gte('utc_date', since).lte('utc_date', until)
  const active = FD_TABLES.filter((c) => data?.some((m) => m.competition_code === c))
  let rows = 0
  for (const c of active) rows += await syncStandings(db, c)
  return rows
}

async function syncTsdb(db: Admin) {
  const urls = [
    ...Object.keys(TSDB_LEAGUES).flatMap((id) => [`/eventsnextleague.php?id=${id}`, `/eventspastleague.php?id=${id}`]),
    ...TSDB_TEAMS.flatMap((id) => [`/eventsnext.php?id=${id}`, `/eventslast.php?id=${id}`]),
  ]
  // Gọi lần lượt (key miễn phí bị chặn 429 nếu bắn nhiều request cùng lúc);
  // một giải lỗi không làm hỏng cả lần đồng bộ
  const events: TsdbEvent[] = []
  let failed = 0
  for (const u of urls) {
    try {
      const r = await getJson<{ events?: TsdbEvent[] | null; results?: TsdbEvent[] | null }>(TSDB + u)
      events.push(...(r.events ?? r.results ?? []).filter((e) => e.idHomeTeam && e.idAwayTeam))
    } catch (e) {
      failed++
      console.error('[sync tsdb]', (e as Error).message)
    }
  }
  if (failed === urls.length) throw new Error('TheSportsDB: mọi request đều lỗi (có thể đang bị giới hạn, thử lại sau)')
  const rows = tsdbRows(events)
  await upsert(db, 'teams', rows.teams)
  await upsert(db, 'matches', rows.matches)
  return rows.matches.length
}

async function syncDetails(db: Admin) {
  const now = Date.now()
  const iso = (ms: number) => new Date(ms).toISOString()
  const { data: ms, error } = await db.from('matches')
    .select('id, apif_id, utc_date, status, competition_code, home_team, away_team, home_team_id, away_team_id, details:match_details(updated_at)')
    // gói Free chỉ tra được hôm qua → ngày mai: lấy lại cả trận đã đá trong 26 giờ qua chưa có số liệu cuối
    .gte('utc_date', iso(now - 26 * 36e5)).lte('utc_date', iso(now + 36e5))
    .or('apif_id.is.null,apif_id.gt.0') // apif_id = 0: đã tra nhưng API-Football không có trận này
  if (error) throw error
  // Cần chi tiết: đang đá; sắp đá ≤ 60' (đã công bố đội hình); đã kết thúc nhưng chưa lấy số liệu cuối
  const kickoff = (m: { utc_date: string }) => Date.parse(m.utc_date)
  const want = ms.filter((m) => {
    if (LIVE.includes(m.status)) return true
    if (m.status === 'TIMED' || m.status === 'SCHEDULED') return kickoff(m) - now <= 36e5
    const d = m.details as unknown as { updated_at: string } | { updated_at: string }[] | null // quan hệ 1-1: PostgREST trả object
    const last = (Array.isArray(d) ? d[0] : d)?.updated_at
    return m.status === 'FINISHED' && (!last || Date.parse(last) - kickoff(m) < 150 * 60e3)
  })
  if (!want.length) return 0 // không tốn request khi không có trận

  // Ghép id API-Football cho trận chưa có: 1 request / ngày thi đấu
  const unmapped = want.filter((m) => m.apif_id === null)
  if (unmapped.length) {
    const { data: teams } = await db.from('teams').select('id, name')
      .in('id', [...new Set(unmapped.flatMap((m) => [m.home_team_id, m.away_team_id]))])
    const names = (id: number, short: string) => [short, teams?.find((t) => t.id === id)?.name ?? '']
    for (const day of new Set(unmapped.map((m) => iso(kickoff(m)).slice(0, 10)))) {
      const fixtures = await apif<ApifFixture>(`/fixtures?date=${day}&timezone=UTC`)
      for (const m of unmapped.filter((x) => iso(kickoff(x)).slice(0, 10) === day)) {
        const f = findFixture({ utc_date: m.utc_date, home: names(m.home_team_id, m.home_team), away: names(m.away_team_id, m.away_team) }, fixtures)
        // không thấy → ghi 0 để lần sau khỏi tốn request tra lại
        m.apif_id = f?.fixture.id ?? 0
        await db.from('matches').update({ apif_id: m.apif_id }).eq('id', m.id)
      }
    }
  }

  // Ưu tiên khi quota có hạn: trận đang đá trước, rồi trận có nhiều người theo dõi
  const { data: favs } = await db.from('favorites').select('team_id')
    .in('team_id', want.flatMap((m) => [m.home_team_id, m.away_team_id]))
  const fans = (m: (typeof want)[number]) => (favs ?? []).filter((f) => f.team_id === m.home_team_id || f.team_id === m.away_team_id).length
  // Thứ tự ưu tiên giải (giải không có trong danh sách xếp cuối)
  const rank = (m: (typeof want)[number]) => { const i = RANK.indexOf(m.competition_code); return i < 0 ? RANK.length : i }
  const mapped = want.filter((m) => m.apif_id)
    .sort((a, b) => Number(LIVE.includes(b.status)) - Number(LIVE.includes(a.status)) || rank(a) - rank(b) || fans(b) - fans(a))
    .slice(0, Number(process.env.APIFOOTBALL_MAX_PER_RUN) || 20)

  // Gói Free không cho tham số `ids` → 1 request/trận. Gói trả phí: APIFOOTBALL_BATCH=1 để lấy 20 trận/request
  const size = process.env.APIFOOTBALL_BATCH === '1' ? 20 : 1
  let synced = 0
  for (let i = 0; i < mapped.length; i += size) {
    const chunk = mapped.slice(i, i + size)
    const fixtures = await apif<ApifFixture>(size === 1 ? `/fixtures?id=${chunk[0].apif_id}` : `/fixtures?ids=${chunk.map((m) => m.apif_id).join('-')}`)
    const rows = fixtures.flatMap((f) => {
      const m = chunk.find((x) => x.apif_id === f.fixture.id)
      return m ? [{ match_id: m.id, ...toDetails(f), updated_at: iso(Date.now()) }] : []
    })
    await upsert(db, 'match_details', rows, ['match_id'])
    synced += rows.length
  }
  return synced
}

// Nhận định AI cho trận sắp đá trong 36 giờ chưa có nhận định (mỗi trận một lần, không sửa sau đó)
async function aiQueue(db: Admin) {
  const now = Date.now()
  const { data, error } = await db.from('matches').select('*, ai:ai_predictions(match_id)')
    .in('status', ['SCHEDULED', 'TIMED'])
    .gte('utc_date', new Date(now).toISOString()).lte('utc_date', new Date(now + 36 * 36e5).toISOString())
  if (error) throw error
  const rank = (m: Match) => { const i = RANK.indexOf(m.competition_code); return i < 0 ? RANK.length : i }
  return (data as (Match & { ai: unknown })[])
    .filter((m) => !m.ai || (Array.isArray(m.ai) && !m.ai.length))
    .sort((a, b) => rank(a) - rank(b) || a.utc_date.localeCompare(b.utc_date))
    .slice(0, Number(process.env.AI_MAX_PER_RUN) || 5)
}

async function syncAi(db: Admin) {
  if (!aiConfigured()) throw new Error('Chưa cấu hình AI_API_KEY (Gemini/Groq/…) hoặc ANTHROPIC_API_KEY')
  const todo = await aiQueue(db)
  let done = 0
  for (const m of todo) {
    try {
      const row = await aiPredict(db, m)
      const { error } = await db.from('ai_predictions').insert(row)
      if (error) throw error
      done++
    } catch (e) {
      console.error('[ai]', m.id, (e as Error).message) // lỗi một trận không chặn các trận khác
    }
  }
  return done
}

// Tải trước ảnh + hồ sơ cho cầu thủ ghi nhiều bàn nhất chưa có hồ sơ (1 request/cầu thủ)
async function syncProfiles(db: Admin) {
  const { data: done } = await db.from('player_profiles').select('player_id')
  const skip = new Set((done ?? []).map((r) => r.player_id))
  const { data: top } = await db.from('players').select('id, name, date_of_birth')
    .not('date_of_birth', 'is', null).order('goals', { ascending: false }).limit(300)
  const todo = (top ?? []).filter((p) => !skip.has(p.id)).slice(0, Number(process.env.APIFOOTBALL_MAX_PER_RUN) || 5)
  for (const p of todo) await ensureProfile(p, false)
  return todo.length
}

// Gửi Web Push cho các thông báo mà trigger notify_match_change vừa tạo
async function pushPending(db: Admin) {
  const { data: pending } = await db.from('notifications').select('id, user_id, match_id, title, body').eq('pushed', false).limit(500)
  if (!pending?.length) return 0
  let sent = 0
  if (process.env.VAPID_PRIVATE_KEY && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    )
    const { data: subs } = await db.from('push_subscriptions').select('endpoint, user_id, subscription')
      .in('user_id', [...new Set(pending.map((n) => n.user_id))])
    await Promise.all(pending.flatMap((n) => (subs ?? []).filter((s) => s.user_id === n.user_id).map((s) =>
      webpush.sendNotification(s.subscription, JSON.stringify({ title: n.title, body: n.body, url: `/match/${n.match_id}` }))
        .then(() => sent++)
        .catch(async (e: { statusCode?: number }) => {
          // 404/410 = trình duyệt đã huỷ đăng ký → xoá; lỗi khác chỉ ghi log
          if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
          else console.error('[push]', s.endpoint, e)
        }),
    )))
  }
  await db.from('notifications').update({ pushed: true }).in('id', pending.map((n) => n.id))
  return sent
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  const params = new URL(req.url).searchParams
  const code = params.get('competition')
  if (code && !/^[A-Z0-9]{2,5}$/.test(code)) return new Response('Bad competition code', { status: 400 })

  try {
    const db = admin()
    // Xem thử hồ sơ gửi cho Claude (không gọi API, không tốn tiền)
    if (params.get('source') === 'ai' && params.get('dry')) {
      const [m] = await aiQueue(db)
      return new Response(m ? await buildDossier(db, m) : 'Không có trận nào chờ nhận định', { headers: { 'content-type': 'text/plain; charset=utf-8' } })
    }
    const synced = code ? await syncCompetition(db, code)
      : params.get('source') === 'tsdb' ? await syncTsdb(db)
      : params.get('source') === 'details' ? await syncDetails(db)
      : params.get('source') === 'profiles' ? await syncProfiles(db)
      : params.get('source') === 'ai' ? await syncAi(db)
      : params.get('source') === 'standings' ? await syncAllStandings(db)
      : await syncLive(db)
    const { error } = await db.rpc('refresh_predictions')
    if (error) throw new Error(`refresh_predictions: ${error.message}`)
    const pushed = await pushPending(db)
    return Response.json({ synced, pushed })
  } catch (e) {
    console.error('[sync]', e)
    return Response.json({ error: (e as Error).message }, { status: 502 })
  }
}
