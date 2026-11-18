import assert from 'node:assert/strict';
import test from 'node:test';
import { nextSlide, scheduleAdvance, swipeDirection, isPlaybackStopped } from '../src/Hooks/bannerTiming.js';

function createClock() {
  let now = 0;
  let nextId = 0;
  const timers = new Map();
  return {
    setTimeout(callback, delay) { const id = ++nextId; timers.set(id, { at: now + delay, callback }); return id; },
    clearTimeout(id) { timers.delete(id); },
    advance(ms) {
      now += ms;
      for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.callback(); }
    },
    get pending() { return timers.size; },
  };
}

test('explicit playback resumes despite hover, focus or reduced motion', () => {
  const flags = { hovered: true, focused: true, reducedMotion: true };
  assert.equal(isPlaybackStopped(flags), true);
  assert.equal(isPlaybackStopped({ ...flags, explicitPlaying: true }), false);
  for (const reason of ['paused', 'hidden', 'dragging']) {
    assert.equal(isPlaybackStopped({ ...flags, explicitPlaying: true, [reason]: true }), true);
  }
});

test('horizontal drags navigate and small or vertical gestures do not', () => {
  const start = { x: 100, y: 100 };
  assert.equal(swipeDirection(start, { x: 30, y: 105 }), 1);
  assert.equal(swipeDirection(start, { x: 170, y: 105 }), -1);
  assert.equal(swipeDirection(start, { x: 80, y: 100 }), 0);
  assert.equal(swipeDirection(start, { x: 30, y: 200 }), 0);
});

test('a banner advances only after 5000ms', () => {
  const clock = createClock();
  let index = 0;
  scheduleAdvance(() => { index = nextSlide(index, 4); }, 5000, clock);
  clock.advance(4999);
  assert.equal(index, 0);
  clock.advance(1);
  assert.equal(index, 1);
});

test('four banners wrap from the last to the first', () => {
  assert.deepEqual([0, 1, 2, 3].map(index => nextSlide(index, 4)), [1, 2, 3, 0]);
});

test('cleanup cancels pending advancement for pause or unmount', () => {
  const clock = createClock();
  let advanced = false;
  const cleanup = scheduleAdvance(() => { advanced = true; }, 5000, clock);
  cleanup();
  clock.advance(10000);
  assert.equal(advanced, false);
  assert.equal(clock.pending, 0);
});

test('cancel and reschedule starts a fresh five second period', () => {
  const clock = createClock();
  let count = 0;
  const callback = () => { count++; };
  const cleanup = scheduleAdvance(callback, 5000, clock);
  clock.advance(4000);
  cleanup();
  scheduleAdvance(callback, 5000, clock);
  clock.advance(1000);
  assert.equal(count, 0);
  clock.advance(3999);
  assert.equal(count, 0);
  clock.advance(1);
  assert.equal(count, 1);
});
