const express = require('express');
const cors = require('cors');
const axios = require('axios');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// 한국투자증권 모의투자 API
const KIS_BASE = 'https://openapivts.koreainvestment.com:29443';

// 토큰 캐시 (appKey별로 관리)
const tokenCache = new Map();

async function getToken(appKey, appSecret) {
  const cached = tokenCache.get(appKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const res = await axios.post(
    `${KIS_BASE}/oauth2/tokenP`,
    {
      grant_type: 'client_credentials',
      appkey: appKey,
      appsecret: appSecret,
    },
    { headers: { 'content-type': 'application/json' } }
  );

  const token = res.data.access_token;
  const expiresAt = Date.now() + (res.data.expires_in - 300) * 1000;
  tokenCache.set(appKey, { token, expiresAt });
  console.log(`[Token] ${appKey.substring(0, 8)}... 발급 완료`);
  return token;
}

// KST 시간을 lightweight-charts용 Unix 타임스탬프로 변환
// KST를 그대로 UTC처럼 취급 → 차트에 KST 시간이 표시됨
function toTimestamp(date, time) {
  const y = parseInt(date.substring(0, 4));
  const mo = parseInt(date.substring(4, 6)) - 1;
  const d = parseInt(date.substring(6, 8));
  const h = parseInt(time.substring(0, 2));
  const mi = parseInt(time.substring(2, 4));
  const s = parseInt(time.substring(4, 6));
  return Math.floor(Date.UTC(y, mo, d, h, mi, s) / 1000);
}

// ─── 헬스체크 ───────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ─── 토큰 연결 테스트 ────────────────────────────────
app.post('/api/connect', async (req, res) => {
  const { appKey, appSecret } = req.body;
  if (!appKey || !appSecret) {
    return res.status(400).json({ error: 'appKey, appSecret 필요' });
  }
  try {
    await getToken(appKey, appSecret);
    res.json({ success: true });
  } catch (err) {
    console.error('[Connect Error]', err.response?.data || err.message);
    res.status(401).json({ error: err.response?.data?.msg1 || '인증 실패' });
  }
});

// ─── 1분봉 캔들 데이터 ────────────────────────────────
app.get('/api/candles', async (req, res) => {
  const { symbol, appKey, appSecret } = req.query;
  if (!symbol || !appKey || !appSecret) {
    return res.status(400).json({ error: 'symbol, appKey, appSecret 필요' });
  }

  try {
    const token = await getToken(appKey, appSecret);

    const now = new Date();
    // KST 현재 시간 계산 (UTC+9)
    const kstNow = new Date(now.getTime() + 9 * 3600 * 1000);
    const h = String(kstNow.getUTCHours()).padStart(2, '0');
    const m = String(kstNow.getUTCMinutes()).padStart(2, '0');
    const inputHour = `${h}${m}00`;

    const response = await axios.get(
      `${KIS_BASE}/uapi/domestic-stock/v1/quotations/inquire-time-itemchartprice`,
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
          appkey: appKey,
          appsecret: appSecret,
          tr_id: 'FHKST03010200',
        },
        params: {
          FID_ETC_CLS_CODE: '',
          FID_INPUT_ISCD: symbol,
          FID_INPUT_HOUR_1: inputHour,
          FID_PW_DATA_INCU_YN: 'Y',
        },
      }
    );

    const raw = response.data.output2 || [];
    // KIS는 최신 순으로 반환 → 오름차순으로 뒤집기
    const candles = raw
      .filter(c => c.stck_oprc && c.stck_prpr)
      .map(c => ({
        timestamp: toTimestamp(c.stck_bsop_date, c.stck_cntg_hour),
        date: c.stck_bsop_date,
        time: c.stck_cntg_hour,
        open: parseFloat(c.stck_oprc),
        high: parseFloat(c.stck_hgpr),
        low: parseFloat(c.stck_lwpr),
        close: parseFloat(c.stck_prpr),
        volume: parseInt(c.cntg_vol) || 0,
      }))
      .reverse();

    res.json({ data: candles });
  } catch (err) {
    console.error('[Candles Error]', err.response?.data || err.message);
    res.status(500).json({ error: err.response?.data?.msg1 || err.message });
  }
});

