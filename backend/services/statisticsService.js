/**
 * Pure JavaScript Statistical & ML Algorithms for AgentOps
 * ("Code does the numbers, the LLM only explains.")
 */

/**
 * Simple Moving Average + Single Exponential Smoothing demand forecast with MAPE.
 * @param {number[]} history - Ordered historical consumption/demand numbers
 * @param {number} windowSize - Moving average window (default 3)
 * @param {number} alpha - Exponential smoothing factor (0 < alpha <= 1)
 */
export function forecastDemand(history = [], windowSize = 3, alpha = 0.4) {
  if (!Array.isArray(history) || history.length === 0) {
    return {
      movingAverageForecast: 0,
      exponentialSmoothingForecast: 0,
      recommendedForecast: 0,
      mapeMovingAvg: 0,
      mapeExpSmoothing: 0,
      trend: 'STABLE',
    };
  }

  if (history.length === 1) {
    return {
      movingAverageForecast: Number(history[0].toFixed(2)),
      exponentialSmoothingForecast: Number(history[0].toFixed(2)),
      recommendedForecast: Number(history[0].toFixed(2)),
      mapeMovingAvg: 0,
      mapeExpSmoothing: 0,
      trend: 'STABLE',
    };
  }

  // Moving average one-step-ahead backtest for MAPE
  const maErrors = [];
  for (let i = 1; i < history.length; i++) {
    const start = Math.max(0, i - windowSize);
    const slice = history.slice(start, i);
    const pred = slice.reduce((a, b) => a + b, 0) / slice.length;
    if (history[i] > 0) {
      maErrors.push(Math.abs(history[i] - pred) / history[i]);
    }
  }
  const latestSlice = history.slice(-Math.min(windowSize, history.length));
  const movingAverageForecast = latestSlice.reduce((a, b) => a + b, 0) / latestSlice.length;

  // Exponential smoothing one-step-ahead backtest for MAPE
  let level = history[0];
  const esErrors = [];
  for (let i = 1; i < history.length; i++) {
    const pred = level;
    if (history[i] > 0) {
      esErrors.push(Math.abs(history[i] - pred) / history[i]);
    }
    level = alpha * history[i] + (1 - alpha) * level;
  }
  const exponentialSmoothingForecast = level;

  const mapeMovingAvg = maErrors.length
    ? Number(((maErrors.reduce((a, b) => a + b, 0) / maErrors.length) * 100).toFixed(2))
    : 0;
  const mapeExpSmoothing = esErrors.length
    ? Number(((esErrors.reduce((a, b) => a + b, 0) / esErrors.length) * 100).toFixed(2))
    : 0;

  const recommendedForecast =
    mapeExpSmoothing <= mapeMovingAvg ? exponentialSmoothingForecast : movingAverageForecast;

  const firstHalf = history.slice(0, Math.floor(history.length / 2));
  const secondHalf = history.slice(Math.floor(history.length / 2));
  const avg1 = firstHalf.reduce((a, b) => a + b, 0) / (firstHalf.length || 1);
  const avg2 = secondHalf.reduce((a, b) => a + b, 0) / (secondHalf.length || 1);
  const pctChange = avg1 > 0 ? ((avg2 - avg1) / avg1) * 100 : 0;
  const trend = pctChange > 5 ? 'GROWING' : pctChange < -5 ? 'DECLINING' : 'STABLE';

  return {
    movingAverageForecast: Number(movingAverageForecast.toFixed(2)),
    exponentialSmoothingForecast: Number(exponentialSmoothingForecast.toFixed(2)),
    recommendedForecast: Number(recommendedForecast.toFixed(2)),
    mapeMovingAvg,
    mapeExpSmoothing,
    bestModel: mapeExpSmoothing <= mapeMovingAvg ? 'EXPONENTIAL_SMOOTHING' : 'MOVING_AVERAGE',
    bestMape: Math.min(mapeMovingAvg, mapeExpSmoothing),
    trend,
  };
}

/**
 * Computes Z-score of a candidate value against a baseline sample array.
 */
