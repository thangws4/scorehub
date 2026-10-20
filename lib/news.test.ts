import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFootball, parseRss } from './news.ts'

test('chỉ giữ tin bóng đá từ feed thể thao chung', () => {
  const t = (title: string, summary = '') => isFootball({ title, summary })
  assert.equal(t('Cầu thủ nhập tịch ghi bàn, CLB Công an TPHCM đánh bại Thể Công Viettel'), true)
  assert.equal(t('Anthony Gordon: Ở Barca, không thông minh thì khó tồn tại'), true)
  assert.equal(t('Đội tuyển Indonesia muốn chiêu mộ thêm 8 cầu thủ'), true)
  assert.equal(t("Thái Lan gặp đối thủ rất yếu, rộng cửa vào chung kết King's Cup"), true)
  assert.equal(t('UEFA thể hiện quyết tâm ép Chủ tịch FIFA từ chức'), true)
  assert.equal(t('Svitolina chia tay Monfils sau 5 năm kết hôn', 'Tay vợt số sáu thế giới'), false)
  assert.equal(t('Kết quả, bảng xếp hạng Giải bóng chuyền nữ quốc gia ngày 19-10'), false)
  assert.equal(t('Các CLB bóng chuyền tại Việt Nam thành bại khó lường', 'chiêu mộ ngoại binh'), false)
})

const xml = `<rss><channel>
<item><title><![CDATA[Giấc mơ của Mbappe c&ograve;n k&eacute;o d&agrave;i?]]></title>
<link>https://thanhnien.vn/a.htm</link>
<description><![CDATA[<a href="x"><img src="https://img/1.jpg"></a> M&ugrave;a h&egrave; 2024]]></description>
<pubDate>Tue, 20 Oct 26 04:44:00 +0700</pubDate></item>
<item><title><![CDATA[Real Madrid chiêu mộ sao trẻ]]></title><link><![CDATA[https://tuoitre.vn/b.htm]]></link>
<enclosure url="https://img/2.png" length="0" /><pubDate>10/19/2026 9:19:00 PM</pubDate></item>
<item><title>Bài độc hại</title><link>javascript:alert(1)</link></item>
</channel></rss>`

test('parse RSS: CDATA, entity, ảnh, múi giờ, chuyển nhượng, lọc link xấu', () => {
  const [a, b, ...rest] = parseRss(xml, 'Test')
  assert.equal(rest.length, 0)
  assert.equal(a.title, 'Giấc mơ của Mbappe còn kéo dài?')
  assert.equal(a.summary, 'Mùa hè 2024')
  assert.equal(a.image, 'https://img/1.jpg')
  assert.equal(a.date, '2026-10-19T21:44:00.000Z')
  assert.equal(a.transfer, false)
  assert.equal(b.link, 'https://tuoitre.vn/b.htm')
  assert.equal(b.image, 'https://img/2.png')
  assert.equal(b.date, '2026-10-19T14:19:00.000Z')
  assert.equal(b.transfer, true)
})
