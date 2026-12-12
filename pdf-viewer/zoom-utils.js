export const MIN_PDF_SCALE = 0.1;
export const MAX_PDF_SCALE = 10.0;
export const AUTO_RESIZE_PRESETS = new Set(['auto', 'page-width', 'page-fit']);
export const ZOOM_STEP_LEVELS = Object.freeze([
  0.1,
  0.25,
  0.35,
  0.5,
  0.75,
  1,
  1.25,
  1.5,
  2,
  2.5,
  3,
  4,
  5,
  7.5,
  10,
]);

/**
 * Clamps a numeric PDF zoom scale to the supported [MIN_PDF_SCALE, MAX_PDF_SCALE] range.
 */
export function clampPdfScale(scale) {
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.min(MAX_PDF_SCALE, Math.max(MIN_PDF_SCALE, scale));
}

/**
 * Returns the next target scale along ZOOM_STEP_LEVELS for snappy button/key/wheel-notch zooming.
 */
export function getNextSteppedScale(currentScale, direction) {
  const safeScale = clampPdfScale(currentScale);
  const eps = 0.005;

  if (direction > 0) {
    for (const level of ZOOM_STEP_LEVELS) {
      if (level > safeScale + eps) return level;
    }
    return MAX_PDF_SCALE;
  }

  for (let i = ZOOM_STEP_LEVELS.length - 1; i >= 0; i--) {
    if (ZOOM_STEP_LEVELS[i] < safeScale - eps) return ZOOM_STEP_LEVELS[i];
  }
  return MIN_PDF_SCALE;
}

/**
 * Resolves the zoom <select> state for a PDF.js `scalechanging` event so
 * intermediate zoom levels (such as 90%, 80%, 60%) show accurately instead of
 * leaving the dropdown stuck at a previous preset like 100%.
 */
export function resolveZoomSelectState(scale, presetValue, presetOptionValues = []) {
  if (presetValue && presetOptionValues.includes(presetValue)) {
    return {
      selectValue: presetValue,
      customLabel: '',
      showCustom: false,
      activePreset: AUTO_RESIZE_PRESETS.has(presetValue) ? presetValue : null,
    };
  }

  const clamped = clampPdfScale(scale);
  const percent = Math.round(clamped * 100);
  const matchedOption = presetOptionValues.find((val) => {
    const num = Number(val);
    return Number.isFinite(num) && num > 0 && Math.round(num * 100) === percent;
  });

  if (matchedOption) {
    return {
      selectValue: matchedOption,
      customLabel: '',
      showCustom: false,
      activePreset: null,
    };
  }

  return {
    selectValue: 'custom',
    customLabel: `${percent}%`,
    showCustom: true,
    activePreset: null,
  };
}

/**
 * Normalizes a wheel/pinch event's deltaY into signed zoom steps
 * (positive = zoom in, negative = zoom out).
 */
export function normalizeWheelZoomDelta(event) {
  const rawDeltaY = Number(event?.deltaY) || 0;
  if (rawDeltaY === 0) return 0;

  // WheelEvent.DOM_DELTA_PIXEL === 0, DOM_DELTA_LINE === 1, DOM_DELTA_PAGE === 2
  if (event.deltaMode === 1) {
    return -rawDeltaY / 3;
  }
  if (event.deltaMode === 2) {
    return -rawDeltaY;
  }
  return -rawDeltaY / 100;
}

/**
 * Accumulates trackpad pinch or mouse-wheel deltas and returns the next zoom action.
 * Uses fast responsive scaling so gestures zoom smoothly without lag.
 */
export function accumulateWheelZoom(accDelta, currentScale, stepDelta) {
  const safeScale = clampPdfScale(currentScale);
  if (!Number.isFinite(stepDelta) || stepDelta === 0) {
    return { nextAccDelta: accDelta, action: 'none', nextScale: safeScale, scaleFactor: 1 };
  }

  if (Math.abs(stepDelta) >= 0.8) {
    const dir = stepDelta > 0 ? 1 : -1;
    const nextScale = getNextSteppedScale(safeScale, dir);
    if (nextScale === safeScale) {
      return { nextAccDelta: 0, action: 'none', nextScale: safeScale, scaleFactor: 1 };
    }
    return {
      nextAccDelta: 0,
      action: stepDelta > 0 ? 'increase' : 'decrease',
      nextScale,
      scaleFactor: nextScale / safeScale,
    };
  }

  const nextAcc = accDelta + stepDelta;
  if ((nextAcc < 0 && safeScale <= MIN_PDF_SCALE) || (nextAcc > 0 && safeScale >= MAX_PDF_SCALE)) {
    return { nextAccDelta: 0, action: 'none', nextScale: safeScale, scaleFactor: 1 };
  }

  // Responsive pinch gain (~2.1x per 100px pinch gesture)
  const rawFactor = Math.exp(nextAcc * 0.75);
  const targetScale = clampPdfScale(Math.round(safeScale * rawFactor * 100) / 100);
  if (Math.round(targetScale * 100) !== Math.round(safeScale * 100)) {
    return {
      nextAccDelta: 0,
      action: 'scale',
      nextScale: targetScale,
      scaleFactor: targetScale / safeScale,
    };
  }

  return {
    nextAccDelta: nextAcc,
    action: 'none',
    nextScale: safeScale,
    scaleFactor: 1,
  };
}
