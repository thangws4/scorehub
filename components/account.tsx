'use client'

import type { AuthError, User } from '@supabase/supabase-js'
import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { mergeGuest } from '@/lib/account-actions'
import { supabase } from '@/lib/supabase'
import { Person } from './icons'

// Phiên hiện tại (undefined = đang tải). Người dùng ẩn danh coi như chưa đăng nhập.
function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true) // mở từ link "quên mật khẩu" trong email
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return { user, recovery, setRecovery }
}

const displayName = (u: User) => (u.user_metadata.name as string | undefined) || u.email!.split('@')[0]

export function AccountLink() {
  const { user } = useUser()
  const member = user && !user.is_anonymous
  return (
    <Link href="/account" className="flex items-center gap-1 rounded-full px-2 py-1 not-italic text-chalk-100 hover:text-bulb" aria-label={member ? `Tài khoản: ${displayName(user)}` : 'Đăng nhập'}>
      <Person className="text-xl" />
      <span className="hidden max-w-28 truncate sm:inline">{user === undefined ? '' : member ? displayName(user) : 'Đăng nhập'}</span>
    </Link>
  )
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email hoặc mật khẩu không đúng.',
  email_not_confirmed: 'Email chưa được xác nhận. Hãy mở link trong thư xác nhận rồi đăng nhập lại.',
  user_already_exists: 'Email này đã có tài khoản. Hãy chuyển sang Đăng nhập.',
  email_exists: 'Email này đã có tài khoản. Hãy chuyển sang Đăng nhập.',
  weak_password: 'Mật khẩu quá yếu. Dùng ít nhất 6 ký tự, nên có cả chữ và số.',
  same_password: 'Mật khẩu mới phải khác mật khẩu cũ.',
  over_email_send_rate_limit: 'Đã gửi quá nhiều email. Thử lại sau ít phút.',
  over_request_rate_limit: 'Thao tác quá nhanh. Thử lại sau ít phút.',
}
const explain = (e: AuthError) => MESSAGES[e.code ?? ''] ?? e.message

type Mode = 'login' | 'signup' | 'forgot'
const TABS: [Mode, string][] = [['login', 'Đăng nhập'], ['signup', 'Đăng ký']]

const input = 'mt-1 w-full border-2 border-frame bg-transparent px-3 py-2 not-italic focus:border-bulb focus:outline-none'
const button = 'w-full border-2 border-frame bg-chalk-100 px-4 py-2 font-semibold text-panel hover:bg-bulb disabled:cursor-wait disabled:opacity-70'

