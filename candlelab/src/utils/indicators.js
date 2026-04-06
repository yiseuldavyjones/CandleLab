/**
 * 이동평균선 (MA)
 * @param {Array} candles - 캔들 배열 (timestamp, close 필드 필요)
 * @param {number} period
 * @returns {Array} [{ time, value }]
 */
export function calculateMA(candles, period) {
  const result = [];
  for (let i = period - 1; i < candles.length; i++) {
    const sum = candles
      .slice(i - period + 1, i + 1)
      .reduce((acc, c) => acc + c.close, 0);
    result.push({ time: candles[i].timestamp, value: sum / period });
  }
  return result;
}

/**
 * RSI (Relative Strength Index)
 * @param {Array} candles
 * @param {number} period 기본 14
 * @returns {Array} [{ time, value }]
 */
export function calculateRSI(candles, period = 14) {
  if (candles.length < period + 1) return [];

  const result = [];
  let avgGain = 0;
  let avgLoss = 0;

  // 초기 avgGain/avgLoss 계산
  for (let i = 1; i <= period; i++) {
    const change = candles[i].close - candles[i - 1].close;
    if (change > 0) avgGain += change;
    else avgLoss -= change;
  }
  avgGain /= period;
  avgLoss /= period;

  const rs0 = avgGain / (avgLoss || 0.0001);
  result.push({ time: candles[period].timestamp, value: 100 - 100 / (1 + rs0) });

  // Wilder 평활화
  for (let i = period + 1; i < candles.length; i++) {
    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rs = avgGain / (avgLoss || 0.0001);
    result.push({ time: candles[i].timestamp, value: 100 - 100 / (1 + rs) });
  }

  return result;
}

/**
 * 볼린저 밴드
 * @param {Array} candles
 * @param {number} period 기본 20
 * @param {number} mult 표준편차 배수, 기본 2
 * @returns {Array} [{ time, upper, middle, lower }]
 */
export function calculateBB(candles, period = 20, mult = 2) {
  const result = [];
  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((acc, c) => acc + c.close, 0) / period;
    const variance = slice.reduce((acc, c) => acc + (c.close - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    result.push({
      time: candles[i].timestamp,
      upper: mean + mult * std,
      middle: mean,
      lower: mean - mult * std,
    });
  }
  return result;
}

/**
 * 현재 지표값 (분석용 스냅샷)
 */
export function getLatestIndicators(candles) {
  if (candles.length < 20) return {};
  const ma5 = calculateMA(candles, 5);
  const ma20 = calculateMA(candles, 20);
  const rsi = calculateRSI(candles, 14);
  const bb = calculateBB(candles, 20);
  return {
    ma5: ma5.at(-1)?.value ?? null,
    ma20: ma20.at(-1)?.value ?? null,
    rsi: rsi.at(-1)?.value ?? null,
    bbUpper: bb.at(-1)?.upper ?? null,
    bbMiddle: bb.at(-1)?.middle ?? null,
    bbLower: bb.at(-1)?.lower ?? null,
  };
}
