/* Shared helpers for the HackerTube Feed extension.
   Rankings come from hackertube.org (ODC-By 1.0). */
(function (root) {
  const API = "https://hackertube.org";
  const PAGE = 24;
  const WEEK = 7 * 24 * 60 * 60 * 1000;

  const DEFAULTS = {
    feedEnabled: false,
    popupEveryVisit: true,
    popupPausedUntil: 0,
    shelf: "foryou",
    searchCatalog: false,
    topics: [],
  };

  const AREAS = [
    { id: "software", name: "Software Engineering & Languages" },
    { id: "ai-data", name: "AI, Machine Learning & Data" },
    { id: "systems-security", name: "Systems, Networks & Security" },
    { id: "math-theory", name: "Mathematics & Theoretical CS" },
    { id: "hardware", name: "Hardware & Electronics" },
    { id: "computing-history-culture", name: "Computing History & Culture" },
    { id: "engineering-making", name: "Engineering, Transport & Making" },
    { id: "physics-space", name: "Physics, Space & Chemistry" },
    { id: "games", name: "Games & Game Development" },
    { id: "design-graphics-media", name: "Design, Graphics & Visual Media" },
    { id: "life-sciences-health", name: "Life Sciences, Mind & Health" },
    { id: "earth-energy-environment", name: "Earth, Energy & Environment" },
    { id: "business-economics", name: "Business, Startups & Economics" },
    { id: "ideas-education", name: "Ideas, Learning & Language" },
    { id: "politics-history-society", name: "Politics, History & Society" },
    { id: "arts-entertainment", name: "Arts, Comedy, Music & Film" },
  ];

  const FAVICON = "data:image/svg+xml," + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='#ff6600'/><text x='16' y='23.5' text-anchor='middle' font-family='Helvetica,Arial,sans-serif' font-weight='700' font-size='22' fill='white'>H</text></svg>"
  );

  const SHELVES = [
    { id: "foryou", label: "For you" },
    { id: "recent", label: "Recent" },
    { id: "longs", label: "Longs" },
    { id: "gems", label: "Gems" },
  ];

  function normalizeShelf(shelf) {
    return SHELVES.some((item) => item.id === shelf) ? shelf : "foryou";
  }

  function isYouTubeHost(hostname) {
    return hostname === "www.youtube.com" || hostname === "youtube.com";
  }

  function isHomePath(pathname) {
    return pathname === "/" || pathname === "";
  }

  function isIgnoredPath(pathname) {
    return pathname.startsWith("/embed") || pathname.startsWith("/live_chat");
  }

  function isSearchPath(pathname) {
    return pathname === "/results";
  }

  function normalizeTopics(list) {
    const allowed = new Set(AREAS.map((area) => area.id));
    const out = [];
    for (const id of Array.isArray(list) ? list : []) {
      if (typeof id === "string" && allowed.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  }

  function cleanQuery(q) {
    return String(q || "").replace(/\s+/g, " ").trim().slice(0, 200);
  }

  function applyShelf(url, shelf) {
    const name = normalizeShelf(shelf);
    if (name === "recent") url.searchParams.set("sort", "recent");
    else if (name === "longs") url.searchParams.set("dur", "xlong");
    else if (name === "gems") url.searchParams.set("gems", "1");
  }

  function feedRequestUrl({ shelf, offset, seed }) {
    const name = normalizeShelf(shelf);
    const url = new URL(name === "foryou" ? "/api/feed" : "/api/list", API);
    url.searchParams.set("offset", String(Math.max(0, Number(offset) || 0)));
    url.searchParams.set("n", String(PAGE));
    if (name === "foryou") {
      const clean = String(seed ?? "1").replace(/[^\d]/g, "") || "1";
      url.searchParams.set("seed", clean);
    } else if (name === "recent") {
      url.searchParams.set("sort", "recent");
    } else if (name === "longs") {
      url.searchParams.set("dur", "xlong");
    } else if (name === "gems") {
      url.searchParams.set("gems", "1");
    }
    return url.toString();
  }

  function listRequestUrl({ shelf, offset, n, area }) {
    const url = new URL("/api/list", API);
    url.searchParams.set("offset", String(Math.max(0, Number(offset) || 0)));
    url.searchParams.set("n", String(Math.max(1, Number(n) || PAGE)));
    const topic = normalizeTopics([area])[0];
    if (topic) url.searchParams.set("area", topic);
    applyShelf(url, shelf);
    return url.toString();
  }

  function searchRequestUrl(q) {
    const url = new URL("/api/search", API);
    url.searchParams.set("q", cleanQuery(q));
    return url.toString();
  }

  function formatDuration(total) {
    const s = Math.max(0, Math.floor(Number(total) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (h > 0) return `${h}:${pad(m)}:${pad(sec)}`;
    return `${m}:${pad(sec)}`;
  }

  function formatCount(n) {
    const v = Number(n) || 0;
    const trim = (x) => {
      const text = x >= 10 ? x.toFixed(0) : x.toFixed(1);
      return text.replace(/\.0$/, "");
    };
    if (v >= 1e9) return trim(v / 1e9) + "B";
    if (v >= 1e6) return trim(v / 1e6) + "M";
    if (v >= 1e3) return trim(v / 1e3) + "K";
    return String(Math.round(v));
  }

  function formatWhen(iso, now) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return "";
    const days = Math.round(((now || Date.now()) - t) / 86400000);
    if (days < 1) return "today";
    if (days < 30) return days + "d ago";
    const months = Math.round(days / 30);
    if (months < 12) return months + "mo ago";
    return Math.round(days / 365) + "y ago";
  }

  function hnLine(video) {
    const hn = video && video.hn ? video.hn : {};
    const recs = Number(hn.recommenders || hn.mentions || 0);
    if (!recs) return (video && video.primary_topic) || "";
    const span = hn.first && hn.last && hn.first !== hn.last
      ? `${hn.first}–${hn.last}`
      : (hn.last || hn.first || "");
    const people = recs === 1 ? "1 person on HN" : `${recs} people on HN`;
    return span ? `${people} · ${span}` : people;
  }

  function safeVid(vid) {
    return typeof vid === "string" && /^[a-zA-Z0-9_-]{6,20}$/.test(vid) ? vid : "";
  }

  function thumbUrl(video) {
    const vid = safeVid(video && video.vid);
    if (!vid) return "";
    return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
  }

  function youtubeWatch(vid) {
    const safe = safeVid(vid);
    return safe ? `https://www.youtube.com/watch?v=${safe}` : "https://www.youtube.com/";
  }

  function hackertubeWatch(vid) {
    const safe = safeVid(vid);
    return safe ? `https://hackertube.org/watch/${safe}` : "https://hackertube.org/";
  }

  function promptsActive(settings, now) {
    if (!settings || !settings.popupEveryVisit) return false;
    const until = Number(settings.popupPausedUntil) || 0;
    return (now || Date.now()) >= until;
  }

  root.HTLib = {
    API,
    PAGE,
    WEEK,
    DEFAULTS,
    SHELVES,
    AREAS,
    FAVICON,
    normalizeShelf,
    normalizeTopics,
    cleanQuery,
    isYouTubeHost,
    isHomePath,
    isIgnoredPath,
    isSearchPath,
    feedRequestUrl,
    listRequestUrl,
    searchRequestUrl,
    formatDuration,
    formatCount,
    formatWhen,
    hnLine,
    safeVid,
    thumbUrl,
    youtubeWatch,
    hackertubeWatch,
    promptsActive,
  };
})(globalThis);
