// Chỉ chạy phía server: gọi API-Football + ghi DB bằng secret key.
import { createClient } from '@supabase/supabase-js'
import {
  pickProfile, searchTerm, toCareer, toSeasonStats,
  type ApifPlayerSeason, type ApifProfile, type CareerStint, type SeasonStat,
} from './apif'

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } })

export async function apif<T>(path: string): Promise<T[]> {
  const key = process.env.APIFOOTBALL_KEY
  if (!key) throw new Error('Chưa cấu hình APIFOOTBALL_KEY')
  const res = await fetch(`https://v3.football.api-sports.io${path}`, { headers: { 'x-apisports-key': key } })
  if (!res.ok) throw new Error(`API-Football ${path}: HTTP ${res.status}`)
  const r: { errors: Record<string, string> | string[]; response: T[] } = await res.json()
  const errors = Object.values(r.errors ?? {})
  if (errors.length) throw new Error(`API-Football: ${errors.join('; ')}`) // vd. hết quota, gói không có mùa giải này
  return r.response
}

// Gói Free chỉ mở thống kê mùa 2022–2024; gói trả phí đặt APIFOOTBALL_STATS_SEASON = mùa hiện tại
export const STATS_SEASON = Number(process.env.APIFOOTBALL_STATS_SEASON) || 2024

export type Profile = {
  player_id: number; apif_id: number | null; photo: string | null; height: string | null; weight: string | null
  birth_place: string | null; season: number | null; season_stats: SeasonStat[] | null; career: CareerStint[] | null
  profile_at: string; detail_at: string | null
}
const DAY = 864e5
const old = (iso: string | null, days: number) => !iso || Date.now() - Date.parse(iso) > days * DAY

// Lấy hồ sơ cầu thủ, tự tải từ API-Football khi chưa có / đã cũ.
// detail = true: thêm sự nghiệp + thống kê mùa (2 request) — chỉ khi có người mở trang cầu thủ.
export async function ensureProfile(p: { id: number; name: string; date_of_birth: string | null }, detail: boolean) {
  const db = admin()
  let row = (await db.from('player_profiles').select('*').eq('player_id', p.id).maybeSingle<Profile>()).data
  if (!process.env.APIFOOTBALL_KEY) return row
  try {
    // Hồ sơ cơ bản; không tìm thấy thì 30 ngày sau mới thử lại
    if (!row || (!row.apif_id && old(row.profile_at, 30))) {
      const term = searchTerm(p.name)
      const found = term ? pickProfile(await apif<ApifProfile>(`/players/profiles?search=${term}`), { name: p.name, dob: p.date_of_birth }) : undefined
      const basic = {
        player_id: p.id, apif_id: found?.player.id ?? null, photo: found?.player.photo ?? null,
        height: found?.player.height ?? null, weight: found?.player.weight ?? null,
        birth_place: [found?.player.birth.place, found?.player.birth.country].filter(Boolean).join(', ') || null,
        profile_at: new Date().toISOString(),
      }
      row = (await db.from('player_profiles').upsert(basic).select().single<Profile>()).data
    }
    if (detail && row?.apif_id && old(row.detail_at, 7)) {
      const [teams, season] = await Promise.all([
        apif<{ team: { name: string; logo: string }; seasons: number[] }>(`/players/teams?player=${row.apif_id}`),
        apif<ApifPlayerSeason>(`/players?id=${row.apif_id}&season=${STATS_SEASON}`),
      ])
      row = (await db.from('player_profiles').update({
        career: toCareer(teams), season: STATS_SEASON, season_stats: toSeasonStats(season), detail_at: new Date().toISOString(),
      }).eq('player_id', p.id).select().single<Profile>()).data
    }
  } catch (e) {
    console.error('[profile]', p.id, (e as Error).message) // hết quota… → dùng dữ liệu đã có
  }
  return row
}
