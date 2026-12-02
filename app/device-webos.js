/* LG webOS adapter: same FrameDevice interface as device.js, via Luna service calls. The webOS build loads this file instead of device.js. */
(function () {
  'use strict';
  // Home's default apps keep their Tizen IDs in saved preferences; translate them at launch time.
  var IDS = {
    'IkWsFHtOY9.Stremio': 'com.stremio.app', 'org.tizen.netflix-app': 'netflix',
    'MCmYXNxgcu.DisneyPlus': 'com.disney.disneyplus-prod', '9Ur5IzDKqV.TizenYouTube': 'youtube.leanback.v4',
    'com.samsung.tv.aria-video': 'com.apple.appletv', 'org.tizen.primevideo': 'amazon',
    'mWK87Xghap.ABCiview': 'au.net.abc.iview', 'OyE7OuxlUi.SBSOnDemand': 'au.com.sbs.ondemand',
    'org.tizen.apple.apple-music': 'com.apple.applemusic'
  };
  var BRANDS = { stremio: /stremio/i, netflix: /^netflix$/i, disneyplus: /disney/i, youtube: /^youtube$/i,
    appletv: /^apple tv$/i, primevideo: /prime video/i, abciview: /abc iview/i, sbs: /^sbs/i, applemusic: /^apple music$/i };
  var ORDER = Object.keys(BRANDS);
  var HIDDEN = /^com\.webos\.app\.(?:hdmi\d|livetv|home)$/; // Inputs have their own screen.
  var pending = [];
  function bridge() { return typeof window.PalmServiceBridge === 'function'; }
  function unavailable(done) {
    done({ message: 'Open CleanFrame on the TV to use this control.', detail: 'The web preview cannot control the TV.' });
  }
  function failure(reply) {
    return { message: 'The TV could not open this screen.', detail: reply && (reply.errorText || reply.message) || 'Try again, or press the remote’s Home button.' };
  }
  function bounded(done, timeout) {
    var finished = false, timer = setTimeout(function () { finish({ message: 'The TV did not respond. Please try again.' }); }, timeout || 8000);
    function finish(err, value) { if (finished) return; finished = true; clearTimeout(timer); done(err, value); }
    return finish;
  }
  // One Luna request; the reply is JSON with returnValue false on error.
  function luna(uri, params, done) {
    var call = new window.PalmServiceBridge();
    pending.push(call); // Keep the bridge alive until its reply arrives.
    call.onservicecallback = function (text) {
      var reply;
      pending.splice(pending.indexOf(call), 1);
      try { reply = JSON.parse(text); } catch (err) { reply = { returnValue: false, errorText: 'Unreadable reply' }; }
      done(reply && reply.returnValue !== false ? null : failure(reply), reply);
    };
    call.call(uri, JSON.stringify(params || {}));
  }
  function list(done) { luna('luna://com.webos.applicationManager/listApps', {}, done); }
  function launchApp(id, done) {
    if (!bridge()) { unavailable(done); return; }
    var finish = bounded(done);
    try { luna('luna://com.webos.applicationManager/launch', { id: IDS[id] || id }, function (err) { finish(err); }); }
    catch (err) { finish(failure(err)); }
  }
  function home(done) { launchApp('com.webos.app.home', done); }
  function settings(done) { launchApp('com.palm.app.settings', done); }
  function apps(done) {
    if (!bridge()) { unavailable(done); return; }
    var finish = bounded(done, 20000), known = {};
    Object.keys(IDS).forEach(function (tizen) { known[IDS[tizen]] = true; });
    try {
      list(function (err, reply) {
        if (err) { finish(err); return; }
        var seen = {}, result = [];
        (reply.apps || []).forEach(function (a) {
          var name = a.title || '', brand = '';
          if (!a.id || !name || seen[a.id] || HIDDEN.test(a.id) || (a.visible === false && !known[a.id])) return;
          ORDER.some(function (b) { if (BRANDS[b].test(name)) { brand = b; return true; } return false; });
          seen[a.id] = true;
          result.push({ appId: a.id, name: name, brand: brand, icon: a.icon || '', rank: brand ? ORDER.indexOf(brand) : 30 });
        });
        result.sort(function (a, b) { return a.rank - b.rank || a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
        finish(null, result);
      });
    } catch (err) { finish(failure(err)); }
  }
  // HDMI inputs are ordinary apps on webOS (com.webos.app.hdmi1-4); there is no separate source API for web apps.
  var sourceCancel = null;
  function cancelSource() { if (sourceCancel) sourceCancel(); }
  function sources(done) {
    if (!bridge()) { unavailable(done); return; }
    var finish = bounded(done);
    try {
      list(function (err, reply) {
        var result = [];
        // shortcut: if listApps is denied, offer HDMI 1-4 (every LG model has 2-4); a missing port fails at launch with a real error.
        var ids = err ? ['com.webos.app.hdmi1', 'com.webos.app.hdmi2', 'com.webos.app.hdmi3', 'com.webos.app.hdmi4']
          : (reply.apps || []).map(function (a) { return a.id; });
        ids.forEach(function (id) {
          var m = /^com\.webos\.app\.hdmi(\d)$/.exec(id || '');
          if (m) result.push({ number: Number(m[1]), name: 'HDMI ' + m[1], connected: !err, active: false });
        });
        result.sort(function (a, b) { return a.number - b.number; });
        finish(null, result);
      });
    } catch (err) { finish(failure(err)); }
  }
  function setSource(port, done) {
    cancelSource();
    if (typeof port !== 'number' || !isFinite(port) || port < 1 || port > 9 || Math.floor(port) !== port) { done({ message: 'This HDMI input is not available.' }); return; }
    var finished = false;
    function finish(err, value) { if (finished) return; finished = true; if (sourceCancel === cancel) sourceCancel = null; done(err, value); }
    function cancel() { finish({ message: 'Input change cancelled.', cancelled: true }); }
    sourceCancel = cancel;
    launchApp('com.webos.app.hdmi' + port, function (err) { finish(err, err ? undefined : { number: port }); });
  }
  // No Art Mode on webOS: main.js hides the control when art is absent.
  window.FrameDevice = { brand: 'LG', launchApp: launchApp, home: home, settings: settings, apps: apps, sources: sources, setSource: setSource, cancelSource: cancelSource };
}());
