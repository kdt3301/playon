export function nextSlide(index, count) {
  return (index + 1) % count;
}

export function swipeDirection(start, end, threshold = 50) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

export function isPlaybackStopped({ hovered, focused, paused, reducedMotion, hidden, dragging, explicitPlaying }) {
  return Boolean(hidden || dragging || paused || (!explicitPlaying && (hovered || focused || reducedMotion)));
}

// 컴포넌트에서 정리 함수를 반환해 전환/일시정지/언마운트 시 타이머를 취소합니다.
export function scheduleAdvance(callback, delay = 5000, clock = globalThis) {
  const timer = clock.setTimeout(callback, delay);
  return () => clock.clearTimeout(timer);
}
