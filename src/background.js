importScripts("lib.js");

const HT = globalThis.HTLib;

chrome.runtime.onInstalled.addListener(syncBadge);
chrome.runtime.onStartup.addListener(syncBadge);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && Object.prototype.hasOwnProperty.call(changes, "feedEnabled")) {
    syncBadge();
  }
});

async function syncBadge() {
  const { feedEnabled } = await chrome.storage.local.get(HT.DEFAULTS);
  try {
    await chrome.action.setBadgeText({ text: feedEnabled ? "ON" : "" });
    await chrome.action.setBadgeBackgroundColor({ color: "#ff6a1a" });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ color: "#ffffff" });
    }
  } catch {
    /* badge is optional feedback */
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || (msg.type !== "ht:videos" && msg.type !== "ht:stats" && msg.type !== "ht:search")) return;
  const job = msg.type === "ht:stats" ? loadStats() : msg.type === "ht:search" ? loadSearch(msg) : loadVideos(msg);
  job.then(sendResponse, (err) => {
    sendResponse({ error: err && err.name === "AbortError" ? "HackerTube took too long to answer" : (err?.message || String(err)) });
  });
  return true;
});

async function loadVideos(msg) {
  const topics = HT.normalizeTopics(msg.topics);
  if (topics.length) return loadTopics(msg, topics);
  const url = HT.feedRequestUrl({
    shelf: msg.shelf,
    offset: msg.offset,
    seed: msg.seed,
  });
  const data = await getJson(url);
  if (!Array.isArray(data)) throw new Error("Unexpected HackerTube response");
  return { items: data, done: data.length < HT.PAGE };
}

async function loadTopics(msg, topics) {
  const page = Math.max(0, Number(msg.page) || 0);
  const per = Math.max(4, Math.ceil(HT.PAGE / topics.length));
  const areaOffset = page * per;
  const groups = await Promise.all(topics.map(async (area) => {
    const data = await getJson(HT.listRequestUrl({
      shelf: msg.shelf,
      offset: areaOffset,
      n: per,
      area,
    }));
    return Array.isArray(data) ? data : [];
  }));
  const merged = [];
  const seen = new Set();
  const longest = groups.reduce((max, group) => Math.max(max, group.length), 0);
  for (let i = 0; i < longest && merged.length < HT.PAGE; i += 1) {
    for (const group of groups) {
      const video = group[i];
      const vid = HT.safeVid(video && video.vid);
      if (!vid || seen.has(vid)) continue;
      seen.add(vid);
      merged.push(video);
      if (merged.length >= HT.PAGE) break;
    }
  }
  return { items: merged, done: groups.every((group) => group.length < per) };
}

async function loadSearch(msg) {
  const q = HT.cleanQuery(msg.q);
  if (!q) return { items: [], done: true, weak: false };
  const data = await getJson(HT.searchRequestUrl(q));
  const items = Array.isArray(data && data.results) ? data.results : [];
  return { items, done: true, weak: !!(data && data.weak) };
}

async function loadStats() {
  const data = await getJson(`${HT.API}/api/stats`);
  return { stats: data };
}

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { credentials: "omit", signal: ctrl.signal });
    if (!res.ok) throw new Error("HackerTube returned " + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
