'use server'

import { admin } from './apif-api'

// Đăng nhập vào tài khoản có sẵn khi đang dùng phiên ẩn danh: chuyển dữ liệu của phiên ẩn danh sang tài khoản,
// rồi xoá user ẩn danh (thông báo cũ của nó bị xoá theo).
// Cần token của cả hai phiên để chứng minh người gọi sở hữu cả hai.
export async function mergeGuest(guestToken: string, userToken: string) {
  const db = admin()
  const [{ data: g }, { data: u }] = await Promise.all([db.auth.getUser(guestToken), db.auth.getUser(userToken)])
  const guest = g.user, user = u.user
  if (!guest?.is_anonymous || !user || user.is_anonymous || guest.id === user.id) return

  const [{ data: favs }, { data: votes }] = await Promise.all([
    db.from('favorites').select('team_id, created_at').eq('user_id', guest.id),
    db.from('match_votes').select('match_id, choice, created_at').eq('user_id', guest.id),
  ])
  // Trùng thì giữ dữ liệu sẵn có của tài khoản
  await Promise.all([
    favs?.length && db.from('favorites').upsert(favs.map((f) => ({ ...f, user_id: user.id })), { ignoreDuplicates: true }),
    votes?.length && db.from('match_votes').upsert(votes.map((v) => ({ ...v, user_id: user.id })), { ignoreDuplicates: true }),
    db.from('push_subscriptions').update({ user_id: user.id }).eq('user_id', guest.id),
    db.from('ai_predictions').update({ created_by: user.id }).eq('created_by', guest.id),
  ])
  await db.auth.admin.deleteUser(guest.id)
}
