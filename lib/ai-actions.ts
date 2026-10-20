'use server'

import { aiConfigured, aiPredict } from './ai-predict'
import { admin } from './apif-api'
import type { Match } from './supabase'

// Giới hạn chi phí: ai cũng bấm được nên chặn theo người và theo cả hệ thống (24 giờ gần nhất)
const USER_DAILY = Number(process.env.AI_USER_DAILY_LIMIT) || 5
const GLOBAL_DAILY = Number(process.env.AI_DAILY_LIMIT) || 200

type Result = { ok: true } | { ok: false; error: string }

// Người dùng bấm "Tạo nhận định AI": mỗi trận chỉ tạo một lần, ai xem sau cũng thấy bản đã lưu.
// accessToken: phiên ẩn danh của người bấm (để giới hạn số lần/ngày theo người)
export async function requestAiPrediction(matchId: number, accessToken: string): Promise<Result> {
  if (!Number.isInteger(matchId)) return { ok: false, error: 'Trận đấu không hợp lệ.' }
  if (!aiConfigured()) return { ok: false, error: 'Tính năng nhận định AI chưa được bật.' }
  const db = admin()
  const { data: auth } = await db.auth.getUser(accessToken)
  if (!auth.user) return { ok: false, error: 'Phiên làm việc đã hết hạn. Tải lại trang rồi thử lại.' }

  const [{ data: existing }, { data: det }] = await Promise.all([
    db.from('ai_predictions').select('home_goals, away_goals, p_home, p_draw, p_away, with_lineups').eq('match_id', matchId).maybeSingle(),
    db.from('match_details').select('lineups').eq('match_id', matchId).maybeSingle(),
  ])
  const withLineups = !!det?.lineups
  // Đã có bản dùng được: người khác vừa tạo, hoặc chưa có đội hình mới để làm lại
  if (existing && (existing.with_lineups || !withLineups)) return { ok: true }
  const { data: m } = await db.from('matches').select('*').eq('id', matchId).maybeSingle<Match>()
  if (!m) return { ok: false, error: 'Không tìm thấy trận đấu.' }
  if (m.status !== 'SCHEDULED' && m.status !== 'TIMED') return { ok: false, error: 'Chỉ tạo được nhận định trước giờ bóng lăn.' }

  const since = new Date(Date.now() - 864e5).toISOString()
  const [{ count: mine }, { count: all }] = await Promise.all([
    db.from('ai_predictions').select('*', { count: 'exact', head: true }).eq('created_by', auth.user.id).gte('created_at', since),
    db.from('ai_predictions').select('*', { count: 'exact', head: true }).gte('created_at', since),
  ])
  if ((mine ?? 0) >= USER_DAILY) return { ok: false, error: `Mỗi người tạo tối đa ${USER_DAILY} nhận định trong 24 giờ. Hãy thử lại sau.` }
  if ((all ?? 0) >= GLOBAL_DAILY) return { ok: false, error: 'Hôm nay đã hết lượt tạo nhận định. Hãy quay lại vào ngày mai.' }

  try {
    const row = { ...await aiPredict(db, m), created_by: auth.user.id, with_lineups: withLineups }
    // ponytail: hai người bấm cùng lúc thì cả hai cùng gọi AI (tốn gấp đôi một lần); bản ghi đầu tiên được giữ
    const { error } = existing
      // Làm lại theo đội hình: giữ tỉ số/xác suất bản trước để so sánh; chỉ ghi nếu chưa ai làm lại
      ? await db.from('ai_predictions').update({ ...row, created_at: new Date().toISOString(), previous: { home_goals: existing.home_goals, away_goals: existing.away_goals, p_home: existing.p_home, p_draw: existing.p_draw, p_away: existing.p_away } })
        .eq('match_id', matchId).eq('with_lineups', false)
      : await db.from('ai_predictions').upsert(row, { onConflict: 'match_id', ignoreDuplicates: true })
    if (error) throw error
    return { ok: true }
  } catch (e) {
    console.error('[ai]', matchId, (e as Error).message)
    return { ok: false, error: 'Chưa tạo được nhận định lúc này. Thử lại sau ít phút.' }
  }
}
