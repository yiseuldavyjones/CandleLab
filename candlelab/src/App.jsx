import { useState, useEffect, useCallback, useMemo } from 'react';
import ApiSetup from './components/ApiSetup.jsx';
import WatchList from './components/WatchList.jsx';
import ChartView from './components/ChartView.jsx';
import Analysis from './components/Analysis.jsx';
import TradeLog from './components/TradeLog.jsx';
import { getLatestIndicators } from './utils/indicators.js';
import './App.css';

export default function App() {
  // ── 인증 상태 ──────────────────────────────────────
  const [creds, setCreds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('kis_creds') || 'null');
    } catch {
      return null;
    }
  });

  // ── 앱 상태 ────────────────────────────────────────
  const [selectedSymbol, setSelectedSymbol] = useState('005930');
  const [currentPrice, setCurrentPrice] = useState(null);
  const [candles, setCandles] = useState([]);
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [candleError, setCandleError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [activeTab, setActiveTab] = useState('chart'); // 'chart' | 'trades'
  const [analysis, setAnalysis] = useState(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  // ── 연결 처리 ─────────────────────────────────────
  function handleConnect(newCreds) {
    setCreds(newCreds);
    localStorage.setItem('kis_creds', JSON.stringify(newCreds));
  }

  function handleDisconnect() {
    setCreds(null);
    localStorage.removeItem('kis_creds');
    setCandles([]);
    setCurrentPrice(null);
    setAnalysis(null);
  }

  // ── 캔들 데이터 fetch ─────────────────────────────
  const fetchCandles = useCallback(async (symbol) => {
    if (!creds) return;
    setLoadingCandles(true);
    setCandleError('');
    try {
      const res = await fetch(
        `/api/candles?symbol=${symbol}&appKey=${encodeURIComponent(creds.appKey)}&appSecret=${encodeURIComponent(creds.appSecret)}`
      );
      const text = await res.text();
      if (!text) throw new Error('서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요.');
      const data = JSON.parse(text);
      if (!res.ok) throw new Error(data.error || '데이터 조회 실패');
      setCandles(data.data);
      setAnalysis(null); // 종목 바뀌면 분석 초기화
    } catch (err) {
      setCandleError(err instanceof SyntaxError ? '서버 응답이 올바르지 않습니다.' : err.message);
    } finally {
      setLoadingCandles(false);
    }
  }, [creds]);

  // ── 현재가 fetch ──────────────────────────────────
  const fetchPrice = useCallback(async (symbol) => {
    if (!creds) return;
    try {
      const res = await fetch(
        `/api/price?symbol=${symbol}&appKey=${encodeURIComponent(creds.appKey)}&appSecret=${encodeURIComponent(creds.appSecret)}`
      );
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text);
      setCurrentPrice(data);
    } catch {
      // silent
    }
  }, [creds]);

  // 종목 선택 시 fetch
  useEffect(() => {
    if (!creds) return;
    fetchCandles(selectedSymbol);
    fetchPrice(selectedSymbol);
  }, [selectedSymbol, creds]);

  // 자동 새로고침 (1분)
  useEffect(() => {
    if (!autoRefresh || !creds) return;
    const interval = setInterval(() => {
      fetchCandles(selectedSymbol);
      fetchPrice(selectedSymbol);
    }, 60_000);
    return () => clearInterval(interval);
  }, [autoRefresh, selectedSymbol, creds]);

  // ── 현재 지표 ──────────────────────────────────────
  const indicators = useMemo(() => getLatestIndicators(candles), [candles]);

  // ── AI 분석 ────────────────────────────────────────
  async function handleAnalyze() {
    if (!candles.length) return;
    setLoadingAnalysis(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          candles,
          symbol: selectedSymbol,
          stockName: currentPrice?.name || selectedSymbol,
          indicators,
          claudeKey: creds?.claudeKey || '',
        }),
      });
      const text = await res.text();
      if (!text) throw new Error('서버에 연결할 수 없습니다.');
      const data = JSON.parse(text);
      setAnalysis(data);
    } catch (err) {
      setAnalysis({ signal: '오류', reason: err.message, targetPrice: null, stopLoss: null });
    } finally {
      setLoadingAnalysis(false);
    }
  }

  // ── API 미연결 시 setup 화면 ───────────────────────
  if (!creds) {
    return <ApiSetup onConnect={handleConnect} />;
  }

  const isUp = currentPrice ? currentPrice.change >= 0 : null;

  return (
    <div className="app">
      {/* ── 헤더 ── */}
      <header className="app-header">
        <div className="header-left">
          <span className="logo">🕯️ CandleLab</span>
          <span className="header-badge">모의투자</span>
        </div>
        <div className="header-center">
          {currentPrice && (
            <>
              <span className="price-name">{currentPrice.name}</span>
              <span className={`price-main ${isUp ? 'up' : 'down'}`}>
                {currentPrice.price.toLocaleString('ko-KR')}원
              </span>
              <span className={`price-change ${isUp ? 'up' : 'down'}`}>
                {isUp ? '▲' : '▼'} {Math.abs(currentPrice.change).toLocaleString('ko-KR')}
                ({Math.abs(currentPrice.changePct).toFixed(2)}%)
              </span>
            </>
          )}
        </div>
        <div className="header-right">
          <label className="toggle-wrap">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={e => setAutoRefresh(e.target.checked)}
            />
            <span className="toggle-label">자동 새로고침 (1분)</span>
          </label>
          <button
            className="btn-icon"
            onClick={() => { fetchCandles(selectedSymbol); fetchPrice(selectedSymbol); }}
            title="새로고침"
            disabled={loadingCandles}
          >
            {loadingCandles ? '⟳' : '↺'}
          </button>
          <button className="btn-disconnect" onClick={handleDisconnect} title="연결 해제">
            로그아웃
          </button>
        </div>
      </header>

      {/* ── 본문 ── */}
      <div className="app-body">
        <WatchList
          apiKey={creds.appKey}
          apiSecret={creds.appSecret}
          selected={selectedSymbol}
          onSelect={sym => { setSelectedSymbol(sym); setCandles([]); }}
        />

        <main className="app-main">
          {/* 탭 */}
          <div className="tab-bar">
            <button
              className={`tab-btn ${activeTab === 'chart' ? 'active' : ''}`}
              onClick={() => setActiveTab('chart')}
            >
              차트
            </button>
            <button
              className={`tab-btn ${activeTab === 'trades' ? 'active' : ''}`}
              onClick={() => setActiveTab('trades')}
            >
              매매 기록
            </button>

            {activeTab === 'chart' && (
              <div className="chart-controls">
                <label className="toggle-wrap small">
                  <input
                    type="checkbox"
                    checked={showBB}
                    onChange={e => setShowBB(e.target.checked)}
                  />
                  <span className="toggle-label">볼린저밴드</span>
                </label>
                <div className="legend">
                  <span className="leg ma5">MA5</span>
                  <span className="leg ma20">MA20</span>
                  {showBB && <span className="leg bb">BB</span>}
                </div>
              </div>
            )}
          </div>

          {activeTab === 'chart' && (
            <>
              {candleError && (
                <div className="error-banner">
                  ⚠️ {candleError}
                  {candleError.includes('장') && (
                    <span> — 장 운영시간(09:00~15:30) 외에는 데이터가 없을 수 있습니다.</span>
                  )}
                </div>
              )}

              {loadingCandles && !candles.length ? (
                <div className="chart-loading">캔들 데이터 불러오는 중...</div>
              ) : (
                <ChartView candles={candles} showBB={showBB} />
              )}

              {/* 지표 요약 바 */}
              {candles.length > 0 && (
                <div className="indicator-bar">
                  <span>MA5 <b>{indicators.ma5?.toFixed(0) ?? '—'}</b></span>
                  <span>MA20 <b>{indicators.ma20?.toFixed(0) ?? '—'}</b></span>
                  <span className={
                    indicators.rsi > 70 ? 'up' : indicators.rsi < 30 ? 'down' : ''
                  }>
                    RSI <b>{indicators.rsi?.toFixed(1) ?? '—'}</b>
                    {indicators.rsi > 70 && ' 과매수'}
                    {indicators.rsi < 30 && ' 과매도'}
                  </span>
                  <span>BB상단 <b>{indicators.bbUpper?.toFixed(0) ?? '—'}</b></span>
                  <span>BB하단 <b>{indicators.bbLower?.toFixed(0) ?? '—'}</b></span>
                  <span className="candle-count">캔들 {candles.length}개</span>
                </div>
              )}

              <Analysis
                analysis={analysis}
                onAnalyze={handleAnalyze}
                loading={loadingAnalysis}
                candles={candles}
              />
            </>
          )}

          {activeTab === 'trades' && <TradeLog />}
        </main>
      </div>
    </div>
  );
}