export function AccountPanel() {
  const { user, recovery, setRecovery } = useUser()
  const [mode, setMode] = useState<Mode>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Chạy một thao tác: khoá nút, hiện lỗi/thông báo
  const run = (fn: (f: FormData) => Promise<string | void>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true); setError(''); setNotice('')
    try {
      const msg = await fn(data)
      if (msg) setNotice(msg)
    } catch (err) {
      setError(err instanceof Error && 'code' in err ? explain(err as AuthError) : (err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const redirectTo = () => `${location.origin}/account`

  const login = run(async (f) => {
    const { data: { session: guest } } = await supabase.auth.getSession()
    const { data, error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) })
    if (error) throw error
    // Đội yêu thích, bình chọn… làm lúc chưa đăng nhập được chuyển sang tài khoản
    if (guest?.user.is_anonymous) await mergeGuest(guest.access_token, data.session.access_token).catch(() => {})
  })

  const signup = run(async (f) => {
    const email = String(f.get('email')), password = String(f.get('password')), name = String(f.get('name')).trim()
    if (password !== f.get('confirm')) throw new Error('Hai lần nhập mật khẩu không khớp.')
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.user.is_anonymous) {
      // Nâng phiên ẩn danh thành tài khoản: giữ nguyên id nên giữ luôn đội yêu thích, bình chọn, thông báo
      const { data, error } = await supabase.auth.updateUser({ email, password, data: { name } }, { emailRedirectTo: redirectTo() })
      if (!error) return data.user.email ? 'Đã tạo tài khoản. Dữ liệu bạn có từ trước được giữ nguyên.' : `Đã gửi thư xác nhận tới ${email}. Mở link trong thư để hoàn tất.`
      if (error.code === 'email_exists' || error.code === 'user_already_exists') throw error
      // máy chủ không cho nâng cấp trực tiếp (vd. bắt xác nhận email trước) → tạo tài khoản mới
    }
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: redirectTo() } })
    if (error) throw error
    if (!data.session) return `Đã gửi thư xác nhận tới ${email}. Mở link trong thư rồi đăng nhập.`
    if (session?.user.is_anonymous) await mergeGuest(session.access_token, data.session.access_token).catch(() => {})
  })

  const forgot = run(async (f) => {
    const email = String(f.get('email'))
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() })
    if (error) throw error
    return `Nếu ${email} đã đăng ký, thư đặt lại mật khẩu sẽ tới trong ít phút.`
  })

  const changePassword = run(async (f) => {
    if (f.get('password') !== f.get('confirm')) throw new Error('Hai lần nhập mật khẩu không khớp.')
    const { error } = await supabase.auth.updateUser({ password: String(f.get('password')) })
    if (error) throw error
    setRecovery(false)
    return 'Đã đổi mật khẩu.'
  })

  const rename = run(async (f) => {
    const { error } = await supabase.auth.updateUser({ data: { name: String(f.get('name')).trim() } })
    if (error) throw error
    return 'Đã lưu tên hiển thị.'
  })

  const status = (
    <>
      {error && <p className="text-sm text-signal" role="alert">{error}</p>}
      {notice && <p className="text-sm font-semibold" role="status">{notice}</p>}
    </>
  )

  if (user === undefined) return <p className="text-chalk-500">Đang tải…</p>

  if (user && !user.is_anonymous) {
    return (
      <section className="space-y-5">
        <div className="border-b-2 border-frame pb-3">
          <h1 className="text-4xl">{displayName(user)}</h1>
          <p className="italic text-chalk-400">{user.email}, tham gia từ {new Date(user.created_at).toLocaleDateString('vi-VN')}</p>
        </div>
        {status}
        {recovery && <p className="border-2 border-dashed border-bulb p-3 text-sm">Bạn vừa mở link đặt lại mật khẩu. Hãy nhập mật khẩu mới bên dưới.</p>}
        <form onSubmit={rename} className="space-y-2">
          <label className="block text-sm italic text-chalk-400">Tên hiển thị
            <input name="name" defaultValue={user.user_metadata.name ?? ''} maxLength={40} required className={input} />
          </label>
          <button disabled={busy} className={button}>Lưu tên</button>
        </form>
        <form onSubmit={changePassword} className="space-y-2">
          <h2 className="text-2xl">Đổi mật khẩu</h2>
          <label className="block text-sm italic text-chalk-400">Mật khẩu mới
            <input name="password" type="password" autoComplete="new-password" minLength={6} required className={input} />
          </label>
          <label className="block text-sm italic text-chalk-400">Nhập lại mật khẩu mới
            <input name="confirm" type="password" autoComplete="new-password" minLength={6} required className={input} />
          </label>
          <button disabled={busy} className={button}>Đổi mật khẩu</button>
        </form>
        <button onClick={() => supabase.auth.signOut()} className="w-full border-2 border-frame px-4 py-2 font-semibold hover:border-signal hover:text-signal">
          Đăng xuất
        </button>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div role="tablist" className="flex border-b-2 border-frame">
        {TABS.map(([m, label]) => (
          <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(''); setNotice('') }}
            className={`flex-1 py-2 font-display text-2xl ${mode === m ? 'border-b-4 border-bulb' : 'text-chalk-400 hover:text-chalk-100'}`}>
            {label}
          </button>
        ))}
      </div>
      {status}

      {mode === 'login' && (
        <form onSubmit={login} className="space-y-3">
          <label className="block text-sm italic text-chalk-400">Email
            <input name="email" type="email" autoComplete="email" required className={input} />
          </label>
          <label className="block text-sm italic text-chalk-400">Mật khẩu
            <input name="password" type="password" autoComplete="current-password" required className={input} />
          </label>
          <button disabled={busy} className={button}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
          <button type="button" onClick={() => setMode('forgot')} className="text-sm italic underline hover:text-bulb">Quên mật khẩu?</button>
        </form>
      )}

      {mode === 'signup' && (
        <form onSubmit={signup} className="space-y-3">
          <label className="block text-sm italic text-chalk-400">Tên hiển thị
            <input name="name" autoComplete="nickname" maxLength={40} required className={input} />
          </label>
          <label className="block text-sm italic text-chalk-400">Email
            <input name="email" type="email" autoComplete="email" required className={input} />
          </label>
          <label className="block text-sm italic text-chalk-400">Mật khẩu (ít nhất 6 ký tự)
            <input name="password" type="password" autoComplete="new-password" minLength={6} required className={input} />
          </label>
          <label className="block text-sm italic text-chalk-400">Nhập lại mật khẩu
            <input name="confirm" type="password" autoComplete="new-password" minLength={6} required className={input} />
          </label>
          <button disabled={busy} className={button}>{busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}</button>
        </form>
      )}

      {mode === 'forgot' && (
        <form onSubmit={forgot} className="space-y-3">
          <p className="text-sm">Nhập email đã đăng ký, ScoreHub sẽ gửi link để đặt mật khẩu mới.</p>
          <label className="block text-sm italic text-chalk-400">Email
            <input name="email" type="email" autoComplete="email" required className={input} />
          </label>
          <button disabled={busy} className={button}>Gửi link đặt lại mật khẩu</button>
          <button type="button" onClick={() => setMode('login')} className="text-sm italic underline hover:text-bulb">Quay lại đăng nhập</button>
        </form>
      )}
    </section>
  )
}
