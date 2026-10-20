// Nhận định trước trận bằng Claude. Chỉ chạy phía server (route đồng bộ).
import Anthropic from '@anthropic-ai/sdk'
import { tokens } from './apif'
import type { admin } from './apif-api'
import { getNews } from './feeds'
import { normalize, predict, type AiRaw } from './predict'
import { competitionLabel, vnDateTime, type Match } from './supabase'

type Admin = ReturnType<typeof admin>

// Mặc định Claude Haiku 5.5 cho rẻ (~$0,0013/trận); đặt PREDICT_MODEL=claude-opus-5-5 nếu muốn nhận định sâu hơn
export const PREDICT_MODEL = process.env.PREDICT_MODEL || 'claude-haiku-5-5'
// Server-side fallback "default" chỉ nhận các model này
const FALLBACK_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-opus-5', 'claude-fable-5-1']

const SCHEMA = {
  type: 'object',
  properties: {
    home_goals: { type: 'integer', description: 'Số bàn dự đoán của đội chủ nhà' },
    away_goals: { type: 'integer', description: 'Số bàn dự đoán của đội khách' },
    p_home: { type: 'integer', description: 'Xác suất đội chủ nhà thắng, phần trăm 0-100' },
    p_draw: { type: 'integer', description: 'Xác suất hoà, phần trăm 0-100' },
    p_away: { type: 'integer', description: 'Xác suất đội khách thắng, phần trăm 0-100' },
    p_btts: { type: 'integer', description: 'Xác suất cả hai đội cùng ghi bàn, phần trăm 0-100' },
    p_over25: { type: 'integer', description: 'Xác suất trận đấu có từ 3 bàn trở lên, phần trăm 0-100' },
    confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
    key_factors: { type: 'array', items: { type: 'string' }, description: '3 đến 5 yếu tố then chốt, mỗi yếu tố một câu ngắn có số liệu cụ thể' },
    preview: { type: 'string', description: 'Đoạn nhận định 80-120 từ' },
  },
  required: ['home_goals', 'away_goals', 'p_home', 'p_draw', 'p_away', 'p_btts', 'p_over25', 'confidence', 'key_factors', 'preview'],
  additionalProperties: false,
}

const SYSTEM = `Bạn là chuyên gia phân tích của chuyên mục nhận định trước trận trên một nhật báo bóng đá Việt Nam. Với mỗi trận, bạn nhận một hồ sơ số liệu và đưa ra dự đoán đã được hiệu chỉnh kỹ.

Cách dự đoán:
- Bóng đá ít bàn và nhiều bất ngờ: tỉ lệ hoà ở các giải lớn thường khoảng 22-28%, đội mạnh hơn hẳn hiếm khi vượt 75% khả năng thắng. Xác suất cần phản ánh đúng mức độ không chắc chắn.
- Hồ sơ có kết quả của một mô hình thống kê Poisson (số bàn kỳ vọng và xác suất). Dùng nó làm mốc, rồi điều chỉnh dựa trên phong độ, vị trí trên bảng xếp hạng, thành tích sân nhà/sân khách, đối đầu và tin tức. Nói rõ trong phần yếu tố khi bạn lệch đáng kể so với mô hình và vì sao.
- Tỉ số dự đoán phải là kết quả khả dĩ nhất và nhất quán với các xác suất bạn đưa ra.
- Độ tin cậy "high" chỉ khi nhiều nguồn số liệu cùng chỉ về một hướng; ít dữ liệu (đầu mùa, giải cúp) thì để "low".

- Mẫu nhỏ (1-3 trận ở một giải cúp) dễ đánh lừa cả mô hình thống kê. Khi chênh lệch đẳng cấp giữa hai CLB hoặc hai nền bóng đá là rõ ràng (ví dụ một đội đá ở 5 giải hàng đầu châu Âu, đội kia không), hãy để điều đó nặng ký hơn vài trận cúp gần đây.

Nguồn thông tin: số liệu cụ thể chỉ lấy từ hồ sơ. Bạn được dùng hiểu biết chung, ổn định về đẳng cấp CLB và giải đấu, nhưng không khẳng định chấn thương, đội hình, chuyển nhượng hay sự kiện không có trong hồ sơ. Tiêu đề tin tức có thể cũ hoặc không liên quan; chỉ dùng khi rõ ràng nói về một trong hai đội.

Văn phong: tiếng Việt tự nhiên, giọng bình luận của tờ báo (ngôi thứ ba, không xưng "tôi"), gọi tên đội đúng như trong hồ sơ. Mỗi yếu tố then chốt là một câu ngắn có con số cụ thể lấy từ hồ sơ; khi nói thứ hạng thì ghi đúng số (hạng 31/36), đừng diễn đạt thành "bét bảng" nếu không đúng.`

