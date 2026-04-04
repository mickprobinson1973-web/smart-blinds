# Smart Blinds

A Web Bluetooth PWA for controlling Tuiss SmartView (MotionBlinds) BLE motorized blinds. Built as a replacement for the buggy official Tuiss SmartView app.

## Features

- **Scan & connect** to Bluetooth Low Energy motorized blinds
- **Open / Close / Stop** individual blinds with one tap
- **Position slider** — set any blind to 0–100%
- **Battery & status** readout from the blind hardware
- **Save & name blinds** — persisted in localStorage across sessions
- **Offline support** — PWA with service worker caching
- **Dark mode** — respects system preference, with light mode support
- **Mobile-first** — designed for phone use with large touch targets and safe area support

## Supported Blinds

This app targets **Tuiss SmartView** / **MotionBlinds** / **Coulisse** Bluetooth motorized blinds — the kind that ship with a QR code sticker showing a Blind ID (MAC address like `C4:C6:FE:72:82:DE`).

The app tries the **MotionBlinds BLE protocol** first (well-documented, used by most Tuiss hardware), and falls back to the **Tuiss-specific protocol** if that doesn't work.

## How to Use

### Deploy

This is a static site with no build step and no dependencies. Host it anywhere that serves HTTPS (required for Web Bluetooth):

1. **GitHub Pages** (free): Go to repo Settings → Pages → set source to your branch, root `/`
2. Your app will be live at `https://<username>.github.io/smart-blinds/`

### On iPhone (recommended setup)

Safari doesn't support Web Bluetooth natively, but there are two free options. The app auto-detects your environment and shows the right setup guide.

#### Option A: iOSWebBLE + Home Screen (best experience)

This gives you a native-app-like experience — one tap from your home screen, full-screen, no browser chrome.

1. Install the free **[iOSWebBLE](https://apps.apple.com/us/app/webble/id1193531073)** Safari extension from the App Store
2. Go to **Settings → Safari → Extensions** and enable iOSWebBLE
3. Visit your Smart Blinds URL in **Safari**
4. Tap **Share → Add to Home Screen**
5. Open the app from your home screen — it launches standalone

The iOSWebBLE extension adds Web Bluetooth support to Safari. Combined with "Add to Home Screen", the app runs in standalone mode with its own icon.

#### Option B: Bluefy Browser (works out of the box)

1. Install the free **[Bluefy](https://apps.apple.com/us/app/bluefy-web-ble-browser/id1492822055)** app from the App Store
2. Open your Smart Blinds URL in Bluefy
3. Bookmark it for quick access

Bluefy is a WebKit-based browser with built-in Web Bluetooth support. It works immediately but can't add PWAs to the home screen.

### On Android / Desktop

Open the app in **Chrome** (or Edge/Brave). Web Bluetooth works natively. You can also "Add to Home Screen" for a standalone app experience.

## Architecture

```
smart-blinds/
  index.html          — Single-page app shell
  css/style.css       — Mobile-first stylesheet (dark/light mode)
  js/
    app.js            — App init, event wiring, service worker registration
    ble.js            — Web Bluetooth scan/connect/disconnect/send
    protocol.js       — MotionBlinds + Tuiss BLE command encoding & response parsing
    crypto.js         — AES-128 ECB single-block encryption (standalone, ~100 lines)
    storage.js        — localStorage CRUD for blind configs
    ui.js             — DOM rendering (blind cards, settings, debug log)
  sw.js               — Service worker (precache all assets, cache-first)
  manifest.json       — PWA manifest for "Add to Home Screen"
  icons/              — SVG app icons
```

**Zero dependencies. No framework. No build step. No `node_modules`.**

## BLE Protocol Details

### MotionBlinds (primary)

| Component | UUID |
|-----------|------|
| Service | `d973f2e0-b19e-11e2-9e96-0800200c9a66` |
| Command Characteristic | `d973f2e2-b19e-11e2-9e96-0800200c9a66` |
| Notification Characteristic | `d973f2e1-b19e-11e2-9e96-0800200c9a66` |

**Encryption**: AES-128 ECB with a static key. Every command appends an AES-encrypted timestamp block.

**Commands** (hex prefix + encrypted timestamp):

| Action | Prefix |
|--------|--------|
| Open | `03020301` |
| Close | `03020302` |
| Stop | `03020303` |
| Set position | `05020440[pct][00]` |
| Query status | `03050f02` |

**Responses** arrive on the notification characteristic:
- `07040402...` — position/tilt feedback
- `12040f02...` — full status (battery %, charging, speed, position)

### Tuiss (fallback)

| Component | UUID |
|-----------|------|
| Service | `00010405-0405-0607-0809-0a0b0c0d1910` |
| Notification Characteristic | `00010304-0405-0607-0809-0a0b0c0d1910` |

Uses a connection handshake message (`ff03030303787878787878`) before commands.

## Scheduling

The blind hardware can store schedules internally (blinds execute timers without any device nearby). However, **no open-source BLE commands for programming these timers have been reverse-engineered yet**. The official Tuiss SmartView app handles this through proprietary commands.

This is a future enhancement — contributions welcome if you can sniff the BLE traffic from the Tuiss app during timer setup.

## Debugging

Tap the **`>_`** icon in the header to open the debug log. It shows:
- BLE scan/connection events
- Commands sent and raw responses received
- Protocol auto-detection results
- Any errors

This is useful for diagnosing protocol mismatches or connection issues.

## Credits

Protocol details derived from the open-source [motionblindsble](https://github.com/LennP/motionblindsble) Python library and the [ha-motionblinds_ble](https://github.com/LennP/ha-motionblinds_ble) Home Assistant integration.
