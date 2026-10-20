import Link from 'next/link'
import { Suspense } from 'react'
import { Crest } from '@/components/ui'
import { COMPETITIONS, supabase, type Team } from '@/lib/supabase'

export const metadata = { title: 'Bảng xếp hạng' }

// football-data (gói miễn phí) có bảng xếp hạng các giải này; C2/C3 không có
const TABLES = COMPETITIONS.filter(([code]) => !['EL', 'UECL', 'VN'].includes(code))

type Row = {
  group_name: string; position: number; team_id: number; played: number; won: number; draw: number; lost: number
  goals_for: number; goals_against: number; points: number; team: Pick<Team, 'id' | 'name' | 'short_name' | 'crest'>
}

export default function StandingsPage({ searchParams }: PageProps<'/standings'>) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Bảng xếp hạng</h1>
      <Suspense fallback={<p className="text-zinc-500">Đang tải…</p>}>
        <Standings searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function Standings({ searchParams }: Pick<PageProps<'/standings'>, 'searchParams'>) {
  const sp = await searchParams
  const c = TABLES.some(([code]) => code === sp.c) ? (sp.c as string) : 'PL'
  const [{ data: rows, error }, { data: recent }] = await Promise.all([
    supabase.from('standings').select('*, team:teams(id, name, short_name, crest)')
      .eq('competition_code', c).order('group_name').order('position').returns<Row[]>(),
    supabase.from('matches').select('home_team_id, away_team_id, home_score, away_score')
      .eq('competition_code', c).eq('status', 'FINISHED').order('utc_date', { ascending: false }).limit(1000),
  ])
  if (error) throw error

  // Phong độ 5 trận gần nhất (cũ → mới)
  const form = (id: number) =>
    (recent ?? []).filter((m) => m.home_team_id === id || m.away_team_id === id).slice(0, 5).reverse().map((m) => {
      const [mine, theirs] = m.home_team_id === id ? [m.home_score, m.away_score] : [m.away_score, m.home_score]
      return mine > theirs ? 'T' : mine === theirs ? 'H' : 'B'
    })
  const groups = Object.entries(Object.groupBy(rows, (r) => r.group_name)) as [string, Row[]][]
  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1 text-sm ${active ? 'border-brand-400 bg-brand-400 text-navy-950 font-semibold' : 'border-white/15 text-zinc-300 hover:border-white/40'}`

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {TABLES.map(([code, label]) => <Link key={code} href={`/standings?c=${code}`} className={chip(c === code)}>{label}</Link>)}
      </div>
      {!rows.length && <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-zinc-500">Chưa có bảng xếp hạng (chạy đồng bộ giải này trước).</p>}
      {groups.map(([group, table]) => (
        <section key={group} className="overflow-hidden rounded-xl border border-white/10 bg-navy-900/60">
          {group && <h2 className="border-b border-white/10 px-4 py-2 text-sm font-semibold text-zinc-300">{group.replace('Group', 'Bảng')}</h2>}
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-zinc-400">
              <tr className="border-b border-white/10">
                <th className="w-8 py-2 pl-3 text-left">#</th>
                <th className="py-2 text-left">Đội</th>
                <th className="px-1 py-2" title="Số trận">Tr</th>
                <th className="hidden px-1 py-2 sm:table-cell" title="Thắng">T</th>
                <th className="hidden px-1 py-2 sm:table-cell" title="Hoà">H</th>
                <th className="hidden px-1 py-2 sm:table-cell" title="Bại">B</th>
                <th className="px-1 py-2" title="Hiệu số">HS</th>
                <th className="px-2 py-2" title="Điểm">Đ</th>
                <th className="hidden py-2 pr-3 md:table-cell">Phong độ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {table.map((r) => (
                <tr key={r.team_id} className="hover:bg-white/5">
                  <td className="py-2 pl-3 text-zinc-400">{r.position}</td>
                  <td className="py-2">
                    <Link href={`/team/${r.team_id}`} className="flex items-center gap-2 hover:underline">
                      <Crest src={r.team.crest} name={r.team.name} size={20} />
                      <span className="truncate">{r.team.short_name ?? r.team.name}</span>
                    </Link>
                  </td>
                  <td className="px-1 text-center">{r.played}</td>
                  <td className="hidden px-1 text-center sm:table-cell">{r.won}</td>
                  <td className="hidden px-1 text-center sm:table-cell">{r.draw}</td>
                  <td className="hidden px-1 text-center sm:table-cell">{r.lost}</td>
                  <td className="px-1 text-center text-zinc-300">{r.goals_for - r.goals_against > 0 ? '+' : ''}{r.goals_for - r.goals_against}</td>
                  <td className="px-2 text-center font-bold">{r.points}</td>
                  <td className="hidden pr-3 md:table-cell">
                    <span className="flex gap-1">
                      {form(r.team_id).map((f, i) => (
                        <span key={i} className={`grid size-5 place-items-center rounded text-[10px] font-bold ${f === 'T' ? 'bg-brand-500 text-navy-950' : f === 'H' ? 'bg-zinc-500' : 'bg-red-500'}`}>{f}</span>
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  )
}
