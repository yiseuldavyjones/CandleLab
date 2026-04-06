import { useState } from 'react';

const EMPTY_FORM = {
  symbol: '',
  name: '',
  buyPrice: '',
  sellPrice: '',
  qty: '',
  date: new Date().toISOString().slice(0, 10),
  memo: '',
};

function calcPnL(buy, sell, qty) {
  const profit = (sell - buy) * qty;
  const pct = ((sell - buy) / buy) * 100;
  return { profit, pct };
}

export default function TradeLog() {
  const [trades, setTrades] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('kis_trades') || '[]');
    } catch {
      return [];
    }
  });
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);

  function saveTrades(updated) {
    setTrades(updated);
    localStorage.setItem('kis_trades', JSON.stringify(updated));
  }

  function addTrade(e) {
    e.preventDefault();
    const { symbol, name, buyPrice, sellPrice, qty, date, memo } = form;
    if (!buyPrice || !qty) return;
    const trade = {
      id: Date.now(),
      symbol,
      name,
      buyPrice: parseFloat(buyPrice),
      sellPrice: sellPrice ? parseFloat(sellPrice) : null,
      qty: parseInt(qty),
      date,
      memo,
    };
    saveTrades([trade, ...trades]);
    setForm(EMPTY_FORM);
    setShowForm(false);
  }

  function deleteTrade(id) {
    saveTrades(trades.filter(t => t.id !== id));
  }

  // 통계
  const closed = trades.filter(t => t.sellPrice !== null);
  const totalPnL = closed.reduce((acc, t) => acc + calcPnL(t.buyPrice, t.sellPrice, t.qty).profit, 0);
  const wins = closed.filter(t => t.sellPrice > t.buyPrice).length;
  const winRate = closed.length ? ((wins / closed.length) * 100).toFixed(0) : 0;
  const bestTrade = closed.reduce((best, t) => {
    const { profit } = calcPnL(t.buyPrice, t.sellPrice, t.qty);
    return !best || profit > best.profit ? { ...t, profit } : best;
  }, null);

  return (
    <div className="tradelog">
      {/* 요약 카드 */}
      <div className="tl-summary">
        <div className="tl-stat">
          <span className="tl-stat-label">총 손익</span>
          <span className={`tl-stat-value ${totalPnL >= 0 ? 'up' : 'down'}`}>
            {totalPnL >= 0 ? '+' : ''}{totalPnL.toLocaleString('ko-KR')}원
          </span>
        </div>
        <div className="tl-stat">
          <span className="tl-stat-label">승률</span>
          <span className="tl-stat-value">{winRate}%</span>
        </div>
        <div className="tl-stat">
          <span className="tl-stat-label">거래 수</span>
          <span className="tl-stat-value">{trades.length}</span>
        </div>
        <div className="tl-stat">
          <span className="tl-stat-label">최고 수익</span>
          <span className="tl-stat-value up">
            {bestTrade ? `${bestTrade.name || bestTrade.symbol} +${bestTrade.profit.toLocaleString('ko-KR')}원` : '—'}
          </span>
        </div>
      </div>

      {/* 추가 버튼 */}
      <div className="tl-toolbar">
        <button className="btn-primary" onClick={() => setShowForm(v => !v)}>
          {showForm ? '취소' : '+ 거래 추가'}
        </button>
      </div>

      {/* 입력 폼 */}
      {showForm && (
        <form className="tl-form" onSubmit={addTrade}>
          <div className="tl-form-row">
            <div className="form-group">
              <label>종목코드</label>
              <input value={form.symbol} onChange={e => setForm(f => ({ ...f, symbol: e.target.value }))} placeholder="005930" maxLength={6} />
            </div>
            <div className="form-group">
              <label>종목명</label>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="삼성전자" />
            </div>
            <div className="form-group">
              <label>날짜</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
          </div>
          <div className="tl-form-row">
            <div className="form-group">
              <label>매수가 *</label>
              <input type="number" value={form.buyPrice} onChange={e => setForm(f => ({ ...f, buyPrice: e.target.value }))} placeholder="0" required />
            </div>
            <div className="form-group">
              <label>매도가</label>
              <input type="number" value={form.sellPrice} onChange={e => setForm(f => ({ ...f, sellPrice: e.target.value }))} placeholder="미체결" />
            </div>
            <div className="form-group">
              <label>수량 *</label>
              <input type="number" value={form.qty} onChange={e => setForm(f => ({ ...f, qty: e.target.value }))} placeholder="0" required />
            </div>
          </div>
          <div className="form-group">
            <label>메모</label>
            <input value={form.memo} onChange={e => setForm(f => ({ ...f, memo: e.target.value }))} placeholder="매매 이유, 전략 등" />
          </div>
          <button type="submit" className="btn-primary">저장</button>
        </form>
      )}

      {/* 거래 목록 */}
      <div className="tl-table-wrap">
        {trades.length === 0 ? (
          <div className="tl-empty">거래 내역이 없습니다. 위 버튼으로 추가해보세요.</div>
        ) : (
          <table className="tl-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th>종목</th>
                <th>매수가</th>
                <th>매도가</th>
                <th>수량</th>
                <th>손익</th>
                <th>수익률</th>
                <th>메모</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {trades.map(t => {
                const closed = t.sellPrice !== null;
                const { profit, pct } = closed
                  ? calcPnL(t.buyPrice, t.sellPrice, t.qty)
                  : { profit: null, pct: null };
                return (
                  <tr key={t.id}>
                    <td>{t.date}</td>
                    <td>
                      <span className="tl-sym">{t.name || t.symbol}</span>
                      {t.symbol && t.name && <span className="tl-code">{t.symbol}</span>}
                    </td>
                    <td>{t.buyPrice.toLocaleString('ko-KR')}</td>
                    <td>{t.sellPrice ? t.sellPrice.toLocaleString('ko-KR') : <span className="tl-open">보유중</span>}</td>
                    <td>{t.qty.toLocaleString('ko-KR')}</td>
                    <td className={closed ? (profit >= 0 ? 'up' : 'down') : ''}>
                      {closed ? `${profit >= 0 ? '+' : ''}${profit.toLocaleString('ko-KR')}` : '—'}
                    </td>
                    <td className={closed ? (pct >= 0 ? 'up' : 'down') : ''}>
                      {closed ? `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%` : '—'}
                    </td>
                    <td className="tl-memo">{t.memo}</td>
                    <td>
                      <button className="tl-del" onClick={() => deleteTrade(t.id)} title="삭제">×</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
