import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, 'public', 'data', 'products.json');
const DIST_HTML_PATH = path.join(ROOT, 'dist', 'index.html');
const CANONICAL_URL = 'https://travel.modoovi.com/uniqlo/';
const TAX_FREE_DIVISOR = 1.1;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function formatKrw(value) {
  return `₩${Math.round(value).toLocaleString('ko-KR')}`;
}

function formatJpy(value) {
  return `¥${Math.round(value).toLocaleString('ja-JP')}`;
}

function main() {
  if (!fs.existsSync(DIST_HTML_PATH)) {
    throw new Error(`Missing built HTML at ${DIST_HTML_PATH}`);
  }
  if (!fs.existsSync(DATA_PATH)) {
    throw new Error(`Missing product data at ${DATA_PATH}`);
  }

  const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const html = fs.readFileSync(DIST_HTML_PATH, 'utf8');

  const rate = Number(data?.exchangeRate?.jpyToKrw) || 9.0;
  const items = Array.isArray(data?.items) ? data.items : [];
  const updatedIso = data?.updatedAt || new Date().toISOString();
  const updatedDate = updatedIso.slice(0, 10);
  const stats = data?.categoryStats || {};

  const enriched = items
    .filter((item) => item.priceKr > 0 && item.priceJp > 0)
    .map((item) => {
      const jpTaxFreeKrw = Math.round((item.priceJp / TAX_FREE_DIVISOR) * rate);
      const diff = item.priceKr - jpTaxFreeKrw;
      return { ...item, jpTaxFreeKrw, diff };
    });

  const jpCheaperAll = enriched.filter((item) => item.diff > 0);
  const jpCheaperTop = [...jpCheaperAll]
    .sort((a, b) => b.diff - a.diff)
    .slice(0, 20);

  const avgJpSavingsPct = jpCheaperAll.length
    ? Math.round(
        (jpCheaperAll.reduce((sum, item) => sum + item.diff / item.priceKr, 0) /
          jpCheaperAll.length) *
          100
      )
    : 0;

  const popularLineupPattern = /(히트텍|에어리즘|후리스|다운|패딩|퍼프테크|PUFFTECH|캐시미어|와이드)/i;
  const popularLineupTop = [...jpCheaperAll]
    .filter((item) => popularLineupPattern.test(item.nameKr || ''))
    .sort((a, b) => b.diff - a.diff)
    .slice(0, 12);

  const krCheaperTop = [...enriched]
    .filter((item) => item.diff < 0)
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 10);

  const ogImage = jpCheaperTop[0]?.image || items[0]?.image || '';

  const faqEntities = [
    {
      '@type': 'Question',
      name: '‘일본 면세 10%’를 켜면 가격이 어떻게 달라지나요?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '일본 세금 포함 가격을 1.1로 나눈 뒤 화면의 기준 환율로 원화로 환산해요. 예를 들어 3,300엔 상품은 면세 가정 시 3,000엔으로 계산해요. 매장에서 면세를 적용받을 수 있는지는 구매할 때 확인하세요.',
      },
    },
    {
      '@type': 'Question',
      name: '일본 유니클로 면세는 얼마 이상 구매해야 받을 수 있나요?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '일본 유니클로 면세 가능 매장에서 세금 포함 5,500엔(세전 5,000엔) 이상 구매하고 여권을 제시하면 면세 혜택을 받을 수 있어요. 찜 목록에 상품을 담으면 ¥5,500 면세 기준 달성 여부를 자동으로 계산해 드려요.',
      },
    },
    {
      '@type': 'Question',
      name: '카드로 결제한 금액이 비교표와 다른 이유는 뭔가요?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '비교표는 화면 상단의 갱신 시점 가격과 기준 환율을 사용해요. 결제 환율과 해외결제 수수료, 일부 색상·사이즈 할인에 따라 실제 금액이 달라질 수 있어요.',
      },
    },
    {
      '@type': 'Question',
      name: '찾는 상품이 검색되지 않으면 어떻게 하나요?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: '카테고리를 ‘전체’로 바꾸고 찜 목록이나 세일 필터를 해제한 뒤 품번으로 검색해 보세요. 양국에서 같은 품번으로 수집된 상품만 비교할 수 있어요.',
      },
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: '유니클로 일본 가격 비교',
        alternateName: '유니클로 가격 비교',
        url: CANONICAL_URL,
        description:
          '유니클로 일본 가격과 한국 공식몰 가격을 6자리 품번으로 매일 자동 비교하고 일본 면세 10% 적용 금액을 계산하는 웹 도구',
        applicationCategory: 'ShoppingApplication',
        operatingSystem: 'Web',
        inLanguage: 'ko-KR',
        dateModified: updatedIso,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'KRW',
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: '일본 여행·쇼핑 도구',
            item: 'https://travel.modoovi.com/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: '유니클로 일본 가격 비교',
            item: CANONICAL_URL,
          },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqEntities,
      },
    ],
  };

  const headInjection = [
    ogImage ? `    <meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    ogImage ? `    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />` : '',
    `    <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`,
  ]
    .filter(Boolean)
    .join('\n');

  const renderRows = (list) =>
    list
      .map((item) => {
        const diffLabel =
          item.diff > 0
            ? `일본 ${formatKrw(item.diff)} 저렴`
            : `한국 ${formatKrw(Math.abs(item.diff))} 저렴`;
        return `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.gender)}</td><td>${escapeHtml(item.nameKr)}</td><td>${formatKrw(item.priceKr)}</td><td>${formatJpy(item.priceJp)} (${formatKrw(item.jpTaxFreeKrw)})</td><td>${diffLabel}</td></tr>`;
      })
      .join('');

  const categorySummary = ['WOMEN', 'MEN', 'KIDS', 'BABY']
    .filter((cat) => stats[cat]?.matched)
    .map((cat) => `${cat} ${stats[cat].matched}종`)
    .join(' · ');

  const prerenderHtml = `
      <main class="seo-snapshot" style="max-width:1200px;margin:0 auto;padding:24px;">
        <header>
          <h1>유니클로 일본 가격 비교 (한국 공식몰 vs 일본 면세 10%)</h1>
          <p>한국 유니클로와 일본 유니클로의 동일 6자리 품번 ${items.length.toLocaleString('ko-KR')}개 상품을 매일 자동 수집해 비교합니다. 기준일: ${escapeHtml(updatedDate)} · 적용 환율: 100엔 ≈ ${Math.round(rate * 100).toLocaleString('ko-KR')}원${categorySummary ? ` (${escapeHtml(categorySummary)})` : ''}.</p>
          <p>${escapeHtml(updatedDate)} 기준, 전체 ${enriched.length.toLocaleString('ko-KR')}개 비교 상품 중 일본이 더 저렴한 상품은 ${jpCheaperAll.length.toLocaleString('ko-KR')}개이며 일본 면세 10% 적용 시 한국 정가 대비 평균 약 ${avgJpSavingsPct}% 저렴합니다.</p>
        </header>
        ${
          popularLineupTop.length
            ? `<section>
          <h2>인기 라인업(히트텍·에어리즘·후리스·다운) 일본 가격 비교</h2>
          <table>
            <thead><tr><th>품번</th><th>카테고리</th><th>상품명</th><th>한국 가격</th><th>일본 가격(면세 환산)</th><th>가격 차이</th></tr></thead>
            <tbody>${renderRows(popularLineupTop)}</tbody>
          </table>
        </section>`
            : ''
        }
        <section>
          <h2>일본이 더 저렴한 유니클로 상품 TOP ${jpCheaperTop.length} (면세 10% 기준)</h2>
          <table>
            <thead><tr><th>품번</th><th>카테고리</th><th>상품명</th><th>한국 가격</th><th>일본 가격(면세 환산)</th><th>가격 차이</th></tr></thead>
            <tbody>${renderRows(jpCheaperTop)}</tbody>
          </table>
        </section>
        ${
          krCheaperTop.length
            ? `<section>
          <h2>한국이 더 저렴한 유니클로 세일 상품 TOP ${krCheaperTop.length}</h2>
          <table>
            <thead><tr><th>품번</th><th>카테고리</th><th>상품명</th><th>한국 가격</th><th>일본 가격(면세 환산)</th><th>가격 차이</th></tr></thead>
            <tbody>${renderRows(krCheaperTop)}</tbody>
          </table>
        </section>`
            : ''
        }
      </main>`;

  let out = html;
  if (!out.includes('<!--SEO_HEAD-->') || !out.includes('<!--SEO_PRERENDER-->')) {
    throw new Error('Missing SEO placeholders in dist/index.html');
  }
  out = out.replace('<!--SEO_HEAD-->', headInjection);
  out = out.replace('<!--SEO_PRERENDER-->', prerenderHtml);

  fs.writeFileSync(DIST_HTML_PATH, out, 'utf8');
  console.log(
    `[prerender-seo] Injected JSON-LD + ${jpCheaperTop.length} JP-cheaper & ${krCheaperTop.length} KR-cheaper items into dist/index.html (${updatedDate}, rate=${rate})`
  );
}

main();
