import test from 'node:test';
import assert from 'node:assert/strict';
import { getMapAvailability, resolveMapPosition } from '../src/Services/mapApi.js';

function installSdk(t, failScript = false) {
  const state = { scripts: [], markers: [], maps: [], disconnected: false, failScript };
  const maps = {
    load(callback) { callback(); },
    LatLng: class { constructor(lat, lng) { this.lat = lat; this.lng = lng; } },
    services: { Status: { OK: 'OK' }, Geocoder: class { addressSearch(address, callback) { state.address = address; callback([{ y: '37', x: '127' }], 'OK'); } } },
    Map: class { constructor(container, options) { this.options = options; state.maps.push(this); } addControl(control, position) { state.zoomPosition = position; } removeControl() { state.controlRemoved = true; } getCenter() { return this.options.center; } relayout() {} setCenter() {} },
    Marker: class { constructor(options) { this.options = options; state.markers.push(this); } setMap(map) { state.markerMap = map; } },
    ZoomControl: class {}, ControlPosition: { RIGHT: 'RIGHT' },
  };
  const globals = {
    window: { kakao: { maps } },
    document: {
      createElement() { return { remove() { state.removed = true; } }; },
      head: { appendChild(script) { state.scripts.push(script); queueMicrotask(() => state.failScript ? script.onerror?.() : script.onload?.()); } },
    },
    ResizeObserver: class { observe() {} disconnect() { state.disconnected = true; } },
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, name, previous); else delete globalThis[name]; });
  }
  return { state, maps };
}

test('missing key is unavailable, never a fake ready map', async () => {
  assert.equal(getMapAvailability().status, 'unavailable');
  const { loadKakaoMaps } = await import('../src/Services/mapApi.js?missing');
  await assert.rejects(loadKakaoMaps(''));
});

test('SDK loads once, geocodes the requested address and cleans up map resources', async t => {
  const { state } = installSdk(t);
  const { loadKakaoMaps, mountKakaoMap } = await import('../src/Services/mapApi.js?success');
  const first = loadKakaoMaps('test-only-key');
  assert.equal(first, loadKakaoMaps('test-only-key'));
  await first;
  let cleared = 0;
  const cleanup = await mountKakaoMap({ replaceChildren() { cleared++; } }, { appKey: 'test-only-key', location: { name: 'Test location', address: 'test address' } });
  assert.equal(state.scripts.length, 1);
  assert.ok(state.scripts[0].src.includes('autoload=false&libraries=services'));
  assert.equal(state.address, 'test address');
  assert.equal(state.markers.length, 1);
  assert.equal(state.markers[0].options.title, 'Test location');
  assert.equal(state.zoomPosition, 'RIGHT');
  cleanup();
  assert.equal(state.markerMap, null);
  assert.equal(state.disconnected, true);
  assert.equal(state.controlRemoved, true);
  assert.equal(cleared, 1);
});

test('SDK failure can be retried without reusing a rejected promise', async t => {
  const { state } = installSdk(t, true);
  const { loadKakaoMaps } = await import('../src/Services/mapApi.js?retry');
  await assert.rejects(loadKakaoMaps('test-only-key'));
  state.failScript = false;
  await loadKakaoMaps('test-only-key');
  assert.equal(state.scripts.length, 2);
});

test('empty geocoder results and aborted requests are errors', async () => {
  const maps = { services: { Status: { OK: 'OK' }, Geocoder: class { addressSearch(address, callback) { callback([], 'ZERO_RESULT'); } } } };
  await assert.rejects(resolveMapPosition(maps, { address: 'test' }));
  const controller = new AbortController();
  controller.abort();
  assert.throws(() => resolveMapPosition(maps, { address: 'test' }, controller.signal), { name: 'AbortError' });
});
