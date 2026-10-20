import type { Metadata } from 'next'
import { AccountPanel } from '@/components/account'

export const metadata: Metadata = { title: 'Tài khoản' }

export default function AccountPage() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,28rem)_1fr]">
      <AccountPanel />
      <aside className="border-t-2 border-frame pt-4 lg:border-l-2 lg:border-t-0 lg:pl-8 lg:pt-0">
        <h2 className="text-2xl">Vì sao nên có tài khoản</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-snug">
          <li>Đội yêu thích, bình chọn và thông báo đi theo bạn trên mọi thiết bị, không mất khi xoá dữ liệu trình duyệt.</li>
          <li>Những gì bạn đã theo dõi khi chưa đăng nhập được giữ lại khi tạo tài khoản hoặc đăng nhập.</li>
        </ul>
      </aside>
    </div>
  )
}