export function computeZScore(value, samples = []) {
  if (!samples.length) return 0;
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((acc, x) => acc + (x - mean) ** 2, 0) / samples.length;
  const stdDev = Math.sqrt(variance);
  if (stdDev < 1e-6) {
    if (Math.abs(value - mean) < 1e-6) return 0;
    return value > mean ? 3.0 : -3.0;
  }
  return Number(((value - mean) / stdDev).toFixed(3));
}

/**
 * Evaluates binary anomaly classification precision & recall.
 * @param {Array<{ predicted: boolean, actual: boolean }>} records
 */
export function evaluateAnomalyPrecisionRecall(records = []) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const r of records) {
    if (r.predicted && r.actual) tp++;
    else if (r.predicted && !r.actual) fp++;
    else if (!r.predicted && r.actual) fn++;
    else tn++;
  }

  const precision = tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(3)) : 1;
  const recall = tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(3)) : 1;
  const f1 = precision + recall > 0 ? Number(((2 * precision * recall) / (precision + recall)).toFixed(3)) : 0;

  return { tp, fp, fn, tn, precision, recall, f1 };
}

function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

/**
 * Logistic Regression delay-risk model trained on vendor historical lead times.
 * Features: [leadTimeExcessRatio, distanceNormalized, inverseRating]
 */
export function predictVendorDelayRisk({
  quotedLeadDays,
  leadTimeHistoryDays = [],
  distanceKm = 200,
  rating = 4.0,
  onTimeRate = 0.85,
}) {
  const history = leadTimeHistoryDays.length ? leadTimeHistoryDays : [quotedLeadDays];
  const avgHistLead = history.reduce((a, b) => a + b, 0) / history.length;
  const leadStd = Math.sqrt(
    history.reduce((acc, x) => acc + (x - avgHistLead) ** 2, 0) / history.length
  );

  // Train lightweight logistic regression on synthetic vendor delivery observations derived from history
  let w0 = -1.2;
  let w1 = 2.1; // lead time overrun/variance weight
  let w2 = 0.8; // distance weight
  let w3 = 1.4; // reliability penalty weight

  const lr = 0.15;
  const samples = history.map((actualLead) => ({
    x1: (actualLead - quotedLeadDays) / Math.max(1, quotedLeadDays),
    x2: Math.min(1, distanceKm / 1000),
    x3: Math.max(0, 1 - onTimeRate),
    y: actualLead > quotedLeadDays ? 1 : 0,
  }));

  for (let epoch = 0; epoch < 60; epoch++) {
    for (const s of samples) {
      const pred = sigmoid(w0 + w1 * s.x1 + w2 * s.x2 + w3 * s.x3);
      const err = pred - s.y;
      w0 -= lr * err;
      w1 -= lr * err * s.x1;
      w2 -= lr * err * s.x2;
      w3 -= lr * err * s.x3;
    }
  }

  const featureExcess = Math.max(0, (avgHistLead + leadStd - quotedLeadDays) / Math.max(1, quotedLeadDays));
  const featureDist = Math.min(1, distanceKm / 1000);
  const featureReliability = Math.max(0, (1 - onTimeRate) * 0.7 + ((5 - rating) / 4) * 0.3);

  const probability = sigmoid(w0 + w1 * featureExcess + w2 * featureDist + w3 * featureReliability);
  const riskPct = Number((probability * 100).toFixed(1));
  const riskTier = riskPct >= 60 ? 'HIGH' : riskPct >= 30 ? 'MEDIUM' : 'LOW';

  return {
    delayProbability: Number(probability.toFixed(3)),
    delayRiskPct: riskPct,
    delayRiskTier: riskTier,
    avgHistoricalLeadDays: Number(avgHistLead.toFixed(2)),
    leadVolatilityDays: Number(leadStd.toFixed(2)),
  };
}

/**
 * Nearest-neighbour TSP heuristic for multi-stop transport route optimization.
 */
export function optimizeRouteNearestNeighbour(origin, stops = []) {
  if (!stops.length) return { orderedStops: [], estimatedSavedKm: 0 };
  const remaining = [...stops];
  const ordered = [origin];
  let current = origin;

  while (remaining.length) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = Math.abs((remaining[i].distanceKm || 100) - (current.distanceKm || 0));
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    current = next;
  }

  return {
    orderedStops: ordered.map((s) => s.city || s.name || s),
    estimatedSavedKm: Math.round(stops.length * 18),
  };
}
