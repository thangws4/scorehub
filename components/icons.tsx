// Bộ icon nét mực dùng chung — thay emoji (mỗi hệ điều hành vẽ emoji một kiểu, lệch tông báo in).
// Kích thước theo cỡ chữ (1em), màu theo currentColor.
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>
const base = (p: P) => ({ width: '1em', height: '1em', 'aria-hidden': true, focusable: false, ...p })
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

// Quả bóng Telstar — logo ScoreHub và icon bàn thắng. Hình học sinh bằng code (ngũ giác giữa + 5 ngũ giác viền, cắt theo vòng tròn).
const CENTER = 'M50 34L65.22 45.06L59.4 62.94L40.6 62.94L34.78 45.06Z'
const OUTER = 'M50 19L37.64 10.02L42.36 -4.52L57.64 -4.52L62.36 10.02ZM79.48 40.42L84.21 25.89L99.49 25.89L104.21 40.42L91.85 49.4ZM68.22 75.08L83.5 75.08L88.23 89.61L75.86 98.6L63.5 89.61ZM31.78 75.08L36.5 89.61L24.14 98.6L11.77 89.61L16.5 75.08ZM20.52 40.42L8.15 49.4L-4.21 40.42L0.51 25.89L15.79 25.89Z'
const SEAMS = 'M50 34L50 19M62.36 10.02L84.21 25.89M65.22 45.06L79.48 40.42M91.85 49.4L83.5 75.08M59.4 62.94L68.22 75.08M63.5 89.61L36.5 89.61M40.6 62.94L31.78 75.08M16.5 75.08L8.15 49.4M34.78 45.06L20.52 40.42M15.79 25.89L37.64 10.02'
export function Ball({ paper = '#fbf3ee', ...p }: P & { paper?: string }) {
  return (
    <svg viewBox="0 0 100 100" {...base(p)}>
      <clipPath id="sh-ball"><circle cx="50" cy="50" r="46" /></clipPath>
      <circle cx="50" cy="50" r="46" fill={paper} />
      <g clipPath="url(#sh-ball)" fill="currentColor" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <path d={CENTER} />
        <path d={OUTER} />
        <path d={SEAMS} fill="none" />
      </g>
      <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="5" />
    </svg>
  )
}

export const Bell = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
)
export const Star = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 3.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L12 16.8l-5.3 2.9 1.2-5.9-4.5-4.1 6-.7z" />
  </svg>
)
// Thay người: mũi tên vào (lên) và ra (xuống)
export const Swap = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><path d="M8 20V5M4 9l4-4 4 4" /><path d="M16 4v15M12 15l4 4 4-4" /></svg>
)
export const Calendar = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><rect x="3.5" y="5" width="17" height="15" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
)
export const Person = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><circle cx="12" cy="8" r="4" /><path d="M4 20.5c1.2-4 4.3-6 8-6s6.8 2 8 6" /></svg>
)
export const Search = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
)
export const Clock = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M10 2.5h4" /></svg>
)
export const Stadium = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><path d="M3 19V9c3-2 15-2 18 0v10" /><path d="M3 13c3-1.5 15-1.5 18 0M8 19v-3h8v3M2 19h20" /></svg>
)
export const Screen = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><rect x="3" y="5" width="18" height="12" /><path d="M8 21h8M12 17v4" /></svg>
)
export const Check = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><path d="M4 12.5l5 5L20 6.5" /></svg>
)
export const Cross = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const Target = (p: P) => (
  <svg viewBox="0 0 24 24" {...base(p)} {...line}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></svg>
)
// Thẻ phạt: hình chữ nhật đứng như thẻ thật
export const Card = ({ red, ...p }: P & { red?: boolean }) => (
  <svg viewBox="0 0 12 16" {...base(p)} width="0.75em">
    <rect x="1" y="1" width="10" height="14" rx="1" fill={red ? 'var(--color-signal)' : '#f2c230'} stroke="currentColor" strokeWidth="1.2" />
  </svg>
)
// Kiến tạo: chữ A trong ô viền mực
export const Assist = (p: P) => (
  <svg viewBox="0 0 16 16" {...base(p)}>
    <rect x="0.75" y="0.75" width="14.5" height="14.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4.5 12.5L8 3.5l3.5 9M5.8 9.4h4.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
  </svg>
)
// Hỏng phạt đền: quả bóng gạch chéo
export const Missed = (p: P) => (
  <span className="relative inline-flex" aria-hidden>
    <Ball {...p} />
    <svg viewBox="0 0 24 24" className="absolute inset-0" width="1em" height="1em"><path d="M4 20L20 4" stroke="var(--color-signal)" strokeWidth="3" /></svg>
  </span>
)
