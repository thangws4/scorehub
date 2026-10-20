'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { PushToggle } from '@/components/user'
import { supabase, vnDateTime } from '@/lib/supabase'

type Notification = { id: number; match_id: number; title: string; body: string; read: boolean; created_at: string }

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[] | null>(null)

  useEffect(() => {
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return setItems([])
      const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
      setItems(data ?? [])
      await supabase.from('notifications').update({ read: true }).eq('read', false)
    })()
  }, [])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Thông báo</h1>
      <PushToggle />
      {!items ? (
        <p className="text-zinc-500">Đang tải…</p>
      ) : items.length ? (
        <ul className="divide-y divide-white/5 rounded-xl border border-white/10 bg-zinc-900/60">
          {items.map((n) => (
            <li key={n.id}>
              <Link href={`/match/${n.match_id}`} className="block px-4 py-3 hover:bg-white/5">
                <p className="flex items-center gap-2 font-semibold">
                  {!n.read && <span className="size-2 rounded-full bg-amber-400" aria-label="Chưa đọc" />}
                  {n.title}
                </p>
                <p className="text-sm text-zinc-300">{n.body}</p>
                <p className="text-xs text-zinc-500">{vnDateTime(n.created_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-zinc-400">
          Chưa có thông báo. Hãy <Link href="/favorites" className="text-emerald-400">theo dõi đội bóng</Link> để nhận tin bàn thắng, giờ bóng lăn và kết quả.
        </p>
      )}
    </div>
  )
}
