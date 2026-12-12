import { useEffect, useMemo, useState } from 'react';

const TAX_FREE_DIVISOR = 1.1;
const TAX_FREE_MIN_JPY = 5500;
const PAGE_SIZE = 36;
const SAVED_STORAGE_KEY = 'uniqlo-kr-jp:saved-v1';
const MYREALTRIP_WIDGET_URL = 'https://ads-partners.myrealtrip.com/widgets.html?id=632&trackingCode=MRTW-a5acaa99dc3d4d41970f59c2780d9303&template=carousel&width=1200&height=200&bordered=true';

function getCatalogColumns() {
  if (window.matchMedia('(max-width: 600px)').matches) return 1;
  if (window.matchMedia('(max-width: 960px)').matches) return 2;
  return 3;
}

function TravelCatalogAd({ placement }) {
  return (
    <aside className="catalog-travel-ad" data-placement={placement} aria-label="마이리얼트립 제휴 광고">
      <p>마이리얼트립과 함께하는 마케팅 파트너십을 통해, 여행자가 구매할 때마다 일정 비율의 수수료를 지급받습니다.</p>
      <iframe
        src={MYREALTRIP_WIDGET_URL}
        title="마이리얼트립 여행 상품"
        width="1200"
        height="200"
        loading="lazy"
        referrerPolicy="origin"
      />
    </aside>
  );
}

