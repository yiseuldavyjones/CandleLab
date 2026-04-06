import { useEffect, useState } from 'react';

const DEFAULT_WATCHLIST = [
  { symbol: '005930', name: '삼성전자' },
  { symbol: '000660', name: 'SK하이닉스' },
  { symbol: '035420', name: 'NAVER' },
  { symbol: '035720', name: '카카오' },
  { symbol: '051910', name: 'LG화학' },
  { symbol: '006400', name: '삼성SDI' },
  { symbol: '005380', name: '현대차' },
];

function Sparkline({ data }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 60;
  const h = 24;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * h;
    return `${x},${y}`;
  });
  const isUp = data.at(-1) >= data[0];
  return (
    <svg width={w} height={h} className="sparkline">
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={isUp ? 'var(--green)' : 'var(--red)'}
        strokeWidth="1.5"
      />
    </svg>
  );
}

export default function WatchList({ apiKey, apiSecret, selected, onSelect }) {
  const [prices, setPrices] = useState({});
  const [sparklines, setSparklines] = useState({});
  const [customSymbol, setCustomSymbol] = useState('');
  const [list, setList] = useState(DEFAULT_WATCHLIST);

  async function fetchPrice(symbol) {
    try {
      const res = await fetch(
        `/api/price?symbol=${symbol}&appKey=${encodeURIComponent(apiKey)}&appSecret=${encodeURIComponent(apiSecret)}`
      );
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text);
      setPrices(prev => ({ ...prev, [symbol]: data }));
      setSparklines(prev => {
        const arr = prev[symbol] || [];
        return { ...prev, [symbol]: [...arr.slice(-19), data.price] };
      });
    } catch {
      // 장 외 시간 등에는 조용히 무시
    }
  }

  useEffect(() => {
    if (!apiKey || !apiSecret) return;
    list.forEach(s => fetchPrice(s.symbol));
    const interval = setInterval(() => {
      list.forEach(s => fetchPrice(s.symbol));
    }, 30_000); // 30초마다 갱신
    return () => clearInterval(interval);
  }, [apiKey, apiSecret, list]);

  function addSymbol(e) {
    e.preventDefault();
    const sym = customSymbol.trim().replace(/\s/g, '');
    if (!sym || list.find(s => s.symbol === sym)) return;
    setList(prev => [...prev, { symbol: sym, name: sym }]);
    setCustomSymbol('');
    fetchPrice(sym);
  }

  function removeSymbol(symbol) {
    setList(prev => prev.filter(s => s.symbol !== symbol));
    if (selected === symbol) onSelect(list[0]?.symbol || '005930');
  }

  return (
    <aside className="watchlist">
      <div className="watchlist-header">
        <span>관심종목</span>
      </div>

      <ul className="watchlist-items">
        {list.map(({ symbol, name }) => {
          const p = prices[symbol];
          const isUp = p ? p.change >= 0 : null;
          return (
            <li
              key={symbol}
              className={`watchlist-item ${selected === symbol ? 'active' : ''}`}
              onClick={() => onSelect(symbol)}
            >
              <div className="wl-top">
                <span className="wl-name">{p?.name || name}</span>
                <button
                  className="wl-remove"
                  onClick={e => { e.stopPropagation(); removeSymbol(symbol); }}
                  title="삭제"
                >
                  ×
                </button>
              </div>
              <div className="wl-bottom">
                <div className="wl-price-wrap">
                  <span className="wl-code">{symbol}</span>
                  {p ? (
                    <>
                      <span className={`wl-price ${isUp ? 'up' : 'down'}`}>
                        {p.price.toLocaleString('ko-KR')}
                      </span>
                      <span className={`wl-change ${isUp ? 'up' : 'down'}`}>
                        {isUp ? '▲' : '▼'} {Math.abs(p.changePct).toFixed(2)}%
                      </span>
                    </>
                  ) : (
                    <span className="wl-loading">—</span>
                  )}
                </div>
                <Sparkline data={sparklines[symbol]} />
              </div>
            </li>
          );
        })}
      </ul>

      <form className="watchlist-add" onSubmit={addSymbol}>
        <input
          type="text"
          value={customSymbol}
          onChange={e => setCustomSymbol(e.target.value)}
          placeholder="종목코드 (예: 000270)"
          maxLength={6}
        />
        <button type="submit">+</button>
      </form>
    </aside>
  );
}
