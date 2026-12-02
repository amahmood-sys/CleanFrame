# LG webOS build

CleanFrame also builds for LG webOS TVs. The Tizen target is unchanged. The webOS package uses the same `app/` source, with `app/device-webos.js` loaded in place of `app/device.js`.

**It cannot replace LG's Home or launcher.** webOS doesn't let third-party apps take over the Home button or the launcher bar. CleanFrame installs and opens like any other app, from the launcher or the app list.

## What differs from Tizen

| Feature | webOS behaviour |
| --- | --- |
| Remote keys | Arrows, OK and Back (461) work as on Tizen. `disableBackHistoryAPI` in `appinfo.json` sends Back to the app. |
| Launching apps | `luna://com.webos.applicationManager/launch`. Saved Tizen IDs for the nine default apps are translated to webOS IDs (Netflix `netflix`, YouTube `youtube.leanback.v4`, Prime Video `amazon` and so on). The Stremio, ABC iview, SBS and Apple Music IDs are best guesses. If one fails, add the installed app again from All apps. |
| All apps | Uses `listApps`, which isn't in LG's public API reference. If the TV refuses it, All apps shows Try again and Home keeps the saved apps. |
| Inputs | HDMI inputs are apps on webOS (`com.webos.app.hdmi1`–`4`). The list comes from `listApps`. If that is refused, HDMI 1–4 are offered and a port the TV doesn't have shows an error. The active input isn't shown. |
| Art Mode | There's no equivalent, so the control is hidden. |
| Home / TV settings | Opens `com.webos.app.home` / `com.palm.app.settings`. Labels say "LG" instead of "Samsung". |
| Preferences | Same `localStorage` key and migrations. |

`appinfo.json` declares `requiredACG: ["application.launcher"]` for the launch call. webOS 25 and earlier ignore the field. From webOS 26, LG enforces it.

Exact behaviour on your model hasn't been tested on a real TV. Settings → General → About This TV shows the model and webOS version. The AKB… number on the remote is the remote's model, not the TV's.

## Build

```bash
npm ci
npm run package:webos
```

This writes `dist/io.github.cleanframe.home_0.7.0_all.ipk` (public fonts only). It uses `ares-package` if it's installed, and otherwise fetches `@webos-tools/cli` with npx. It doesn't contact the TV.

## Install with Developer Mode

1. Create a free account at https://webostv.developer.lge.com and sign in.
2. On the TV, install **Developer Mode** from the LG Content Store. Open it, sign in with that account, turn on **Dev Mode Status** (the TV restarts), then turn on **Key Server**. Note the IP address and passphrase it shows. Dev Mode expires after 50 hours unless you press **Extend** in the app; when it expires, apps you installed this way are removed.
3. On the Mac (same network as the TV), install LG's CLI:

```bash
npm install -g @webos-tools/cli
```

4. Register the TV. Replace the IP with the one the Developer Mode app shows:

```bash
ares-setup-device --add tv --info "host=192.168.1.50" --info "port=9922" --info "username=prisoner"
```

5. Fetch the SSH key. Enter the passphrase from the Developer Mode app when asked:

```bash
ares-novacom --device tv --getkey
```

6. Check the connection:

```bash
ares-device --device tv --system-info
```

7. Install and open CleanFrame:

```bash
ares-install --device tv dist/io.github.cleanframe.home_0.7.0_all.ipk
```

```bash
ares-launch --device tv io.github.cleanframe.home
```

To remove it:

```bash
ares-install --device tv --remove io.github.cleanframe.home
```

## Checks

`npm run check` includes `check:webos`, which tests the adapter with a fake Luna bridge (no TV). The browser preview (`npm run dev:public`) still runs the Tizen adapter. To view the webOS build in a browser, serve `dist/webos/app/`.
