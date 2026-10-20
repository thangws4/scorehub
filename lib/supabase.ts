import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
)

export type Match = {
  id: number
  competition: string
  competition_code: string
  utc_date: string
  status: string
  home_team_id: number
  away_team_id: number
  home_team: string
  away_team: string
  home_crest: string | null
  away_crest: string | null
  home_score: number | null
  away_score: number | null
  xg_home: number | null
  xg_away: number | null
  matchday: number | null
  referee?: string | null
  apif_id?: number | null // id API-Football; 0 = đã tra nhưng không thấy
  ai?: { home_goals: number; away_goals: number } | null // nhúng từ ai_predictions khi trang có select
}

export type Team = {
  id: number
  name: string
  short_name: string | null
  crest: string | null
  venue: string | null
  founded: number | null
  coach: string | null
  website: string | null
}

export type Player = {
  id: number
  team_id: number | null
  name: string
  position: string | null
  date_of_birth: string | null
  nationality: string | null
  goals: number
  assists: number
}

// Cột nhúng tỉ số AI cho danh sách trận
export const MATCH_COLS = '*, ai:ai_predictions(home_goals, away_goals)'

export const LIVE = ['IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT', 'LIVE']

// Đội tuyển Việt Nam trên TheSportsDB (id 140161, lưu âm — xem app/api/sync/route.ts)
export const VIETNAM_ID = -140161

// Tên chính thức + khu vực (để nhóm trong bộ chọn giải)
export const COMPETITIONS: [code: string, label: string, region: string][] = [
  ['CL', 'UEFA Champions League', 'Cúp châu Âu'],
  ['EL', 'UEFA Europa League', 'Cúp châu Âu'],
  ['UECL', 'UEFA Conference League', 'Cúp châu Âu'],
  ['PL', 'Premier League', 'Anh'],
  ['FAC', 'FA Cup', 'Anh'],
  ['EFL', 'Carabao Cup', 'Anh'],
  ['CS', 'Community Shield', 'Anh'],
  ['PD', 'LaLiga', 'Tây Ban Nha'],
  ['CDR', 'Copa del Rey', 'Tây Ban Nha'],
  ['SCE', 'Supercopa de España', 'Tây Ban Nha'],
  ['SA', 'Serie A', 'Ý'],
  ['BL1', 'Bundesliga', 'Đức'],
  ['FL1', 'Ligue 1', 'Pháp'],
  ['MLS', 'Major League Soccer', 'Giải khác'],
  ['SPL', 'Saudi Pro League', 'Giải khác'],
  ['WC', 'FIFA World Cup', 'Đội tuyển quốc gia'],
  ['VN', 'Đội tuyển Việt Nam', 'Đội tuyển quốc gia'],
]
export const competitionLabel = (code: string) => COMPETITIONS.find(([c]) => c === code)?.[1]

// Chỉ các giải đang diễn ra (có trận gần đây hoặc sắp tới) — xem hàm SQL active_competitions
export async function activeCompetitions() {
  const { data } = await supabase.rpc('active_competitions')
  const active = new Set((data ?? []) as string[])
  return COMPETITIONS.filter(([c]) => active.has(c))
}

// Người dùng ẩn danh: tạo khi cần (bấm theo dõi / bật thông báo), lưu phiên trong trình duyệt
export async function ensureUser() {
  const { data } = await supabase.auth.getSession()
  if (data.session) return data.session.user.id
  const { data: signed, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return signed.user!.id
}

const TZ = 'Asia/Ho_Chi_Minh'
export const vnDay = (d: Date | string) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ })
export const vnTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
export const vnDateTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })
