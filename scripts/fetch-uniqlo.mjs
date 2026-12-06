import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../public/data/products.json');

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

const TAX_FREE_DIVISOR = 1.1;

// Verified gender taxonomy IDs from /api/commerce/v5/{lang}/products/taxonomies
const CATEGORIES = [
  { key: 'WOMEN', kr: 57892, jp: 1071 },
  { key: 'MEN', kr: 57893, jp: 1072 },
  { key: 'KIDS', kr: 57894, jp: 1073 },
  { key: 'BABY', kr: 57925, jp: 1074 },
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchExchangeRate() {
  const data = await fetchJson('https://open.er-api.com/v6/latest/JPY');
  const rate = data?.rates?.KRW;
  if (!rate) throw new Error('Failed to parse JPY->KRW exchange rate');
  return {
    jpyToKrw: Number(rate.toFixed(4)),
    updatedUtc: data.time_last_update_utc,
  };
}

async function fetchGenderProducts(region, lang, genderId) {
  const map = new Map();
  let offset = 0;
  const limit = 100;

  while (true) {
    const url = `https://www.uniqlo.com/${region}/api/commerce/v5/${lang}/products?path=${genderId}&limit=${limit}&offset=${offset}`;
    const data = await fetchJson(url);
    const items = data?.result?.items ?? [];
    if (items.length === 0) break;

    for (const item of items) {
      if (!item.l1Id) continue;
      const existing = map.get(item.l1Id);
      // Prefer main product (priceGroup "00") over clearance color/size variants ("01", etc.)
      if (!existing || (existing.priceGroup !== '00' && item.priceGroup === '00')) {
        map.set(item.l1Id, item);
      }
    }

    const total = data?.result?.pagination?.total ?? 0;
    offset += items.length;
    if (offset >= total) break;
  }

  return map;
}

function getMainImage(item) {
  const mainImages = item?.images?.main;
  if (!mainImages || typeof mainImages !== 'object') return null;
  const first = Object.values(mainImages)[0];
  return first?.image ?? null;
}

function formatEpochMd(unixSec) {
  if (!unixSec || unixSec <= 0) return null;
  const d = new Date((unixSec + 9 * 3600) * 1000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${mm}/${dd}`;
}

function normalizeDateMd(str) {
  if (!str) return null;
  const parts = str.split('/');
  if (parts.length === 3) return `${parts[1].padStart(2, '0')}/${parts[2].padStart(2, '0')}`;
  if (parts.length === 2) return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}`;
  return str;
}

function extractPriceFlags(item) {
  const raw = item?.representative?.flags?.priceFlags ?? [];
  const codes = raw.map((f) => f.code).filter(Boolean);

  const limited = raw.find((f) => f.code === 'limitedOffer');
  const discount = raw.find((f) => f.code === 'discount');

  let salePeriod = null;
  if (limited) {
    const start =
      normalizeDateMd(limited?.nameWording?.substitutions?.startDate) ||
      formatEpochMd(limited?.effectiveTime?.start);
    const end =
      normalizeDateMd(limited?.nameWording?.substitutions?.date) ||
      formatEpochMd(limited?.effectiveTime?.end ? limited.effectiveTime.end - 3600 : 0);
    salePeriod = { type: 'limitedOffer', start, end };
  } else if (discount) {
    const start =
      normalizeDateMd(discount?.nameWording?.substitutions?.startDate) ||
      formatEpochMd(discount?.effectiveTime?.start);
    salePeriod = { type: 'discount', start, end: null };
  }

  return { codes, salePeriod };
}

function currentPrice(item) {
  return (item?.prices?.promo ?? item?.prices?.base)?.value ?? null;
}

function parseLimitArg() {
  const idx = process.argv.indexOf('--limit');
  if (idx !== -1 && process.argv[idx + 1]) {
    const n = Number.parseInt(process.argv[idx + 1], 10);
    if (!Number.isNaN(n) && n > 0) return n;
  }
  return null;
}

async function main() {
  const limitArg = parseLimitArg();
  console.log(`Fetching exchange rate & Uniqlo KR/JP full catalog... (limit=${limitArg ?? 'all'})`);

  const fx = await fetchExchangeRate();
  console.log(`FX: 1 JPY = ${fx.jpyToKrw} KRW`);

  // Deduplicated by l1Id; unisex items track all matching categories in `genders`
  const merged = new Map();
  const categoryStats = {};

  for (const cat of CATEGORIES) {
    const [krMap, jpMap] = await Promise.all([
      fetchGenderProducts('kr', 'ko', cat.kr),
      fetchGenderProducts('jp', 'ja', cat.jp),
    ]);

    let catMatched = 0;
    for (const [l1Id, kr] of krMap.entries()) {
      const jp = jpMap.get(l1Id);
      if (!jp) continue;

      const priceKr = currentPrice(kr);
      const priceJp = currentPrice(jp);
      if (!priceKr || !priceJp) continue;

      catMatched += 1;

      if (merged.has(l1Id)) {
        const existing = merged.get(l1Id);
        if (!existing.genders.includes(cat.key)) {
          existing.genders.push(cat.key);
        }
        continue;
      }

      const krFlags = extractPriceFlags(kr);
      const jpFlags = extractPriceFlags(jp);
      const jpTaxFreeKrw = Math.round((priceJp / TAX_FREE_DIVISOR) * fx.jpyToKrw);
      const diffTaxFree = priceKr - jpTaxFreeKrw;

      const krPg = kr.priceGroup || '00';
      const jpPg = jp.priceGroup || '00';

      merged.set(l1Id, {
        id: l1Id,
        productIdKr: kr.productId,
        productIdJp: jp.productId,
        priceGroupKr: krPg,
        priceGroupJp: jpPg,
        nameKr: kr.name,
        nameJp: jp.name,
        gender: cat.key,
        genders: [cat.key],
        image: getMainImage(kr) || getMainImage(jp),
        priceKr,
        priceJp,
        flagsKr: krFlags.codes,
        flagsJp: jpFlags.codes,
        salePeriodKr: krFlags.salePeriod,
        salePeriodJp: jpFlags.salePeriod,
        urlKr: `https://www.uniqlo.com/kr/ko/products/${kr.productId}/${krPg}`,
        urlJp: `https://www.uniqlo.com/jp/ja/products/${jp.productId}/${jpPg}`,
        _diffTaxFree: diffTaxFree,
      });
    }

    categoryStats[cat.key] = { kr: krMap.size, jp: jpMap.size, matched: catMatched };
    console.log(
      `  [${cat.key}] KR=${krMap.size}, JP=${jpMap.size}, matched=${catMatched}`
    );
  }

  const allMatched = Array.from(merged.values());
  console.log(`Total unique matched products across all categories: ${allMatched.length}`);

  let selected = allMatched;
  if (limitArg && allMatched.length > limitArg) {
    const sorted = [...allMatched].sort((a, b) => a._diffTaxFree - b._diffTaxFree);
    const krHalf = Math.floor(limitArg / 2);
    const jpHalf = limitArg - krHalf;
    selected = [...sorted.slice(0, krHalf), ...sorted.slice(-jpHalf).reverse()];
  }

  const items = selected.map(({ _diffTaxFree, ...rest }) => rest);

  const payload = {
    updatedAt: new Date().toISOString(),
    exchangeRate: fx,
    categoryStats,
    totalMatchedPool: allMatched.length,
    itemCount: items.length,
    items,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload), 'utf-8');
  console.log(`Saved ${items.length} items to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