// ─── 현재가 조회 ──────────────────────────────────────
app.get('/api/price', async (req, res) => {
  const { symbol, appKey, appSecret } = req.query;
  if (!symbol || !appKey || !appSecret) {
    return res.status(400).json({ error: 'symbol, appKey, appSecret 필요' });
  }

  try {
    const token = await getToken(appKey, appSecret);
    const response = await axios.get(
      `${KIS_BASE}/uapi/domestic-stock/v1/quotations/inquire-price`,
      {
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
          appkey: appKey,
          appsecret: appSecret,
          tr_id: 'FHKST01010100',
        },
        params: {
          FID_COND_MRKT_DIV_CODE: 'J',
          FID_INPUT_ISCD: symbol,
        },
      }
    );

    const o = response.data.output;
    res.json({
      name: o.hts_kor_isnm,
      price: parseFloat(o.stck_prpr),
      change: parseFloat(o.prdy_vrss),
      changePct: parseFloat(o.prdy_ctrt),
      volume: parseInt(o.acml_vol) || 0,
      high: parseFloat(o.stck_hgpr),
      low: parseFloat(o.stck_lwpr),
      open: parseFloat(o.stck_oprc),
    });
  } catch (err) {
    console.error('[Price Error]', err.response?.data || err.message);
    res.status(500).json({ error: err.response?.data?.msg1 || err.message });
  }
});

// ─── Claude AI 매매 분석 ──────────────────────────────
app.post('/api/analyze', async (req, res) => {
  const { candles, symbol, stockName, indicators, claudeKey } = req.body;

  const ANTHROPIC_KEY = claudeKey || process.env.ANTHROPIC_API_KEY;
  if (!ANTHROPIC_KEY) {
    return res.json({
      signal: '분석 불가',
      reason:
        'Anthropic API 키가 없습니다. 설정에서 Claude API 키를 입력하거나 server/.env에 ANTHROPIC_API_KEY를 추가해주세요.',
      targetPrice: null,
      stopLoss: null,
    });
  }

  try {
    const recent = candles.slice(-20);
    const last = recent[recent.length - 1];

    const prompt = `당신은 주식 기술적 분석 전문가입니다. 국내 주식 1분봉 데이터를 분석해주세요.

종목: ${stockName} (${symbol})
현재가: ${last?.close?.toLocaleString('ko-KR')}원

최근 20개 1분봉:
${recent.map(c => `  ${c.time.substring(0,2)}:${c.time.substring(2,4)} 시${c.open} 고${c.high} 저${c.low} 종${c.close} 거래량${c.volume}`).join('\n')}

기술적 지표 (현재):
- MA5: ${indicators.ma5?.toFixed(0) ?? 'N/A'}
- MA20: ${indicators.ma20?.toFixed(0) ?? 'N/A'}
- RSI(14): ${indicators.rsi?.toFixed(1) ?? 'N/A'}
- 볼린저밴드: 상단 ${indicators.bbUpper?.toFixed(0) ?? 'N/A'} / 중간 ${indicators.bbMiddle?.toFixed(0) ?? 'N/A'} / 하단 ${indicators.bbLower?.toFixed(0) ?? 'N/A'}

다음 JSON 형식으로만 응답 (코드블록 없이):
{
  "signal": "매수" | "관망" | "매도 고려",
  "reason": "2~3문장 분석 근거",
  "targetPrice": 목표가_숫자_또는_null,
  "stopLoss": 손절가_숫자_또는_null,
  "confidence": "높음" | "보통" | "낮음"
}`;

    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 600,
        messages: [{ role: 'user', content: prompt }],
      },
      {
        headers: {
          'x-api-key': ANTHROPIC_KEY,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
      }
    );

    const text = response.data.content[0].text.trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      res.json(JSON.parse(match[0]));
    } else {
      res.json({ signal: '관망', reason: text, targetPrice: null, stopLoss: null, confidence: '낮음' });
    }
  } catch (err) {
    console.error('[Analyze Error]', err.response?.data || err.message);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`\n🕯️  CandleLab 서버 실행 중: http://localhost:${PORT}`);
  console.log(`   Claude AI: ${process.env.ANTHROPIC_API_KEY ? '✅ 키 감지됨' : '⚠️  ANTHROPIC_API_KEY 없음 (UI에서 입력 가능)'}`);
  console.log(`\n   React 앱은 별도 터미널에서: cd candlelab && npm run dev\n`);
});
