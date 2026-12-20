![ChudBlock Banner](./public/assets/aistudio/1797178041701_999044d7.jpg)

<p align="center">
  <img src="./extension/icons/icon-128.png" alt="ChudBlock Icon" width="72" height="72" />
</p>

<h1 align="center">ChudBlock</h1>

<p align="center">
  A lightweight, local-first browser extension for YouTube, X, Reddit, and TikTok.<br />
  Filters extremists, toxic creators, hate speech, and rage-bait strictly on your device.
</p>

<p align="center">
  <a href="./downloads/chudblock-extension.zip?raw=true">
    <strong>Download ChudBlock Extension v1.0.0 (.zip)</strong>
  </a>
  &nbsp;&middot;&nbsp;
  <a href="./downloads/chudblock-extension.zip">View Package</a>
  &nbsp;&middot;&nbsp;
  <a href="./extension/">Browse Source</a>
</p>

---

## Install in 30 Seconds (No Build Required)

### 1. Download & Unzip
Click **[Download ChudBlock Extension v1.0.0 (.zip)](./downloads/chudblock-extension.zip?raw=true)** to download the latest pre-packaged Manifest V3 build directly from this repository, then unzip `chudblock-extension.zip`.

### 2. Chrome, Edge, Brave, Arc, Opera, or Vivaldi
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked**.
4. Select the unzipped **`chudblock-extension`** folder.
5. Click the puzzle-piece icon in your browser toolbar and pin **ChudBlock**.

### 3. Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**.
3. Open the unzipped **`chudblock-extension`** folder and select **`manifest.json`**.

## What Is Included

- **Manifest V3 Extension (`extension/`)**: Ready-to-load build for Chromium browsers and Firefox with crisp 16px, 32px, 48px, and 128px ChudBlock icons and the popup header banner.
- **360px Popup Controller**: Master ON/OFF switch, hidden counter, active rule count, replacement mode (`Collapse`, `Hide`, `Blur`), per-site toggles (`YouTube`, `X`, `Reddit`, `TikTok`), quick block input, and independent category switches.
- **Settings, Live Updates & Notifications**: Full options page with configurable live update intervals (`Off`, `15m`, `1h`, `6h`, `24h`), manual **Check now**, notification history, Context Shield, allowlist & rule manager, and JSON backup/restore (`chudblock-backup/v1`).
- **Pre-Bundled Rules (`rules.json`)**: Starter creators, keyword filters, Context Shield exemptions, and community subscription packs.

## Updating the Extension Package

After making edits inside `extension/`, refresh `downloads/chudblock-extension.zip` so the README download link always serves the latest build:

```bash
npm run pack:extension
```

## Web Control Center (Optional)

You can also run the ChudBlock web control center locally to test live URLs and export/import compatible JSON profiles:

```bash
npm install
npm run dev
```

## Privacy
All filtering, rules, live update checks, and settings run strictly on your device in local browser storage. No browsing history or telemetry is ever sent to a server.

## Support
Free and open source: [buymeacoffee.com/zhmurki](https://buymeacoffee.com/zhmurki)
