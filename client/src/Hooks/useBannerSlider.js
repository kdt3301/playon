import { useEffect, useState } from 'react';
import { nextSlide, scheduleAdvance, isPlaybackStopped } from './bannerTiming.js';

export default function useBannerSlider(count) {
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const [explicitPlaying, setExplicitPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotion = event => setReducedMotion(event.matches);
    const onVisibility = () => setHidden(document.hidden);
    media.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      media.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const stopped = isPlaybackStopped({ hovered, focused, paused, reducedMotion, hidden, dragging, explicitPlaying });
  useEffect(() => {
    if (stopped || count < 2) return;
    return scheduleAdvance(() => setIndex(previous => nextSlide(previous, count)));
  }, [count, index, selection, stopped]);

  function select(next) {
    setIndex((next + count) % count);
    setSelection(previous => previous + 1); // 같은 인디케이터를 눌러도 5초를 다시 셉니다.
  }
  function hover(value) {
    setHovered(value);
    if (value) setExplicitPlaying(false);
  }
  function focus(value) {
    setFocused(value);
    if (value) setExplicitPlaying(false);
  }
  const showPlay = paused || (reducedMotion && !explicitPlaying);
  function togglePlayback() {
    setPaused(!showPlay);
    setExplicitPlaying(showPlay);
    setSelection(previous => previous + 1);
  }
  return { index, select, setHovered: hover, setFocused: focus, dragging, setDragging, showPlay, togglePlayback, stopped };
}
