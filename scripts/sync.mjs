// Gọi /api/sync bằng CRON_SECRET trong .env.local (chạy được trên PowerShell lẫn bash):
//   npm run sync                       tỉ số hôm qua → ngày mai
//   npm run sync -- competition=PL     cả mùa + đội hình + vua phá lưới của 1 giải
//   npm run sync -- source=tsdb        C2, C3, ĐT Việt Nam
// Server khác cổng 3000: đặt SITE, vd. SITE=http://localhost:3001
const query = process.argv[2] ? `?${process.argv[2]}` : ''
const site = process.env.SITE || 'http://localhost:3000'
const res = await fetch(`${site}/api/sync${query}`, {
  headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
})
console.log(res.status, await res.text())
