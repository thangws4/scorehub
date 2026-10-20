import Link from 'next/link'
import { Suspense } from 'react'
import { Avatar, Crest } from '@/components/ui'
import { tokens } from '@/lib/apif'
import { COMPETITIONS, supabase } from '@/lib/supabase'

export const metadata = { title: 'Tìm kiếm' }

type Hit = { kind: 'team' | 'player'; id: number; name: string; sub: string | null; image: string | null }
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <Suspense fallback={<p className="text-chalk-500">Đang tìm…</p>}>
      <Results searchParams={searchParams} />
    </Suspense>
  )
}

async function Results({ searchParams }: Pick<PageProps<'/search'>, 'searchParams'>) {
  const raw = (await searchParams).q
  const q = typeof raw === 'string' ? raw.trim().slice(0, 50) : ''
  const hits: Hit[] = q.length >= 2 ? ((await supabase.rpc('search_all', { q })).data ?? []) : []
  const comps = q.length >= 2 ? COMPETITIONS.filter(([code, label]) => fold(label).includes(fold(q)) || code.toLowerCase() === fold(q)) : []
  // Một CLB có thể có 2 bản ghi (football-data id dương, TheSportsDB id âm): gộp khi mọi từ khoá của tên ngắn
  // nằm trong tên dài ("Atlético Madrid" ⊂ "Club Atlético de Madrid"), giữ bản football-data
  const same = (a: string, b: string) => {
    const [x, y] = [tokens(a), tokens(b)].sort((p, q) => p.length - q.length)
    return x.length > 0 && x.every((t) => y.includes(t))
  }
  const teams = hits.filter((h) => h.kind === 'team').sort((a, b) => b.id - a.id)
    .filter((t, i, all) => !all.slice(0, i).some((u) => same(u.name, t.name)))
  const players = hits.filter((h) => h.kind === 'player')
  const none = q.length >= 2 && !hits.length && !comps.length

  return (
    <div className="space-y-6">
      <form className="flex gap-2 border-b-4 border-double border-frame pb-4" role="search">
        <input name="q" defaultValue={q} autoFocus placeholder="Tên đội, cầu thủ hoặc giải đấu" aria-label="Tìm kiếm"
          className="min-w-0 flex-1 border border-frame bg-panel px-3 py-2 text-lg" />
        <button className="border border-frame bg-chalk-100 px-5 font-semibold text-panel">Tìm</button>
      </form>
      {q.length < 2 && <p className="italic text-chalk-400">Gõ ít nhất 2 ký tự. Không cần gõ dấu: “atletico”, “odegaard” đều tìm được.</p>}
      {none && <p className="italic text-chalk-400">Không tìm thấy “{q}”. Thử tên ngắn hơn hoặc tên khác của đội, cầu thủ.</p>}

      <div className="grid gap-8 md:grid-cols-3">
        {comps.length > 0 && (
          <section>
            <h2 className="mb-1 border-b-2 border-frame text-2xl">Giải đấu</h2>
            <ul className="divide-y divide-frame/25">
              {comps.map(([code, label]) => (
                <li key={code}><Link href={code === 'VN' ? '/?c=VN' : `/competition/${code}`} className="block py-1.5 font-semibold hover:text-bulb">{label}</Link></li>
              ))}
            </ul>
          </section>
        )}
        {teams.length > 0 && (
          <section>
            <h2 className="mb-1 border-b-2 border-frame text-2xl">Đội</h2>
            <ul className="divide-y divide-frame/25">
              {teams.map((t) => (
                <li key={t.id}>
                  <Link href={`/team/${t.id}`} className="flex items-center gap-2 py-1.5 hover:text-bulb">
                    <Crest src={t.image} name={t.name} size={24} />
                    <span className="font-semibold">{t.name}</span>
                    {t.sub && <span className="truncate text-sm italic text-chalk-400">{t.sub}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {players.length > 0 && (
          <section>
            <h2 className="mb-1 border-b-2 border-frame text-2xl">Cầu thủ</h2>
            <ul className="divide-y divide-frame/25">
              {players.map((p) => (
                <li key={p.id}>
                  <Link href={`/player/${p.id}`} className="flex items-center gap-2 py-1.5 hover:text-bulb">
                    <Avatar src={p.image} name={p.name} size={28} />
                    <span className="font-semibold">{p.name}</span>
                    {p.sub && <span className="truncate text-sm italic text-chalk-400">{p.sub}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
