'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { requestAiPrediction } from '@/lib/ai-actions'
import { ensureUser, supabase } from '@/lib/supabase'

// Nút tạo nhận định AI cho trận chưa có; tạo xong tải lại phần server để hiện bản đã lưu
export function AiButton({ matchId }: { matchId: number }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState('')

  const run = () =>
    start(async () => {
      setError('')
      await ensureUser() // phiên ẩn danh, dùng để giới hạn số lần tạo mỗi ngày
      const { data } = await supabase.auth.getSession()
      const res = await requestAiPrediction(matchId, data.session?.access_token ?? '')
      if (res.ok) router.refresh()
      else setError(res.error)
    })

  return (
    <section className="border-2 border-dashed border-frame p-4">
      <h2 className="text-2xl">Nhận định AI</h2>
      <p className="mt-1 text-sm text-chalk-300">
        Trận này chưa có nhận định. AI sẽ đọc bảng xếp hạng, phong độ, đối đầu và tin tức để dự đoán tỉ số. Mỗi trận chỉ tạo một lần, mọi người cùng xem.
      </p>
      <button
        onClick={run}
        disabled={pending}
        aria-busy={pending}
        className="mt-3 w-full border-2 border-frame bg-chalk-100 px-4 py-2 font-semibold text-panel hover:bg-bulb disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? 'Đang phân tích… (khoảng 10–30 giây)' : 'Tạo nhận định AI'}
      </button>
      {error && <p className="mt-2 text-sm text-signal" role="alert">{error}</p>}
    </section>
  )
}