function loadSavedIds() {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

const AFFILIATE_LINKS = [
  { url: 'https://3ha.in/r/1024145', label: '신주쿠역 도보 15초 무인 체크인 도쿄 호텔' },
  { url: 'https://3ha.in/r/1024109', label: '오사카 대욕장 있는 가성비 신상 호텔' },
  { url: 'https://3ha.in/r/1024204', label: '삿포로 뷰 맛집 2025년 1위 호텔' },
  { url: 'https://3ha.in/r/1024179', label: '후쿠오카 조식 맛집 1등 후기 8,000개' },
];

const CATEGORY_TABS = [
  ['ALL', '전체'],
  ['WOMEN', 'WOMEN'],
  ['MEN', 'MEN'],
  ['KIDS', 'KIDS'],
  ['BABY', 'BABY'],
];

function formatKrw(value) {
  return `₩${Math.round(value).toLocaleString('ko-KR')}`;
}

function formatJpy(value) {
  return `¥${Math.round(value).toLocaleString('ja-JP')}`;
}

function formatUpdatedAt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatSalePeriod(period) {
  if (!period) return null;
  if (period.type === 'limitedOffer') {
    if (period.start && period.end) return `${period.start}~${period.end} 기간한정`;
    if (period.end) return `~${period.end} 기간한정`;
    return '기간한정 세일';
  }
  if (period.type === 'discount') {
    return period.start ? `${period.start}~ 상시인하` : '상시 가격인하';
  }
  return null;
}

function FlagList({ flags, salePeriod }) {
  const periodText = formatSalePeriod(salePeriod);
  const isColorSizeLimited = flags?.includes('colorSizeLimitedPrice');
  if (!periodText && !isColorSizeLimited) return null;

  return (
    <div className="flags">
      {periodText && <span className="flag flag-sale">{periodText}</span>}
      {isColorSizeLimited && (
        <span className="flag flag-warn">일부 컬러·사이즈</span>
      )}
    </div>
  );
}

export default function App() {
  const [catalogColumns, setCatalogColumns] = useState(getCatalogColumns);

  useEffect(() => {
    // These breakpoints match the product grid in styles.css.
    const queries = ['(max-width: 600px)', '(max-width: 960px)'].map(query => window.matchMedia(query));
    const updateColumns = () => setCatalogColumns(getCatalogColumns());
    queries.forEach(query => query.addEventListener('change', updateColumns));
    updateColumns();
    return () => queries.forEach(query => query.removeEventListener('change', updateColumns));
  }, []);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [category, setCategory] = useState('ALL');
  const [taxFree, setTaxFree] = useState(true);
  const [krSaleOnly, setKrSaleOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState(loadSavedIds);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('jp-best');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [savedIds]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  function toggleSave(id) {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function clearSaved() {
    setSavedIds([]);
  }

  function handleToggleSavedOnly() {
    setSavedOnly((prev) => {
      const next = !prev;
      if (next) setCategory('ALL');
      return next;
    });
  }

  useEffect(() => {
    fetch('./data/products.json')
      .then((res) => {
        if (!res.ok) throw new Error(`데이터 로드 실패 (${res.status})`);
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, []);

  // Reset pagination whenever filters or sort change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, krSaleOnly, savedOnly, filter, sort, query, taxFree]);

  const enriched = useMemo(() => {
    if (!data?.items) return [];
    const rate = data.exchangeRate.jpyToKrw;
    return data.items.map((item) => {
      const jpBaseYen = taxFree ? item.priceJp / TAX_FREE_DIVISOR : item.priceJp;
      const jpKrw = Math.round(jpBaseYen * rate);
      const diff = item.priceKr - jpKrw; // > 0: JP cheaper, < 0: KR cheaper
      const winner = diff > 500 ? 'jp' : diff < -500 ? 'kr' : 'tie';
      const higher = Math.max(item.priceKr, jpKrw);
      const pct = higher > 0 ? Math.round((Math.abs(diff) / higher) * 100) : 0;
      const isKrSale =
        item.flagsKr.includes('limitedOffer') || item.flagsKr.includes('discount');
      const isJpSale =
        item.flagsJp.includes('limitedOffer') || item.flagsJp.includes('discount');

      let saleContext = '정가 기준 비교';
      let saleContextTone = 'neutral';
      if (winner === 'kr') {
        if (isKrSale && !isJpSale) {
          saleContext = '한국 세일가로 역전';
          saleContextTone = 'is-kr-sale-win';
        } else if (isKrSale && isJpSale) {
          saleContext = '양국 세일 중 한국 승';
          saleContextTone = 'is-kr-sale-win';
        } else {
          saleContext = '정가 기준 한국 승';
        }
      } else if (winner === 'jp') {
        if (isKrSale) {
          saleContext = '한국 세일해도 일본 승';
          saleContextTone = 'is-jp-beats-sale';
        } else if (isJpSale) {
          saleContext = '일본 세일가 반영';
        } else {
          saleContext = '정가 기준 일본 승';
        }
      }

      const genders = item.genders ?? (item.gender ? [item.gender] : []);

      return {
        ...item,
        genders,
        jpKrw,
        diff,
        absDiff: Math.abs(diff),
        pct,
        winner,
        isKrSale,
        isJpSale,
        saleContext,
        saleContextTone,
      };
    });
  }, [data, taxFree]);

  const savedItems = useMemo(() => {
    return enriched.filter((i) => savedSet.has(i.id));
  }, [enriched, savedSet]);

  const savedTotals = useMemo(() => {
    const krTotal = savedItems.reduce((sum, i) => sum + i.priceKr, 0);
    const jpYenTotal = savedItems.reduce((sum, i) => sum + i.priceJp, 0);
    const jpKrwTotal = savedItems.reduce((sum, i) => sum + i.jpKrw, 0);
    const diff = krTotal - jpKrwTotal;
    const winner = diff > 500 ? 'jp' : diff < -500 ? 'kr' : 'tie';
    const remainingForTaxFree = Math.max(0, TAX_FREE_MIN_JPY - jpYenTotal);
    return {
      count: savedItems.length,
      krTotal,
      jpYenTotal,
      jpKrwTotal,
      diff,
      absDiff: Math.abs(diff),
      winner,
      remainingForTaxFree,
    };
  }, [savedItems]);

  const baseList = useMemo(() => {
    return savedOnly ? savedItems : enriched;
  }, [savedOnly, savedItems, enriched]);

  const categoryCounts = useMemo(() => {
    const map = { ALL: baseList.length, WOMEN: 0, MEN: 0, KIDS: 0, BABY: 0 };
    for (const item of baseList) {
      for (const g of item.genders) {
        if (g in map) map[g] += 1;
      }
    }
    return map;
  }, [baseList]);

  const categoryFiltered = useMemo(() => {
    if (category === 'ALL') return baseList;
    return baseList.filter((i) => i.genders.includes(category));
  }, [baseList, category]);

  const saleFiltered = useMemo(() => {
    return krSaleOnly
      ? categoryFiltered.filter((i) => i.isKrSale)
      : categoryFiltered;
  }, [categoryFiltered, krSaleOnly]);

  const counts = useMemo(() => {
    return {
      all: saleFiltered.length,
      kr: saleFiltered.filter((i) => i.winner === 'kr').length,
      jp: saleFiltered.filter((i) => i.winner === 'jp').length,
      krSaleTotal: categoryFiltered.filter((i) => i.isKrSale).length,
    };
  }, [saleFiltered, categoryFiltered]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = saleFiltered.filter((item) => {
      if (filter === 'kr' && item.winner !== 'kr') return false;
      if (filter === 'jp' && item.winner !== 'jp') return false;
      if (q) {
        const hay = `${item.nameKr} ${item.nameJp} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sort === 'jp-best') return b.diff - a.diff;
      if (sort === 'kr-best') return a.diff - b.diff;
      if (sort === 'kr-low') return a.priceKr - b.priceKr;
      return 0;
    });

    return list;
  }, [saleFiltered, filter, sort, query]);

  if (error) {
    return (
      <div className="page">
        <div className="status-block">데이터를 불러오지 못했습니다: {error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        <div className="status-block">한·일 유니클로 가격 데이터를 불러오는 중입니다.</div>
      </div>
    );
  }

  const rate100 = Math.round(data.exchangeRate.jpyToKrw * 100);
  const shownItems = visibleItems.slice(0, visibleCount);
  const hasMore = visibleItems.length > visibleCount;
  const showTravelAds = window.location.hostname === 'travel.modoovi.com';
  const adAfterProduct = Math.min(catalogColumns * 2, shownItems.length - 1);

  return (
    <div className="page">
      <header className="masthead">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            <span>UNIQLO KR · JP PRICE INDEX</span>
          </div>
          <p className="ad-disclosure">제휴 링크 · 예약 시 수수료를 받을 수 있어요</p>
          <h1>유니클로 한·일 가격 비교</h1>
          <p className="masthead-desc">
            한국 감사제·기간한정 세일가와 일본 현지 가격을
            <br />
            같은 6자리 품번 기준으로 나란히 비교합니다.
          </p>
        </div>

        <div className="masthead-right">
          <a
            className="travel-link"
            href="https://travel.modoovi.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="travel-brand">modoovi travel</span>
            <span className="travel-sep" aria-hidden="true">·</span>
            <span>일본 여행 꿀팁 보러가기</span>
            <span className="travel-arrow" aria-hidden="true">↗</span>
          </a>

          <div className="fx-ledger" aria-label="기준 환율 및 갱신 시각">
            <div className="fx-item">
              <span className="fx-label">기준 환율</span>
              <span className="fx-value">¥100 = {formatKrw(rate100)}</span>
            </div>
            <div className="fx-item">
              <span className="fx-label">데이터 갱신</span>
              <span className="fx-value-sub">{formatUpdatedAt(data.updatedAt)}</span>
            </div>
          </div>
        </div>
      </header>

      <aside className="ad-row" aria-label="제휴 추천 숙소">
        <p className="ad-line">
          {AFFILIATE_LINKS.map((a) => (
            <a
              key={a.url}
              className="ad-link"
              href={a.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
            >
              {a.label}
            </a>
          ))}
        </p>
      </aside>

      <section className="summary-strip" aria-label="비교 요약">
        <div className="summary-cell">
          <span className="summary-label">비교 상품</span>
          <span className="summary-number">
            {counts.all.toLocaleString('ko-KR')}
          </span>
        </div>
        <div className="summary-cell">
          <span className="summary-label">한국 승</span>
          <span className="summary-number is-kr">
            {counts.kr.toLocaleString('ko-KR')}
          </span>
        </div>
        <div className="summary-cell">
          <span className="summary-label">
            일본 승 ({taxFree ? '면세' : '세금포함'})
          </span>
          <span className="summary-number is-jp">
            {counts.jp.toLocaleString('ko-KR')}
          </span>
        </div>
      </section>

      <section className="toolbar" aria-label="카테고리 및 필터">
        <div className="category-bar" role="tablist" aria-label="성별 카테고리">
          {CATEGORY_TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={category === key}
              className={`cat-btn ${category === key ? 'active' : ''}`}
              onClick={() => setCategory(key)}
            >
              {label}
              <span className="tab-count">{categoryCounts[key]}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-row">
          <div className="search-wrap">
            <svg
              className="search-icon"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <circle cx="9" cy="9" r="6" />
              <path d="M13.5 13.5L17.5 17.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              className="search-input"
              placeholder="상품명 또는 6자리 품번 검색 (예: 히트텍, 다운, 482281)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="toolbar-toggles">
            <button
              type="button"
              className={`saved-toggle ${savedOnly ? 'is-active' : ''}`}
              aria-pressed={savedOnly}
              onClick={handleToggleSavedOnly}
            >
              <span className="saved-heart" aria-hidden="true">
                {savedOnly || savedTotals.count > 0 ? '♥' : '♡'}
              </span>
              <span>찜 목록</span>
              <span className="saved-count">{savedTotals.count}</span>
            </button>

            <label className={`check-toggle ${krSaleOnly ? 'is-checked' : ''}`}>
              <input
                type="checkbox"
                checked={krSaleOnly}
                onChange={(e) => setKrSaleOnly(e.target.checked)}
              />
              <span>한국 세일만</span>
              <span className="check-count">{counts.krSaleTotal}</span>
            </label>

            <label className="tax-switch">
              <input
                type="checkbox"
                role="switch"
                aria-checked={taxFree}
                checked={taxFree}
                onChange={(e) => setTaxFree(e.target.checked)}
              />
              <span className="switch-track" aria-hidden="true">
                <span className="switch-thumb" />
              </span>
              <span>일본 면세 10%</span>
              <span className="tax-state">{taxFree ? 'ON' : 'OFF'}</span>
            </label>
          </div>
        </div>

        <div className="toolbar-row">
          <div className="tabs" role="tablist" aria-label="가격 우위 필터">
            {[
              ['all', '전체', counts.all],
              ['kr', '한국 승', counts.kr],
              ['jp', '일본 승', counts.jp],
            ].map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`tab ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {label}
                <span className="tab-count">{count}</span>
              </button>
            ))}
          </div>

          <div className="sort-wrap">
            <label htmlFor="sort-select" className="sort-label">
              정렬
            </label>
            <select
              id="sort-select"
              className="sort-select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="jp-best">일본 이득 큰 순</option>
              <option value="kr-best">한국 이득 큰 순</option>
              <option value="kr-low">한국 가격 낮은 순</option>
            </select>
          </div>
        </div>
      </section>

      {savedOnly && savedTotals.count > 0 && (
        <section className="wishlist-bar" aria-label="찜한 상품 합계 비교">
          <div className="wishlist-stats">
            <div className="wishlist-stat">
              <span className="wishlist-label">찜한 상품</span>
              <strong className="wishlist-val">{savedTotals.count}벌</strong>
            </div>
            <div className="wishlist-stat">
              <span className="wishlist-label">한국 합계</span>
              <strong className="wishlist-val">{formatKrw(savedTotals.krTotal)}</strong>
            </div>
            <div className="wishlist-stat">
              <span className="wishlist-label">
                일본 합계 ({taxFree ? '면세' : '세금포함'})
              </span>
              <strong className="wishlist-val">
                {formatKrw(savedTotals.jpKrwTotal)}
                <span className="wishlist-yen"> ({formatJpy(savedTotals.jpYenTotal)})</span>
              </strong>
            </div>
            <div className="wishlist-stat">
              <span className="wishlist-label">총 차액</span>
              <strong className={`wishlist-val is-${savedTotals.winner}`}>
                {savedTotals.winner === 'jp'
                  ? `일본 승 · ${formatKrw(savedTotals.absDiff)} 저렴`
                  : savedTotals.winner === 'kr'
                    ? `한국 승 · ${formatKrw(savedTotals.absDiff)} 저렴`
                    : '거의 동일'}
              </strong>
            </div>
          </div>

          <div className="wishlist-foot">
            <span
              className={`taxfree-status ${savedTotals.remainingForTaxFree === 0 ? 'is-met' : ''}`}
            >
              {savedTotals.remainingForTaxFree === 0
                ? '일본 면세 기준(¥5,500) 달성 ✓'
                : `일본 면세(¥5,500)까지 ${formatJpy(savedTotals.remainingForTaxFree)} 남음`}
            </span>
            <button type="button" className="wishlist-clear" onClick={clearSaved}>
              전체 비우기
            </button>
          </div>
        </section>
      )}

      {visibleItems.length === 0 ? (
        <div className="status-block">
          {savedOnly && savedTotals.count === 0 ? (
            <div className="empty-saved">
              <p>아직 찜한 상품이 없습니다. 상품 카드의 ♡ 찜 버튼을 눌러 이 기기에 모아보세요.</p>
              <button
                type="button"
                className="load-more-btn"
                onClick={() => setSavedOnly(false)}
              >
                전체 상품 보기
              </button>
            </div>
          ) : (
            '조건에 맞는 상품이 없습니다.'
          )}
        </div>
      ) : (
        <>
          <main className="catalog">
            {shownItems.flatMap((item, index) => {
              const verdictLabel =
                item.winner === 'jp'
                  ? `일본 승 · ${formatKrw(item.absDiff)} 저렴`
                  : item.winner === 'kr'
                    ? `한국 승 · ${formatKrw(item.absDiff)} 저렴`
                    : '가격 거의 동일';

              const product = (
                <article key={item.id} className="product">
                  <div className="product-media">
                    {item.image && (
                      <img src={item.image} alt={item.nameKr} loading="lazy" />
                    )}
                  </div>

                  <div className="verdict-row">
                    <span className={`verdict-tag is-${item.winner}`}>
                      <span>{verdictLabel}</span>
                      {item.winner !== 'tie' && (
                        <span className="verdict-pct">-{item.pct}%</span>
                      )}
                    </span>
                    <div className="verdict-right">
                      <span className="product-code">#{item.id}</span>
                      <button
                        type="button"
                        className={`save-btn ${savedSet.has(item.id) ? 'is-saved' : ''}`}
                        aria-pressed={savedSet.has(item.id)}
                        aria-label={
                          savedSet.has(item.id)
                            ? `${item.nameKr} 찜 해제`
                            : `${item.nameKr} 찜하기`
                        }
                        onClick={() => toggleSave(item.id)}
                      >
                        <span aria-hidden="true">
                          {savedSet.has(item.id) ? '♥' : '♡'}
                        </span>
                        <span>{savedSet.has(item.id) ? '찜함' : '찜'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="product-head">
                    <span className={`sale-context ${item.saleContextTone}`}>
                      {item.saleContext}
                    </span>
                    <h2 className="product-title">{item.nameKr}</h2>
                    <p className="product-title-jp">{item.nameJp}</p>
                  </div>

                  <div className="ledger">
                    <div
                      className={`ledger-col ${item.winner === 'jp' ? 'is-loser' : ''}`}
                    >
                      <span className="ledger-region">
                        {item.winner === 'kr' && (
                          <span className="win-dot is-kr" aria-hidden="true" />
                        )}
                        <span>KR · 한국</span>
                      </span>
                      <span className="ledger-price">{formatKrw(item.priceKr)}</span>
                      <span className="ledger-sub">공식몰 현재가</span>
                      <FlagList
                        flags={item.flagsKr}
                        salePeriod={item.salePeriodKr}
                      />
                    </div>

                    <div
                      className={`ledger-col ${item.winner === 'kr' ? 'is-loser' : ''}`}
                    >
                      <span className="ledger-region">
                        {item.winner === 'jp' && (
                          <span className="win-dot is-jp" aria-hidden="true" />
                        )}
                        <span>JP · 일본</span>
                      </span>
                      <span className="ledger-price">{formatKrw(item.jpKrw)}</span>
                      <span className="ledger-sub">
                        {formatJpy(item.priceJp)} · {taxFree ? '면세' : '세금포함'}
                      </span>
                      <FlagList
                        flags={item.flagsJp}
                        salePeriod={item.salePeriodJp}
                      />
                    </div>
                  </div>

                  <div className="store-links">
                    <a
                      className={`store-link ${item.winner === 'kr' ? 'is-primary' : ''}`}
                      href={item.urlKr}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>한국 공식몰</span>
                      <span className="store-link-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                    <a
                      className={`store-link ${item.winner === 'jp' ? 'is-primary' : ''}`}
                      href={item.urlJp}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>일본 공식몰</span>
                      <span className="store-link-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                    <a
                      className="store-link store-link-stylehint"
                      href={`${item.urlKr}/stylehint/styles`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>스타일힌트 착샷 보기</span>
                      <span className="store-link-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </a>
                  </div>
                </article>
              );
              return showTravelAds && index + 1 === adAfterProduct
                ? [product, <TravelCatalogAd key="travel-catalog-ad" placement="middle" />]
                : [product];
            })}
          </main>

          {hasMore && (
            <div className="load-more-wrap">
              <button
                type="button"
                className="load-more-btn"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                더 보기 ({shownItems.length.toLocaleString('ko-KR')} /{' '}
                {visibleItems.length.toLocaleString('ko-KR')})
              </button>
            </div>
          )}
        </>
      )}

      {showTravelAds && <TravelCatalogAd placement="bottom" />}

      <footer className="footer">
        <p>
          일본 면세가는 소비세 10% 제외(÷1.1) 기준이며, 일본 현지 매장 5,500엔 이상
          구매 시 적용됩니다. 카드 해외결제 수수료는 포함되지 않았습니다.
          <br />
          ※ <strong>기간한정</strong>은 표시된 종료일까지만 할인되며 이후 정가로 복귀합니다.{' '}
          <strong>상시인하</strong>는 종료일 없이 재고 소진 시까지 유지되는 가격입니다.
        </p>
        <p>
          전체 4개 카테고리 · 6자리 품번 매칭 {data.totalMatchedPool.toLocaleString('ko-KR')}벌 · 매일 1회 자동 갱신
        </p>
      </footer>
    </div>
  );
}
