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

export const LIVE = ['IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT', 'LIVE']

// Đội tuyển Việt Nam trên TheSportsDB (id 140161, lưu âm — xem app/api/sync/route.ts)
export const VIETNAM_ID = -140161

export const COMPETITIONS: [code: string, label: string][] = [
  ['CL', 'C1'],
  ['EL', 'C2'],
  ['UECL', 'C3'],
  ['WC', 'World Cup'],
  ['PL', 'Ngoại hạng Anh'],
  ['PD', 'La Liga'],
  ['SA', 'Serie A'],
  ['BL1', 'Bundesliga'],
  ['FL1', 'Ligue 1'],
  ['VN', 'ĐT Việt Nam'],
]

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