// ---- Hồ sơ số liệu cho một trận (toàn bộ từ DB, không tốn quota API bóng đá) ----
type Played = Pick<Match, 'utc_date' | 'competition_code' | 'home_team_id' | 'away_team_id' | 'home_team' | 'away_team' | 'home_score' | 'away_score'>
const dm = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })

function formLine(m: Played, teamId: number) {
  const home = m.home_team_id === teamId
  const [mine, theirs] = home ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!]
  const res = mine > theirs ? 'Thắng' : mine === theirs ? 'Hoà' : 'Thua'
  return `${dm(m.utc_date)} ${competitionLabel(m.competition_code) ?? m.competition_code}: ${m.home_team} ${m.home_score}-${m.away_score} ${m.away_team} (${home ? 'sân nhà' : 'sân khách'}, ${res})`
}

function record(ms: Played[], teamId: number, venue: 'home' | 'away') {
  const games = ms.filter((m) => (venue === 'home' ? m.home_team_id : m.away_team_id) === teamId)
  let w = 0, d = 0, l = 0, gf = 0, ga = 0
  for (const m of games) {
    const [f, a] = venue === 'home' ? [m.home_score!, m.away_score!] : [m.away_score!, m.home_score!]
    gf += f; ga += a
    if (f > a) w++; else if (f === a) d++; else l++
  }
  return games.length ? `${games.length} trận: ${w} thắng, ${d} hoà, ${l} thua, ghi ${gf}, thủng ${ga}` : 'chưa có trận'
}

