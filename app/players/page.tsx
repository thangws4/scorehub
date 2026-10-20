import Link from 'next/link'
import { Suspense } from 'react'
import { Avatar, Crest, positionVi } from '@/components/ui'
import { supabase, type Player, type Team } from '@/lib/supabase'

export default function PlayersPage({ searchParams }: PageProps<'/players'>) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Cầu thủ</h1>
      <Suspense fallback={<p className="text-chalk-500">Đang tải…</p>}>
        <Players searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Players({ searchParams }: Pick<PageProps<'/players'>, 'searchParams'>) {
  const sp = await searchParams
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 50) : ''
  let query = supabase.from('players').select('*, team:teams(id, short_name, crest), profile:player_profiles(photo)')
  query = q ? query.ilike('name', `%${q}%`).order('name') : query.order('goals', { ascending: false }).order('assists', { ascending: false })
  const { data, error } = await query.limit(50).returns<(Player & { team: Pick<Team, 'id' | 'short_name' | 'crest'> | null; profile: { photo: string | null } | null })[]>()
  if (error) throw error

  return (
    <>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Tìm cầu thủ…" className="flex-1 rounded-lg border border-frame/40 bg-panel px-3 py-2" aria-label="Tên cầu thủ" />
        <button className="rounded-lg bg-turf-500 px-4 font-semibold text-panel">Tìm</button>
      </form>
      <h2 className="text-sm font-semibold text-chalk-400">{q ? `Kết quả cho “${q}”` : 'Vua phá lưới'}</h2>
      <div className="overflow-hidden rounded-xl border border-frame bg-panel/60">
        <table className="w-full text-sm">
          <thead className="text-left text-chalk-400">
            <tr className="border-b border-frame">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Cầu thủ</th>
              <th className="hidden px-3 py-2 sm:table-cell">Vị trí</th>
              <th className="px-3 py-2 text-right">Bàn</th>
              <th className="px-3 py-2 text-right">Kiến tạo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-frame/25">
            {data.map((p, i) => (
              <tr key={p.id} className="hover:bg-panel-hi">
                <td className="px-3 py-2 text-chalk-500">{i + 1}</td>
                <td className="px-3 py-2">
                  <Link href={`/player/${p.id}`} className="flex items-center gap-2 hover:underline">
                    <Avatar src={p.profile?.photo} name={p.name} size={32} />
                    {p.team && <Crest src={p.team.crest} name={p.team.short_name ?? ''} size={18} />}
                    <span>{p.name}</span>
                  </Link>
                </td>
                <td className="hidden px-3 py-2 text-chalk-400 sm:table-cell">{positionVi(p.position)}</td>
                <td className="px-3 py-2 text-right font-bold tabular-nums">{p.goals}</td>
                <td className="px-3 py-2 text-right tabular-nums text-chalk-300">{p.assists}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!data.length && <p className="p-6 text-center text-chalk-500">Không tìm thấy cầu thủ.</p>}
      </div>
    </>
  )
}
