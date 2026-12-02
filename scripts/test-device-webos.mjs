// Test the webOS adapter with a synthetic Luna bridge and clock. No TV access.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../app/device-webos.js', import.meta.url), 'utf8');
function harness({ bridge = true } = {}) {
  let now = 0, next = 0;
  const timers = new Map(), calls = [];
  const window = {};
  if (bridge) window.PalmServiceBridge = function () {
    this.call = (uri, params) => calls.push({ uri, params: JSON.parse(params), reply: value => this.onservicecallback(JSON.stringify(value)) });
  };
  vm.runInNewContext(source, {
    window,
    setTimeout: (callback, delay) => { const id = ++next; timers.set(id, { callback, at: now + delay }); return id; },
    clearTimeout: id => timers.delete(id)
  });
  const plain = value => JSON.parse(JSON.stringify(value)); // vm arrays come from another realm.
  const advance = ms => { now += ms; for (const [id, t] of timers) if (t.at <= now) { timers.delete(id); t.callback(); } };
  return { device: window.FrameDevice, calls, advance, plain };
}

test('saved Tizen IDs launch the matching webOS app', () => {
  const h = harness(), results = [];
  h.device.launchApp('org.tizen.netflix-app', err => results.push(err));
  assert.equal(h.calls[0].uri, 'luna://com.webos.applicationManager/launch');
  assert.deepEqual(h.calls[0].params, { id: 'netflix' });
  h.calls[0].reply({ returnValue: true });
  assert.deepEqual(results, [null]);
});

test('a denied launch is a real error and a silent TV times out', () => {
  const h = harness(), results = [];
  h.device.launchApp('com.example.app', err => results.push(err));
  h.calls[0].reply({ returnValue: false, errorText: 'App not found' });
  assert.equal(results[0].detail, 'App not found');
  h.device.launchApp('com.example.app', err => results.push(err));
  h.advance(8000);
  assert.match(results[1].message, /did not respond/);
});

test('installed apps are branded, filtered and HDMI apps become inputs', () => {
  const h = harness(), apps = [], inputs = [];
  const reply = { returnValue: true, apps: [
    { id: 'com.webos.app.hdmi2', title: 'HDMI 2' }, { id: 'com.webos.app.hdmi1', title: 'HDMI 1' },
    { id: 'netflix', title: 'Netflix' }, { id: 'com.example.zed', title: 'Zed' }, { id: 'hidden.svc', title: 'Svc', visible: false }] };
  h.device.apps((err, list) => apps.push(err, list));
  h.calls[0].reply(reply);
  assert.equal(apps[0], null);
  assert.deepEqual(h.plain(apps[1]).map(a => [a.appId, a.brand]), [['netflix', 'netflix'], ['com.example.zed', '']]);
  h.device.sources((err, list) => inputs.push(err, list));
  h.calls[1].reply(reply);
  assert.deepEqual(h.plain(inputs[1]).map(i => i.name), ['HDMI 1', 'HDMI 2']);
  h.device.setSource(2, err => inputs.push(err));
  assert.deepEqual(h.calls[2].params, { id: 'com.webos.app.hdmi2' });
});

test('a denied app list still offers HDMI 1-4; the browser preview reports unavailable', () => {
  const h = harness(), inputs = [];
  h.device.sources((err, list) => inputs.push(err, list));
  h.calls[0].reply({ returnValue: false, errorText: 'Denied method call' });
  assert.deepEqual(h.plain(inputs[1]).map(i => i.number), [1, 2, 3, 4]);
  const preview = harness({ bridge: false }), results = [];
  preview.device.launchApp('netflix', err => results.push(err));
  assert.match(results[0].message, /Open CleanFrame on the TV/);
  assert.equal(preview.device.art, undefined);
});
