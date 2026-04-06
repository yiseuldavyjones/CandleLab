import { useEffect, useRef } from 'react';
import { createChart, CrosshairMode } from 'lightweight-charts';
import { calculateMA, calculateRSI, calculateBB } from '../utils/indicators.js';

const CHART_COLORS = {
  bg: '#0d1117',
  text: '#8b949e',
  grid: '#21262d',
  border: '#30363d',
  up: '#3fb950',
  down: '#f85149',
  ma5: '#58a6ff',
  ma20: '#f0883e',
  bbUpper: '#bc8cff',
  bbLower: '#bc8cff',
  rsi: '#bc8cff',
};

export default function ChartView({ candles, showBB }) {
  const mainRef = useRef(null);
  const rsiRef = useRef(null);

  const chartRef = useRef(null);
  const rsiChartRef = useRef(null);
  const seriesRef = useRef({});

  // 차트 초기화 (마운트 시 1회)
  useEffect(() => {
    if (!mainRef.current || !rsiRef.current) return;

    // ── 메인 차트 ──────────────────────────────────────
    const chart = createChart(mainRef.current, {
      width: mainRef.current.clientWidth,
      height: 360,
      layout: { background: { color: CHART_COLORS.bg }, textColor: CHART_COLORS.text },
      grid: {
        vertLines: { color: CHART_COLORS.grid },
        horzLines: { color: CHART_COLORS.grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: CHART_COLORS.border,
        tickMarkFormatter: ts => {
          const d = new Date(ts * 1000);
          // timestamp는 KST를 UTC처럼 저장했으므로 UTC 시간이 KST 표시값
          const h = String(d.getUTCHours()).padStart(2, '0');
          const m = String(d.getUTCMinutes()).padStart(2, '0');
          return `${h}:${m}`;
        },
      },
      rightPriceScale: { borderColor: CHART_COLORS.border },
      handleScroll: true,
      handleScale: true,
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: CHART_COLORS.up,
      downColor: CHART_COLORS.down,
      borderUpColor: CHART_COLORS.up,
      borderDownColor: CHART_COLORS.down,
      wickUpColor: CHART_COLORS.up,
      wickDownColor: CHART_COLORS.down,
    });

    const ma5Series = chart.addLineSeries({
      color: CHART_COLORS.ma5,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ma20Series = chart.addLineSeries({
      color: CHART_COLORS.ma20,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const bbUpperSeries = chart.addLineSeries({
      color: CHART_COLORS.bbUpper,
      lineWidth: 1,
      lineStyle: 2, // dashed
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const bbLowerSeries = chart.addLineSeries({
      color: CHART_COLORS.bbLower,
      lineWidth: 1,
      lineStyle: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    // ── RSI 차트 ────────────────────────────────────────
    const rsiChart = createChart(rsiRef.current, {
      width: rsiRef.current.clientWidth,
      height: 120,
      layout: { background: { color: CHART_COLORS.bg }, textColor: CHART_COLORS.text },
      grid: {
        vertLines: { color: CHART_COLORS.grid },
        horzLines: { color: CHART_COLORS.grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        borderColor: CHART_COLORS.border,
        tickMarkFormatter: ts => {
          const d = new Date(ts * 1000);
          const h = String(d.getUTCHours()).padStart(2, '0');
          const m = String(d.getUTCMinutes()).padStart(2, '0');
          return `${h}:${m}`;
        },
      },
      rightPriceScale: {
        borderColor: CHART_COLORS.border,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
    });

    const rsiSeries = rsiChart.addLineSeries({
      color: CHART_COLORS.rsi,
      lineWidth: 1.5,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    rsiSeries.createPriceLine({ price: 70, color: CHART_COLORS.down, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '과매수' });
    rsiSeries.createPriceLine({ price: 30, color: CHART_COLORS.up,   lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: '과매도' });

    // 두 차트 시간축 동기화
    let syncing = false;
    chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (syncing || !range) return;
      syncing = true;
      rsiChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    });
    rsiChart.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (syncing || !range) return;
      syncing = true;
      chart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    });

    // 반응형 리사이즈
    const ro = new ResizeObserver(() => {
      if (mainRef.current) chart.applyOptions({ width: mainRef.current.clientWidth });
      if (rsiRef.current)  rsiChart.applyOptions({ width: rsiRef.current.clientWidth });
    });
    ro.observe(mainRef.current);

    chartRef.current = chart;
    rsiChartRef.current = rsiChart;
    seriesRef.current = { candleSeries, ma5Series, ma20Series, bbUpperSeries, bbLowerSeries, rsiSeries };

    return () => {
      ro.disconnect();
      chart.remove();
      rsiChart.remove();
    };
  }, []);

  // 데이터 업데이트
  useEffect(() => {
    const s = seriesRef.current;
    if (!candles.length || !s.candleSeries) return;

    const ohlcv = candles.map(c => ({
      time: c.timestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    s.candleSeries.setData(ohlcv);
    s.ma5Series.setData(calculateMA(candles, 5));
    s.ma20Series.setData(calculateMA(candles, 20));
    s.rsiSeries.setData(calculateRSI(candles, 14));

    const bb = calculateBB(candles, 20);
    if (showBB) {
      s.bbUpperSeries.setData(bb.map(b => ({ time: b.time, value: b.upper })));
      s.bbLowerSeries.setData(bb.map(b => ({ time: b.time, value: b.lower })));
    } else {
      s.bbUpperSeries.setData([]);
      s.bbLowerSeries.setData([]);
    }

    chartRef.current?.timeScale().fitContent();
    rsiChartRef.current?.timeScale().fitContent();
  }, [candles, showBB]);

  return (
    <div className="chart-wrap">
      <div ref={mainRef} className="chart-main" />
      <div className="chart-rsi-label">RSI (14)</div>
      <div ref={rsiRef} className="chart-rsi" />
    </div>
  );
}
