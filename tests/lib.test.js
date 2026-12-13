const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sandbox = { console, URL, URLSearchParams };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/lib.js"), "utf8"), sandbox);
const { HTLib } = sandbox;

assert.equal(HTLib.formatDuration(0), "0:00");
assert.equal(HTLib.formatDuration(65), "1:05");
assert.equal(HTLib.formatDuration(1149), "19:09");
assert.equal(HTLib.formatDuration(3769), "1:02:49");
assert.equal(HTLib.formatCount(99284), "99K");
assert.equal(HTLib.formatCount(12988516), "13M");
assert.equal(HTLib.formatCount(1500), "1.5K");

const decade = Date.parse("2026-08-06T00:00:00Z");
assert.equal(HTLib.formatWhen("2016-08-06T00:00:00Z", decade), "10y ago");
assert.equal(HTLib.formatWhen("not-a-date", decade), "");

assert.equal(
  HTLib.hnLine({ hn: { recommenders: 4, first: "2019", last: "2024" }, primary_topic: "go" }),
  "4 people on HN · 2019–2024"
);
assert.equal(HTLib.hnLine({ hn: { recommenders: 1, first: "2020", last: "2020" } }), "1 person on HN · 2020");
assert.equal(HTLib.hnLine({ primary_topic: "compilers" }), "compilers");

assert.equal(HTLib.isHomePath("/"), true);
assert.equal(HTLib.isHomePath("/watch"), false);
assert.equal(HTLib.isIgnoredPath("/embed/abc"), true);
assert.equal(HTLib.isYouTubeHost("www.youtube.com"), true);
assert.equal(HTLib.isYouTubeHost("music.youtube.com"), false);

const feed = new URL(HTLib.feedRequestUrl({ shelf: "foryou", offset: 24, seed: "99" }));
assert.equal(feed.origin, "https://hackertube.org");
assert.equal(feed.pathname, "/api/feed");
assert.equal(feed.searchParams.get("offset"), "24");
assert.equal(feed.searchParams.get("n"), "24");
assert.equal(feed.searchParams.get("seed"), "99");

const longs = new URL(HTLib.feedRequestUrl({ shelf: "longs", offset: 0, seed: "1" }));
assert.equal(longs.pathname, "/api/list");
assert.equal(longs.searchParams.get("dur"), "xlong");
assert.equal(longs.searchParams.get("seed"), null);

const junk = new URL(HTLib.feedRequestUrl({ shelf: "nope", offset: -5, seed: "abc" }));
assert.equal(junk.pathname, "/api/feed");
assert.equal(junk.searchParams.get("offset"), "0");
assert.equal(junk.searchParams.get("seed"), "1");

assert.equal(HTLib.youtubeWatch("fNk_zzaMoSs"), "https://www.youtube.com/watch?v=fNk_zzaMoSs");
assert.equal(HTLib.hackertubeWatch("fNk_zzaMoSs"), "https://hackertube.org/watch/fNk_zzaMoSs");
assert.equal(HTLib.youtubeWatch("bad id"), "https://www.youtube.com/");
assert.equal(HTLib.thumbUrl({ vid: "fNk_zzaMoSs" }), "https://i.ytimg.com/vi/fNk_zzaMoSs/hqdefault.jpg");
assert.equal(HTLib.safeVid("javascript:alert(1)"), "");
assert.equal(HTLib.isSearchPath("/results"), true);
assert.equal(HTLib.isSearchPath("/watch"), false);
assert.equal(JSON.stringify(HTLib.normalizeTopics(["software", "software", "nope", 3])), '["software"]');
assert.equal(HTLib.cleanQuery("  rust   compiler  "), "rust compiler");
assert.equal(HTLib.FAVICON.startsWith("data:image/svg+xml,"), true);

const list = new URL(HTLib.listRequestUrl({ shelf: "longs", offset: 24, n: 12, area: "software" }));
assert.equal(list.pathname, "/api/list");
assert.equal(list.searchParams.get("area"), "software");
assert.equal(list.searchParams.get("dur"), "xlong");
assert.equal(list.searchParams.get("offset"), "24");
assert.equal(list.searchParams.get("n"), "12");
const unfiltered = new URL(HTLib.listRequestUrl({ shelf: "foryou", offset: 0, area: "../api" }));
assert.equal(unfiltered.searchParams.get("area"), null);
const search = new URL(HTLib.searchRequestUrl("rust compiler"));
assert.equal(search.origin, "https://hackertube.org");
assert.equal(search.pathname, "/api/search");
assert.equal(search.searchParams.get("q"), "rust compiler");

const now = 1_700_000_000_000;
assert.equal(HTLib.promptsActive({ popupEveryVisit: true, popupPausedUntil: 0 }, now), true);
assert.equal(HTLib.promptsActive({ popupEveryVisit: false, popupPausedUntil: 0 }, now), false);
assert.equal(HTLib.promptsActive({ popupEveryVisit: true, popupPausedUntil: now + 1000 }, now), false);
assert.equal(HTLib.promptsActive({ popupEveryVisit: true, popupPausedUntil: now - 1 }, now), true);

console.log("lib.test.js ok");
