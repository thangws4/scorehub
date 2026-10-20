export type NewsItem = {
  title: string
  link: string
  summary: string
  image?: string
  date: string
  source: string
  transfer: boolean
}

// Entity Latin-1 (&agrave; … &yuml; = U+00A0..U+00FF) — báo VN hay mã hoá chữ có dấu kiểu này
const LATIN1 = ('nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 ' +
  'acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig ' +
  'Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave ' +
  'Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave ' +
  'iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml').split(' ')
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  ...Object.fromEntries(LATIN1.map((n, i) => [n, String.fromCharCode(160 + i)])),
}

export const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] !== '#' ? (ENTITIES[e] ?? m)
      : String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))))

const TRANSFER = /chuyển nhượng|chiêu mộ|gia nhập|ký hợp đồng|bản hợp đồng|cho mượn|tân binh|giải phóng hợp đồng|điều khoản phá vỡ/i
const isHttp = (u?: string) => !!u && /^https?:\/\//.test(u)

// Lọc bài bóng đá từ feed thể thao chung (VnExpress, Dân Trí)
const OTHER_SPORT = /quần vợt|tennis|bóng chuyền|cầu lông|bóng rổ|\bNBA\b|golf|\bF1\b|đua xe|MotoGP|quyền anh|boxing|\bUFC\b|\bMMA\b|võ sĩ|võ thuật|cờ vua|điền kinh|bơi lội|kình ngư|pickleball|marathon|billiards|bi-a|bóng bàn|thể hình|SEA Games/i
const FOOTBALL = /bóng đá|futsal|ghi bàn|bàn thắng|\bCLB\b|\bHLV\b|tiền đạo|tiền vệ|hậu vệ|thủ môn|penalty|phạt đền|thẻ đỏ|việt vị|chuyển nhượng|Ngoại hạng|Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|Europa League|Conference League|cúp C[123]|V[.-]League|World Cup|AFF|ASEAN Cup|đội tuyển|tuyển Việt Nam|U2[13]|U1[79]|Man Utd|\bMU\b|Man City|Liverpool|Arsenal|Chelsea|Tottenham|Real Madrid|Barca|Barcelona|Bayern|PSG|Juventus|Inter Milan|AC Milan|Messi|Ronaldo|Mbappe|Haaland|King.s Cup|sân bóng|\bMLS\b|Saudi Pro League|Al[- ]Nassr|Al[- ]Hilal|Al[- ]Ittihad|Inter Miami|\bFIFA\b|\bUEFA\b|\bAFC\b|\bVFF\b|LĐBĐ/i
export const isFootball = (i: Pick<NewsItem, 'title' | 'summary'>) =>
  FOOTBALL.test(`${i.title} ${i.summary}`) && !OTHER_SPORT.test(i.title)

export function parseRss(xml: string, source: string): NewsItem[] {
  return xml
    .split(/<item[\s>]/)
    .slice(1)
    .map((raw) => {
      const tag = (n: string) =>
        (raw.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? '')
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .trim()
      const desc = tag('description')
      const title = decode(tag('title'))
      const summary = decode(desc.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
      const image = decode((raw.match(/<enclosure[^>]*url="([^"]+)"/) ?? desc.match(/<img[^>]*src=["']([^"']+)/))?.[1] ?? '')
      const pub = tag('pubDate')
      // Tuổi Trẻ ghi giờ không kèm múi giờ → mặc định giờ Việt Nam
      const d = new Date(/[+-]\d{4}|GMT|Z$/.test(pub) ? pub : `${pub} GMT+0700`)
      return {
        title,
        link: decode(tag('link')),
        summary,
        image: isHttp(image) ? image : undefined,
        date: isNaN(+d) ? '' : d.toISOString(),
        source,
        transfer: TRANSFER.test(`${title} ${summary}`),
      }
    })
    .filter((i) => i.title && isHttp(i.link))
}
