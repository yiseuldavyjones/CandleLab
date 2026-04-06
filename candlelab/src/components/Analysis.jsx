export default function Analysis({ analysis, onAnalyze, loading, candles }) {
  const hasData = candles && candles.length >= 20;

  const signalClass =
    analysis?.signal === '매수'
      ? 'signal-buy'
      : analysis?.signal === '매도 고려'
      ? 'signal-sell'
      : 'signal-watch';

  const confidenceLabel = {
    높음: { cls: 'conf-high', text: '신뢰도 높음' },
    보통: { cls: 'conf-mid', text: '신뢰도 보통' },
    낮음: { cls: 'conf-low', text: '신뢰도 낮음' },
  }[analysis?.confidence] ?? null;

  return (
    <div className="analysis-panel">
      <div className="analysis-header">
        <span>AI 매매 분석</span>
        <button
          className="btn-analyze"
          onClick={onAnalyze}
          disabled={loading || !hasData}
          title={!hasData ? '캔들 데이터 20개 이상 필요' : ''}
        >
          {loading ? (
            <span className="spin">⟳</span>
          ) : (
            '분석하기'
          )}
        </button>
      </div>

      {!analysis && !loading && (
        <div className="analysis-empty">
          {hasData
            ? '"분석하기" 버튼을 눌러 AI 매매 신호를 확인하세요.'
            : '차트 데이터를 먼저 불러와주세요.'}
        </div>
      )}

      {loading && (
        <div className="analysis-loading">
          <div className="loading-dots">
            <span />
            <span />
            <span />
          </div>
          <span>Claude가 분석 중...</span>
        </div>
      )}

      {analysis && !loading && (
        <div className="analysis-result">
          <div className="analysis-signal-row">
            <span className={`signal-badge ${signalClass}`}>{analysis.signal}</span>
            {confidenceLabel && (
              <span className={`conf-badge ${confidenceLabel.cls}`}>
                {confidenceLabel.text}
              </span>
            )}
          </div>

          {analysis.reason && (
            <p className="analysis-reason">{analysis.reason}</p>
          )}

          {(analysis.targetPrice || analysis.stopLoss) && (
            <div className="analysis-levels">
              {analysis.targetPrice && (
                <div className="level-item up">
                  <span className="level-label">목표가</span>
                  <span className="level-value">
                    {Number(analysis.targetPrice).toLocaleString('ko-KR')}원
                  </span>
                </div>
              )}
              {analysis.stopLoss && (
                <div className="level-item down">
                  <span className="level-label">손절가</span>
                  <span className="level-value">
                    {Number(analysis.stopLoss).toLocaleString('ko-KR')}원
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="analysis-disclaimer">
            ※ AI 분석은 참고용입니다. 투자 결정의 책임은 본인에게 있습니다.
          </div>
        </div>
      )}
    </div>
  );
}
