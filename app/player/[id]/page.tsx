import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { Crest, age, positionVi } from '@/components/ui'
import { supabase, type Player, type Team } from '@/lib/supabase'

export default function PlayerPage({ params }: PageProps<'/player/[id]'>) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Đang tải cầu thủ…</p>}>
      <PlayerDetail params={params} />
    </Suspense>
  )
}

async function PlayerDetail({ params }: Pick<PageProps<'/player/[id]'>, 'params'>) {
  const { id } = await params
  if (!/^\d+$/.test(id)) notFound()
  const { data: p } = await supabase
    .from('players')
    .select('*, team:teams(id, name, crest)')
    .eq('id', id)
    .maybeSingle<Player & { team: Pick<Team, 'id' | 'name' | 'crest'> | null }>()
  if (!p) notFound()
  await connection() // tuổi tính theo ngày hiện tại

  const facts = [
    ['Vị trí', `${positionVi(p.position)}${p.position ? ` (${p.position})` : ''}`],
    ['Ngày sinh', p.date_of_birth ? `${new Date(p.date_of_birth).toLocaleDateString('vi-VN')} (${age(p.date_of_birth)} tuổi)` : '—'],
    ['Quốc tịch', p.nationality ?? '—'],
  ]

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-brand-950/60 to-navy-900 p-6">
        <h1 className="text-3xl font-black">{p.name}</h1>
        {p.team && (
          <Link href={`/team/${p.team.id}`} className="mt-2 inline-flex items-center gap-2 text-zinc-300 hover:underline">
            <Crest src={p.team.crest} name={p.team.name} /> {p.team.name}
          </Link>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3 text-center">
          <div className="rounded-xl bg-white/5 p-4"><div className="text-3xl font-black text-amber-300">{p.goals}</div><div className="text-sm text-zinc-400">Bàn thắng</div></div>
          <div className="rounded-xl bg-white/5 p-4"><div className="text-3xl font-black text-sky-300">{p.assists}</div><div className="text-sm text-zinc-400">Kiến tạo</div></div>
        </div>
      </div>
      <dl className="divide-y divide-white/5 rounded-xl border border-white/10 bg-navy-900/60">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between px-4 py-3 text-sm">
            <dt className="text-zinc-400">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
