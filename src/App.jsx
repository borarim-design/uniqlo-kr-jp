import { useEffect, useMemo, useState } from 'react';

const TAX_FREE_DIVISOR = 1.1;
const PAGE_SIZE = 36;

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
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [category, setCategory] = useState('ALL');
  const [taxFree, setTaxFree] = useState(true);
  const [krSaleOnly, setKrSaleOnly] = useState(false);
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('jp-best');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    fetch('/data/products.json')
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
  }, [category, krSaleOnly, filter, sort, query, taxFree]);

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

  const categoryCounts = useMemo(() => {
    const map = { ALL: enriched.length, WOMEN: 0, MEN: 0, KIDS: 0, BABY: 0 };
    for (const item of enriched) {
      for (const g of item.genders) {
        if (g in map) map[g] += 1;
      }
    }
    return map;
  }, [enriched]);

  const categoryFiltered = useMemo(() => {
    if (category === 'ALL') return enriched;
    return enriched.filter((i) => i.genders.includes(category));
  }, [enriched, category]);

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

      <aside className="ad-row" aria-label="제휴 광고">
        <p className="ad-line">
          <span className="ad-tag">AD</span>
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

      {visibleItems.length === 0 ? (
        <div className="status-block">조건에 맞는 상품이 없습니다.</div>
      ) : (
        <>
          <main className="catalog">
            {shownItems.map((item) => {
              const verdictLabel =
                item.winner === 'jp'
                  ? `일본 승 · ${formatKrw(item.absDiff)} 저렴`
                  : item.winner === 'kr'
                    ? `한국 승 · ${formatKrw(item.absDiff)} 저렴`
                    : '가격 거의 동일';

              return (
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
                    <span className="product-code">#{item.id}</span>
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
                  </div>
                </article>
              );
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
