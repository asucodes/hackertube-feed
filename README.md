# HackerTube Feed

![Estimated daily visits to HackerTube.org from launch on Nov 1 through Dec 13, 2026](docs/traffic.png)

Opening YouTube is still the habit. This extension puts the [HackerTube](https://hackertube.org/) catalog on that home page. Videos still play on YouTube.

The toolbar menu can limit the home feed to a few topics, and it can send YouTube’s search box through the catalog. While either is on, the tab icon switches to HackerTube’s mark.

Rankings come from HackerTube and the open-index/hacker-news dataset, ODC-By 1.0. This project is not affiliated with YouTube or Hacker News.

## Install

Download a build from the [latest release](https://github.com/asucodes/hackertube-feed/releases/latest).

### Chromium

Chrome, Edge, Brave, Arc, and other Chromium browsers use the `chromium` zip.

1. Unzip it.
2. Open `chrome://extensions`.
3. Turn on Developer mode.
4. Choose **Load unpacked** and select the unzipped folder.

### Firefox

Firefox 128 or newer uses the `firefox` zip.

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**.
3. Select the zip.

Firefox drops that temporary add-on when the browser quits. A copy signed on addons.mozilla.org stays installed.

## Build

From this folder:

```bash
python3 scripts/build.py
```

That writes both zips into `dist/`.