export async function buildDossier(db: Admin, m: Match) {
  const ids = [m.home_team_id, m.away_team_id]
  const cols = 'utc_date, competition_code, home_team_id, away_team_id, home_team, away_team, home_score, away_score'
  const finished = (q: ReturnType<ReturnType<Admin['from']>['select']>) => q.eq('status', 'FINISHED').not('home_score', 'is', null)
  const [teams, table, homeRecent, awayRecent, season, h2h, scorers, votes, news] = await Promise.all([
    db.from('teams').select('id, name, venue').in('id', ids),
    // mọi giải của hai đội (kể cả giải quốc nội) để thấy chênh lệch đẳng cấp
    db.from('standings').select('competition_code, team_id, group_name, position, played, won, draw, lost, goals_for, goals_against, points').in('team_id', ids),
    finished(db.from('matches').select(cols)).or(`home_team_id.eq.${m.home_team_id},away_team_id.eq.${m.home_team_id}`).order('utc_date', { ascending: false }).limit(6),
    finished(db.from('matches').select(cols)).or(`home_team_id.eq.${m.away_team_id},away_team_id.eq.${m.away_team_id}`).order('utc_date', { ascending: false }).limit(6),
    finished(db.from('matches').select(cols)).eq('competition_code', m.competition_code)
      .or(`home_team_id.in.(${ids}),away_team_id.in.(${ids})`).order('utc_date', { ascending: false }).limit(60),
    finished(db.from('matches').select(cols))
      .or(`and(home_team_id.eq.${ids[0]},away_team_id.eq.${ids[1]}),and(home_team_id.eq.${ids[1]},away_team_id.eq.${ids[0]})`)
      .order('utc_date', { ascending: false }).limit(5),
    db.from('players').select('name, team_id, goals, assists').in('team_id', ids).gt('goals', 0).order('goals', { ascending: false }).limit(10),
    db.rpc('vote_counts', { mid: m.id }),
    getNews().catch(() => []),
  ])
  const name = (id: number) => (id === m.home_team_id ? m.home_team : m.away_team)
  const venue = teams.data?.find((t) => t.id === m.home_team_id)?.venue
  const lines: string[] = [
    `# Trận đấu`,
    `${competitionLabel(m.competition_code) ?? m.competition}${m.matchday ? `, vòng ${m.matchday}` : ''}: ${m.home_team} (chủ nhà) gặp ${m.away_team} (khách)`,
    `Giờ bóng lăn: ${vnDateTime(m.utc_date)} (giờ Việt Nam)${venue ? `, sân ${venue}` : ''}`,
  ]

  // Số đội mỗi giải (để ghi hạng X/N)
  const comps = [...new Set((table.data ?? []).map((r) => r.competition_code))]
  const { data: sizes } = comps.length ? await db.from('standings').select('competition_code').in('competition_code', comps) : { data: [] }
  const size = (c: string) => (sizes ?? []).filter((r) => r.competition_code === c).length
  const DOMESTIC = ['PL', 'PD', 'SA', 'BL1', 'FL1']
  lines.push('', '# Bảng xếp hạng (mọi giải ScoreHub theo dõi)')
  for (const id of ids) {
    const rows = (table.data ?? []).filter((r) => r.team_id === id)
    for (const s of rows) {
      const comp = competitionLabel(s.competition_code) ?? s.competition_code
      lines.push(`${name(id)} ở ${comp}: hạng ${s.position}/${size(s.competition_code)}${s.group_name ? ` (${s.group_name})` : ''}, ${s.played} trận, ${s.won}-${s.draw}-${s.lost}, hiệu số ${s.goals_for}-${s.goals_against}, ${s.points} điểm`)
    }
    if (!rows.some((r) => DOMESTIC.includes(r.competition_code)))
      lines.push(`${name(id)}: không đá ở 5 giải VĐQG hàng đầu châu Âu mà ScoreHub theo dõi (Premier League, LaLiga, Serie A, Bundesliga, Ligue 1)`)
  }

  const comp = (season.data ?? []) as Played[]
  lines.push('', '# Thành tích trong giải mùa này',
    `${m.home_team} khi đá sân nhà: ${record(comp, m.home_team_id, 'home')}`,
    `${m.away_team} khi đá sân khách: ${record(comp, m.away_team_id, 'away')}`)

  for (const [id, recent] of [[m.home_team_id, homeRecent], [m.away_team_id, awayRecent]] as const) {
    lines.push('', `# 6 trận gần nhất của ${name(id)} (mọi giải, mới nhất trước)`)
    lines.push(...((recent.data ?? []) as Played[]).map((x) => formLine(x, id)))
    if (!recent.data?.length) lines.push('Chưa có dữ liệu')
  }

  lines.push('', '# Đối đầu gần đây')
  lines.push(...((h2h.data ?? []) as Played[]).map((x) => `${dm(x.utc_date)}: ${x.home_team} ${x.home_score}-${x.away_score} ${x.away_team}`))
  if (!h2h.data?.length) lines.push('Chưa có trận đối đầu trong dữ liệu')

  lines.push('', '# Cầu thủ ghi bàn nhiều nhất (mùa này)')
  for (const id of ids) {
    const top = (scorers.data ?? []).filter((p) => p.team_id === id).slice(0, 3)
    lines.push(`${name(id)}: ${top.length ? top.map((p) => `${p.name} ${p.goals} bàn, ${p.assists} kiến tạo`).join('; ') : 'không có dữ liệu'}`)
  }

  if (m.xg_home !== null && m.xg_away !== null) {
    const p = predict(m.xg_home, m.xg_away)
    const pc = (x: number) => `${Math.round(x * 100)}%`
    lines.push('', '# Mô hình thống kê Poisson (mốc tham chiếu)',
      `Số bàn kỳ vọng: ${m.home_team} ${m.xg_home.toFixed(2)}, ${m.away_team} ${m.xg_away.toFixed(2)}`,
      `Xác suất: chủ nhà thắng ${pc(p.home)}, hoà ${pc(p.draw)}, khách thắng ${pc(p.away)}`,
      `Tỉ số khả dĩ: ${p.top.map((s) => `${s.home}-${s.away} (${pc(s.p)})`).join(', ')}`)
  }

  const v = Object.fromEntries(((votes.data ?? []) as { choice: string; n: number }[]).map((r) => [r.choice, Number(r.n)]))
  const total = (v.H ?? 0) + (v.D ?? 0) + (v.A ?? 0)
  if (total >= 5) lines.push('', `# Bình chọn của bạn đọc (${total} phiếu)`, `Chủ nhà thắng ${v.H ?? 0}, hoà ${v.D ?? 0}, khách thắng ${v.A ?? 0}`)

  // Tin tức: tiêu đề nhắc tới một trong hai đội (so theo từ khoá tên đội)
  const keys = ids.map((id) => tokens(name(id)).filter((t) => t.length >= 4))
  const related = news.filter((n) => keys.some((k) => k.length && k.every((t) => tokens(n.title).includes(t)))).slice(0, 6)
  if (related.length) {
    lines.push('', '# Tin tức gần đây có nhắc tới hai đội (có thể cũ hoặc không liên quan trận này)')
    lines.push(...related.map((n) => `- ${n.date ? dm(n.date) + ' ' : ''}${n.source}: ${n.title}. ${n.summary.slice(0, 200)}`))
  }
  return lines.join('\n')
}

