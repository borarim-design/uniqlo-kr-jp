const preferredIds = ['469742', '478965', '470067'];
const number = new Intl.NumberFormat('ko-KR');
const rateNumber = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function isComparable(item) {
  return /^\d{6}$/.test(item.id) && typeof item.nameKr === 'string' &&
    item.productIdKr === item.productIdJp &&
    item.productIdKr?.startsWith(`E${item.id}-`) &&
    Number.isFinite(item.priceKr) && item.priceKr > 0 &&
    Number.isFinite(item.priceJp) && item.priceJp > 0 &&
    /^https:\/\/www\.uniqlo\.com\/kr\/ko\/products\//.test(item.urlKr) &&
    /^https:\/\/www\.uniqlo\.com\/jp\/ja\/products\//.test(item.urlJp);
}

export function renderPricePreview(data) {
  const asOf = new Date(data.updatedAt);
  const rate = data.exchangeRate?.jpyToKrw;
  if (!Array.isArray(data.items) || !Number.isFinite(asOf.valueOf()) ||
      !Number.isFinite(rate) || rate <= 0) return '';

  const comparisons = new Map(data.items.filter(isComparable).map(item => [item.id, item]));
  const ids = [...new Set([...preferredIds, ...comparisons.keys()])];
  const examples = ids.map(id => comparisons.get(id)).filter(Boolean).slice(0, 3);
  if (!examples.length) return '';

  const rows = examples.map(item => {
    const converted = Math.round(item.priceJp * rate);
    return `<tr>
      <th scope="row">${escapeHtml(item.nameKr)}<small>품번 ${item.id}</small></th>
      <td><a href="${escapeHtml(item.urlKr)}">${number.format(item.priceKr)}원</a></td>
      <td><a href="${escapeHtml(item.urlJp)}">${number.format(item.priceJp)}엔</a><small>약 ${number.format(converted)}원</small></td>
    </tr>`;
  }).join('');

  return `<div class="comparison-price-preview">
    <table>
      <caption>한국·일본 유니클로 같은 품번 가격 비교</caption>
      <thead><tr><th scope="col">상품</th><th scope="col">한국 공식몰</th><th scope="col">일본 공식몰</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p>${date.format(asOf)} 한국시간 수집 기준. 일본 가격은 100엔당 ${rateNumber.format(rate * 100)}원으로 환산했어요. 양국 모두 세금 포함 표시가이며 면세 환급과 결제 수수료는 반영하지 않았어요.</p>
  </div>`;
}
