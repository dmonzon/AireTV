export type NavDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface SpatialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SpatialCandidate<T> {
  item: T;
  rect: SpatialRect;
}

/**
 * Pure 2-pass geometric spatial focus selector (decoupled from DOM for unit tests).
 * Pass 1 prefers aligned neighbors in the same row/column;
 * Pass 2 falls back to any directional neighbor so D-Pad never hits dead ends.
 */
export function selectSpatialTarget<T>(
  from: SpatialRect,
  candidates: SpatialCandidate<T>[],
  direction: NavDirection
): T | null {
  if (candidates.length === 0) return null;

  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  const horizontal = direction === 'LEFT' || direction === 'RIGHT';
  const fromCrossSpan = horizontal ? from.height : from.width;

  let strictBest: T | null = null;
  let strictBestScore = Number.POSITIVE_INFINITY;

  let wideBest: T | null = null;
  let wideBestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < candidates.length; i++) {
    const { item, rect } = candidates[i];
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let primary = 0;
    let secondary = 0;
    let crossOverlap = false;

    if (direction === 'RIGHT') {
      if (dx <= 2) continue;
      if (rect.left < from.left + 2 && rect.right <= from.right + 2) continue;
      primary = Math.max(1, rect.left >= from.right - 4 ? rect.left - from.right : dx);
      secondary = Math.abs(dy);
      crossOverlap = rect.bottom >= from.top - 12 && rect.top <= from.bottom + 12;
    } else if (direction === 'LEFT') {
      if (dx >= -2) continue;
      if (rect.right > from.right - 2 && rect.left >= from.left - 2) continue;
      primary = Math.max(1, from.left >= rect.right - 4 ? from.left - rect.right : -dx);
      secondary = Math.abs(dy);
      crossOverlap = rect.bottom >= from.top - 12 && rect.top <= from.bottom + 12;
    } else if (direction === 'DOWN') {
      if (dy <= 2) continue;
      if (rect.top < from.top + 2 && rect.bottom <= from.bottom + 2) continue;
      primary = Math.max(1, rect.top >= from.bottom - 4 ? rect.top - from.bottom : dy);
      secondary = Math.abs(dx);
      crossOverlap = rect.right >= from.left - 12 && rect.left <= from.right + 12;
    } else {
      if (dy >= -2) continue;
      if (rect.bottom > from.bottom - 2 && rect.top >= from.top - 2) continue;
      primary = Math.max(1, from.top >= rect.bottom - 4 ? from.top - rect.bottom : -dy);
      secondary = Math.abs(dx);
      crossOverlap = rect.right >= from.left - 12 && rect.left <= from.right + 12;
    }

    const candCrossSpan = horizontal ? rect.height : rect.width;
    const alignedThreshold = Math.max(fromCrossSpan, candCrossSpan) * 1.1 + 56;

    if (crossOverlap || secondary <= alignedThreshold) {
      const strictScore = primary + secondary * 2.4;
      if (strictScore < strictBestScore) {
        strictBestScore = strictScore;
        strictBest = item;
      }
    }

    const wideScore = primary + secondary * 0.65;
    if (wideScore < wideBestScore) {
      wideBestScore = wideScore;
      wideBest = item;
    }
  }

  return strictBest ?? wideBest;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') {
    return false;
  }
  // Ensure no ancestor container is hidden with opacity:0 / pointer-events:none (e.g. hidden OSD)
  let parent = el.parentElement;
  while (parent && parent !== document.body) {
    const pStyle = window.getComputedStyle(parent);
    if (
      pStyle.display === 'none' ||
      pStyle.visibility === 'hidden' ||
      pStyle.opacity === '0' ||
      pStyle.pointerEvents === 'none'
    ) {
      return false;
    }
    parent = parent.parentElement;
  }
  return true;
}

function getActiveFocusScope(): HTMLElement | null {
  const scopes = document.querySelectorAll<HTMLElement>('[data-tv-focus-scope="active"]');
  for (let i = scopes.length - 1; i >= 0; i--) {
    const scope = scopes[i];
    const rect = scope.getBoundingClientRect();
    if (rect.width >= 4 && rect.height >= 4) {
      const style = window.getComputedStyle(scope);
      if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
        return scope;
      }
    }
  }
  return null;
}

export function focusTvElement(el: HTMLElement | null): HTMLElement | null {
  if (!el || !isElementVisible(el)) return null;
  const prev = document.querySelectorAll<HTMLElement>('[data-tv-focused="true"]');
  for (let i = 0; i < prev.length; i++) {
    if (prev[i] !== el) {
      prev[i].removeAttribute('data-tv-focused');
    }
  }
  el.setAttribute('data-tv-focused', 'true');
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  // Instant snap scroll avoids animation lag during rapid D-Pad presses on Tizen 5.5 TVs
  try {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  } catch {
    try {
      el.scrollIntoView(false);
    } catch {
      // Ignore scroll failures on detached elements
    }
  }
  return el;
}

function getVisibleCandidates(container?: HTMLElement | null): HTMLElement[] {
  const root: ParentNode = container ?? getActiveFocusScope() ?? document;
  return Array.from(root.querySelectorAll<HTMLElement>('.tv-focusable')).filter(
    isElementVisible
  );
}

/**
 * Focuses the first visible `.tv-focusable` element inside a container (or the active focus scope).
 */
export function focusFirstTvElement(container?: HTMLElement | null): HTMLElement | null {
  const candidates = getVisibleCandidates(container);
  if (candidates.length === 0) return null;
  return focusTvElement(candidates[0]);
}

/**
 * Focuses a preferred selector inside the active focus scope (or container), falling back to first visible element.
 */
export function focusPreferredInScope(
  preferredSelector?: string,
  container?: HTMLElement | null
): HTMLElement | null {
  const root: ParentNode = container ?? getActiveFocusScope() ?? document;
  if (preferredSelector) {
    const preferred = root.querySelector<HTMLElement>(preferredSelector);
    if (preferred && isElementVisible(preferred)) {
      return focusTvElement(preferred);
    }
  }
  return focusFirstTvElement(container);
}

/**
 * Geometric 10-foot spatial navigation engine for Smart TV D-Pad arrows.
 * Respects active focus scopes (`[data-tv-focus-scope="active"]`) so focus never escapes open drawers/menus.
 */
export function moveSpatialFocus(direction: NavDirection): HTMLElement | null {
  const candidates = getVisibleCandidates();
  if (candidates.length === 0) return null;

  const activeEl = document.activeElement as HTMLElement | null;
  const markedEl = document.querySelector<HTMLElement>('[data-tv-focused="true"]');
  const active =
    activeEl && candidates.includes(activeEl)
      ? activeEl
      : markedEl && candidates.includes(markedEl)
        ? markedEl
        : null;

  if (!active) {
    return focusTvElement(candidates[0]);
  }

  const from = active.getBoundingClientRect();
  const mapped: SpatialCandidate<HTMLElement>[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el === active) continue;
    mapped.push({ item: el, rect: el.getBoundingClientRect() });
  }

  const best = selectSpatialTarget(from, mapped, direction);
  if (best) {
    return focusTvElement(best);
  }
  return null;
}

