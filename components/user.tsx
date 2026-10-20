'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ensureUser, supabase } from '@/lib/supabase'

export function FavoriteButton({ teamId }: { teamId: number }) {
  const [fav, setFav] = useState<boolean | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setFav(false)
      const { count } = await supabase.from('favorites').select('*', { count: 'exact', head: true }).eq('team_id', teamId)
      setFav(!!count)
    })
  }, [teamId])

  async function toggle() {
    setError('')
    try {
      await ensureUser()
      const { error } = fav
        ? await supabase.from('favorites').delete().eq('team_id', teamId)
        : await supabase.from('favorites').insert({ team_id: teamId })
      if (error) throw error
      setFav(!fav)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        onClick={toggle}
        disabled={fav === null}
        aria-pressed={!!fav}
        className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition disabled:opacity-50 ${
          fav ? 'border-amber-400 bg-amber-400 text-zinc-950' : 'border-white/20 hover:border-amber-400 hover:text-amber-300'
        }`}
      >
        {fav ? '★ Đang theo dõi' : '☆ Theo dõi'}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  )
}

type Toast = { title: string; body: string; match_id: number }

// Chuông thông báo: đếm chưa đọc + toast khi trigger DB tạo thông báo mới (Realtime)
export function NotificationBell() {
  const [unread, setUnread] = useState(0)
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => {
    let started = false
    let channel: ReturnType<typeof supabase.channel> | undefined
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session || started) return
      started = true
      // Supabase khuyên không await client trong callback này → đẩy sang tick sau
      setTimeout(async () => {
        const { count } = await supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('read', false)
        setUnread(count ?? 0)
        channel = supabase
          .channel('my-notifications')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${session.user.id}` }, ({ new: n }) => {
            setUnread((c) => c + 1)
            setToast(n as Toast)
            setTimeout(() => setToast(null), 6000)
          })
          .subscribe()
      })
    })
    return () => {
      data.subscription.unsubscribe()
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  return (
    <>
      <Link href="/notifications" onClick={() => setUnread(0)} className="relative rounded-full p-2 hover:bg-white/10" aria-label={`Thông báo (${unread} chưa đọc)`}>
        <span aria-hidden>🔔</span>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </Link>
      {toast && (
        <Link href={`/match/${toast.match_id}`} role="status" className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-amber-400/40 bg-zinc-900 p-4 shadow-2xl">
          <p className="font-bold text-amber-300">{toast.title}</p>
          <p className="mt-1 text-sm">{toast.body}</p>
        </Link>
      )}
    </>
  )
}

// Web Push: nhận thông báo cả khi đã đóng tab (service worker public/sw.js)
export function PushToggle() {
  const [state, setState] = useState<'loading' | 'unsupported' | 'off' | 'on' | 'denied'>('loading')
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY

  useEffect(() => {
    if (!key || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setTimeout(() => setState('unsupported'))
      return
    }
    navigator.serviceWorker.getRegistration('/sw.js').then(async (reg) => {
      const sub = await reg?.pushManager.getSubscription()
      setState(Notification.permission === 'denied' ? 'denied' : sub ? 'on' : 'off')
    })
  }, [key])

  async function enable() {
    const userId = await ensureUser()
    if ((await Notification.requestPermission()) !== 'granted') return setState('denied')
    await navigator.serviceWorker.register('/sw.js')
    const reg = await navigator.serviceWorker.ready
    await (await reg.pushManager.getSubscription())?.unsubscribe() // bỏ đăng ký cũ có thể thuộc user ẩn danh khác
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    const { error } = await supabase.from('push_subscriptions').upsert({ endpoint: sub.endpoint, user_id: userId, subscription: sub.toJSON() })
    setState(error ? 'off' : 'on')
  }

  async function disable() {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
    if (sub) {
      await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      await sub.unsubscribe()
    }
    setState('off')
  }

  const text = {
    loading: '…',
    unsupported: 'Trình duyệt chưa hỗ trợ hoặc chưa cấu hình VAPID.',
    denied: 'Bạn đã chặn thông báo. Hãy cho phép trong cài đặt trình duyệt.',
    on: 'Đang bật thông báo đẩy cho đội bạn theo dõi.',
    off: 'Nhận thông báo bàn thắng, giờ bóng lăn, kết quả… kể cả khi đã đóng trang.',
  }[state]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-zinc-900/60 p-4">
      <p className="text-sm text-zinc-300">{text}</p>
      {(state === 'on' || state === 'off') && (
        <button
          onClick={state === 'on' ? disable : enable}
          className={`rounded-full px-4 py-1.5 text-sm font-semibold ${state === 'on' ? 'border border-white/20' : 'bg-emerald-500 text-zinc-950'}`}
        >
          {state === 'on' ? 'Tắt thông báo đẩy' : 'Bật thông báo đẩy'}
        </button>
      )}
    </div>
  )
}
