import { useState } from 'react';

export default function ApiSetup({ onConnect }) {
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [claudeKey, setClaudeKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleConnect(e) {
    e.preventDefault();
    if (!appKey.trim() || !appSecret.trim()) {
      setError('App Key와 App Secret을 입력해주세요.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/connect', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ appKey: appKey.trim(), appSecret: appSecret.trim() }),
      });
      const text = await res.text();
      if (!text) throw new Error('서버에 연결할 수 없습니다. 서버가 실행 중인지 확인해주세요. (node server/server.js)');
      let data;
      try { data = JSON.parse(text); } catch { throw new Error('서버 응답이 올바르지 않습니다.'); }
      if (!res.ok) throw new Error(data.error || '연결 실패');
      onConnect({ appKey: appKey.trim(), appSecret: appSecret.trim(), claudeKey: claudeKey.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="setup-overlay">
      <div className="setup-card">
        <div className="setup-logo">🕯️ CandleLab</div>
        <h2>API 키 설정</h2>
        <p className="setup-desc">
          한국투자증권 모의투자 Open API 키를 입력하세요.<br />
          키는 브라우저 localStorage에만 저장됩니다.
        </p>

        <form onSubmit={handleConnect}>
          <div className="form-group">
            <label>KIS App Key *</label>
            <input
              type="text"
              value={appKey}
              onChange={e => setAppKey(e.target.value)}
              placeholder="PSxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              autoComplete="off"
            />
          </div>

          <div className="form-group">
            <label>KIS App Secret *</label>
            <input
              type="password"
              value={appSecret}
              onChange={e => setAppSecret(e.target.value)}
              placeholder="App Secret 입력"
              autoComplete="off"
            />
          </div>

          <div className="form-group">
            <label>
              Anthropic API Key{' '}
              <span className="optional">(선택 — AI 분석 기능)</span>
            </label>
            <input
              type="password"
              value={claudeKey}
              onChange={e => setClaudeKey(e.target.value)}
              placeholder="sk-ant-... (없으면 서버 .env 사용)"
              autoComplete="off"
            />
          </div>

          {error && <div className="error-msg">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? '연결 중...' : '연결하기'}
          </button>
        </form>

        <div className="setup-hint">
          <strong>키 발급 방법</strong>
          <ol>
            <li>한국투자증권 앱 → 계좌개설 → 모의투자 신청</li>
            <li>
              <a href="https://apiportal.koreainvestment.com" target="_blank" rel="noreferrer">
                apiportal.koreainvestment.com
              </a>{' '}
              접속 → 앱 등록
            </li>
            <li>발급된 App Key / App Secret 입력</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
