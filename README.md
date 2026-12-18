![ChudBlock Banner](./public/assets/aistudio/1797178041701_999044d7.jpg)

<p align="center">
  <img src="./extension/icons/icon-128.png" alt="ChudBlock Icon" width="72" height="72" />
</p>

# ChudBlock

A lightweight, local-first browser extension and control center for YouTube, X, Reddit, and TikTok. Filters extremists, toxic creators, hate speech, and rage-bait strictly on your device.

## Direct Browser Extension Install (No Build Required)

The [`extension/`](./extension/) folder is a complete, ready-to-load Manifest V3 browser extension with the ChudBlock icon, popup, settings page, live updates, notifications, and starter rules pre-bundled.

### 1. Download
Download this repository as a ZIP (click **Code -> Download ZIP** on GitHub) and unzip it, or clone it:

```bash
git clone <your-repo-url>
```

### 2. Load in Chrome, Edge, Brave, Arc, Opera, or Vivaldi
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the **`extension`** folder inside the downloaded project.
5. Click the puzzle-piece icon in your browser toolbar and pin **ChudBlock** so the icon stays visible.

### 3. Load in Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**.
3. Open the **`extension`** folder and select **`manifest.json`**.

## What Is Included in `extension/`

- `manifest.json`: Manifest V3 config for Chromium browsers and Firefox, wired to all 16px, 32px, 48px, and 128px ChudBlock icons.
- `icons/icon-{16,32,48,128}.png`: ChudBlock extension and toolbar icons.
- `assets/banner.jpg`: Header artwork displayed inside the 360px extension popup.
- `popup.html` / `popup.css` / `popup.js`: Compact popup controller with master toggle, hidden counter, replacement mode, site switches, quick block, and category toggles.
- `options.html` / `options.css` / `options.js`: Full settings page with scheduled Live Updates, Notification history, Rules & Allowlist manager, Context Shield, and JSON profile backup/restore (`chudblock-backup/v1`).
- `background.js`: Background service worker handling right-click quick blocking, `chrome.alarms` live updates, subscription syncing, and browser notifications.
- `content.js`: Lightweight DOM observer filtering YouTube, X/Twitter, Reddit, and TikTok feeds locally.
- `rules.json`: Pre-bundled starter creators, keyword rules, Context Shield exemptions, and community subscriptions.

## Web Control Center (Optional)

You can also run the ChudBlock web control center locally to test real URLs (YouTube, X, Reddit, TikTok), tune rules, and export/import compatible JSON backups with the extension:

```bash
npm install
npm run dev
```

## Privacy
All filtering, rules, live update checks, and settings run strictly in your browser using local storage. No browsing history or telemetry is ever sent to a server.

## Support
Free and open source: [buymeacoffee.com/zhmurki](https://buymeacoffee.com/zhmurki)
