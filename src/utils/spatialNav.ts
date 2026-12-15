export type NavDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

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
  return true;
}

/**
 * Geometric 10-foot spatial navigation engine for Smart TV D-Pad arrows.
 * Finds the nearest visible `.tv-focusable` element in the given direction.
 */
export function moveSpatialFocus(direction: NavDirection): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('.tv-focusable')
  ).filter(isElementVisible);

  if (candidates.length === 0) return null;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    const first = candidates[0];
    first.focus({ preventScroll: false });
    first.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    return first;
  }

  const from = active.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === active) continue;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dx = cx - fromCx;
    const dy = cy - fromCy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'RIGHT') {
      if (rect.left < from.left + 4 && dx <= 4) continue;
      if (dx <= 2) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'LEFT') {
      if (rect.right > from.right - 4 && dx >= -4) continue;
      if (dx >= -2) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'DOWN') {
      if (rect.top < from.top + 4 && dy <= 4) continue;
      if (dy <= 2) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (rect.bottom > from.bottom - 4 && dy >= -4) continue;
      if (dy >= -2) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    // Weight orthogonal offset heavily so rows/columns stay aligned
    const score = primary + secondary * 2.6;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    best.focus({ preventScroll: false });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }
  return best;
}