// ---- Nhà cung cấp OpenAI-compatible (Google Gemini, Groq, OpenRouter…) ----
// Mặc định Google Gemini (gói miễn phí dùng được các model Flash); đổi AI_BASE_URL + AI_MODEL để dùng hãng khác
export const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/$/, '')
export const AI_MODEL = process.env.AI_MODEL || 'gemini-3.8-flash'
export const aiConfigured = () => !!(process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY)

// Model đôi khi bọc JSON trong ```json … ``` → bóc ra trước khi parse
export const parseJson = (s: string) => JSON.parse(s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as AiRaw

async function callOpenAICompatible(prompt: string) {
  const call = (responseFormat: object, extra = '') =>
    fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'system', content: SYSTEM + extra }, { role: 'user', content: prompt }],
        response_format: responseFormat,
      }),
    })
  // JSON theo schema; hãng/model nào không hỗ trợ (4xx) thì lùi về JSON thường + mô tả khoá trong prompt
  let res = await call({ type: 'json_schema', json_schema: { name: 'match_prediction', strict: true, schema: SCHEMA } })
  if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
    res = await call({ type: 'json_object' }, `\n\nTrả về đúng một object JSON với các khoá: ${Object.entries(SCHEMA.properties).map(([k, v]) => `${k} (${'description' in v ? v.description : v.type})`).join('; ')}. confidence là một trong "low", "medium", "high".`)
  }
  if (!res.ok) throw new Error(`${AI_MODEL}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  const data = await res.json() as { model?: string; choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
  const choice = data.choices?.[0]
  if (!choice?.message?.content) throw new Error(`${AI_MODEL}: không có nội dung (${choice?.finish_reason ?? 'không rõ'})`)
  if (choice.finish_reason === 'length') throw new Error(`${AI_MODEL}: câu trả lời bị cắt do giới hạn độ dài`)
  console.log('[ai]', data.model ?? AI_MODEL, `in ${data.usage?.prompt_tokens ?? '?'} / out ${data.usage?.completion_tokens ?? '?'} tokens`)
  return { model: data.model ?? AI_MODEL, raw: parseJson(choice.message.content) }
}

// Tạo nhận định: có AI_API_KEY thì dùng nhà cung cấp OpenAI-compatible (mặc định Gemini), nếu không thì Claude
export async function aiPredict(db: Admin, m: Match) {
  const dossier = await buildDossier(db, m)
  const prompt = `Hồ sơ trận đấu:\n\n${dossier}\n\nHãy đưa ra nhận định và dự đoán cho trận này.`
  if (process.env.AI_API_KEY) {
    const { model, raw } = await callOpenAICompatible(prompt)
    return { match_id: m.id, model, ...normalize(raw) }
  }
  const client = new Anthropic()
  const useFallback = FALLBACK_MODELS.includes(PREDICT_MODEL)
  const res = await client.beta.messages.create({
    model: PREDICT_MODEL,
    max_tokens: 16000,
    // Server-side fallback: nếu model từ chối (rất hiếm với nội dung bóng đá) thì API tự chạy lại bằng model phù hợp
    ...(useFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: prompt }],
  })
  if (res.stop_reason === 'refusal') throw new Error(`Model từ chối (${res.stop_details?.category ?? 'không rõ'})`)
  if (res.stop_reason === 'max_tokens') throw new Error('Hết max_tokens trước khi trả lời xong')
  const text = res.content.find((b) => b.type === 'text')
  if (!text || text.type !== 'text') throw new Error('Không có nội dung trả về')
  const out = normalize(JSON.parse(text.text) as AiRaw)
  console.log('[ai]', m.id, res.model, `in ${res.usage.input_tokens} / out ${res.usage.output_tokens} tokens`)
  return { match_id: m.id, model: res.model, ...out }
}
