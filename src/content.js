/* Runs on youtube.com.
   Home + feed off: a blocking prompt. Everywhere else: a corner prompt.
   Feed on: the homepage catalog is HackerTube; watch pages stay YouTube. */
(function () {
  const L = globalThis.HTLib;
  const SVG = "http://www.w3.org/2000/svg";

  let settings = { ...L.DEFAULTS };
  let seed = 0;
  let popupShown = false;
  let popNode = null;
  let popBack = null;
  let untrap = null;
  let popTimer = null;

  let feedRoot = null;
  let gridEl = null;
  let statusEl = null;
  let chipEls = [];
  let io = null;
  let items = [];
  let seen = new Set();
  let offset = 0;
  let done = false;
  let loading = false;
  let requestGen = 0;
  let loadedShelf = "";
  let page = 0;
  let surface = "";
  let loadedQuery = "";
  let noteEl = null;
  let iconTimer = null;

  function viewingHome() {
    if (document.documentElement?.dataset?.htPreview === "1") {
      return location.hash !== "#toast";
    }
    return L.isHomePath(location.pathname);
  }

  function previewing() {
    return document.documentElement?.dataset?.htPreview === "1";
  }

  function catalogQuery() {
    const params = new URL(location.href).searchParams;
    if (previewing() && location.hash === "#search") return L.cleanQuery(params.get("q") || "vectors");
    if (!L.isSearchPath(location.pathname)) return "";
    return L.cleanQuery(params.get("search_query") || "");
  }

  function wantSearch() {
    return !!settings.searchCatalog && !!catalogQuery();
  }

  function wantTabIcon() {
    if (settings.feedEnabled && (shouldRun() || previewing())) return true;
    return wantSearch();
  }

  function setTabIcon(on) {
    const head = document.head || document.documentElement;
    if (!head) return;
    const links = [...document.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"]')];
    if (on) {
      if (!links.length) {
        const link = document.createElement("link");
        link.id = "ht-favicon";
        link.rel = "icon";
        link.type = "image/svg+xml";
        link.href = L.FAVICON;
        head.append(link);
        return;
      }
      for (const link of links) {
        if (!link.hasAttribute("data-ht-icon")) link.setAttribute("data-ht-icon", link.getAttribute("href") || "");
        link.href = L.FAVICON;
      }
      return;
    }
    for (const link of [...links]) {
      if (!link.hasAttribute("data-ht-icon")) continue;
      const orig = link.getAttribute("data-ht-icon");
      link.removeAttribute("data-ht-icon");
      if (link.id === "ht-favicon" || !orig) link.remove();
      else link.setAttribute("href", orig);
    }
  }

  function shouldRun() {
    if (previewing()) return false;
    if (window.top !== window) return false;
    if (!L.isYouTubeHost(location.hostname)) return false;
    if (L.isIgnoredPath(location.pathname)) return false;
    return true;
  }

  function prehide() {
    try {
      const params = new URL(location.href).searchParams;
      const query = L.cleanQuery(params.get("search_query") || "");
      const searchOn = localStorage.getItem("ht-search") === "1" && L.isSearchPath(location.pathname) && query;
      const feedOn = localStorage.getItem("ht-feed") === "1" && viewingHome();
      if (searchOn || feedOn) {
        document.documentElement.classList.add("ht-on");
        setTimeout(() => {
          if (!document.getElementById("ht-root")) {
            document.documentElement.classList.remove("ht-on");
          }
        }, 6000);
      }
    } catch {
      /* private mode */
    }
  }

  function mirrorFlags() {
    if (previewing()) return;
    try {
      if (settings.feedEnabled) localStorage.setItem("ht-feed", "1");
      else localStorage.removeItem("ht-feed");
      if (settings.searchCatalog) localStorage.setItem("ht-search", "1");
      else localStorage.removeItem("ht-search");
    } catch {
      /* ignore */
    }
  }

  function storageSet(obj) {
    Object.assign(settings, obj);
    if (!globalThis.chrome?.storage?.local) return Promise.resolve();
    return chrome.storage.local.set(obj);
  }

  function pageIsDark() {
    const root = document.documentElement;
    if (root.hasAttribute("dark")) return true;
    const app = document.querySelector("ytd-app");
    if (app && (app.hasAttribute("dark") || app.getAttribute("theme") === "dark")) return true;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme(node) {
    if (!node) return;
    const dark = pageIsDark();
    node.classList.toggle("ht-dark", dark);
    node.classList.toggle("ht-light", !dark);
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : String(value));
    }
    for (const child of children || []) if (child) node.append(child);
    return node;
  }

  function logo() {
    const word = document.createElement("span");
    word.append("Hacker", el("b", { text: "Tube" }));
    return el("div", { class: "ht-logo" }, [mark(22), word]);
  }

  function mark(size) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    const rect = document.createElementNS(SVG, "rect");
    rect.setAttribute("width", "24");
    rect.setAttribute("height", "24");
    rect.setAttribute("rx", "6");
    rect.setAttribute("fill", "#ff6a1a");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", "M9.2 7.4v9.2l8-4.6-8-4.6z");
    path.setAttribute("fill", "#fff");
    svg.append(rect, path);
    return svg;
  }

  function closeIcon() {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "18");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", "M6 6l12 12M18 6L6 18");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "2");
    path.setAttribute("stroke-linecap", "round");
    svg.append(path);
    return svg;
  }

  function getSeed() {
    if (seed) return seed;
    try {
      const saved = sessionStorage.getItem("ht-seed");
      if (saved) return (seed = Number(saved));
    } catch {
      /* ignore */
    }
    seed = Math.floor(Math.random() * 1e9) || 1;
    try { sessionStorage.setItem("ht-seed", String(seed)); } catch { /* ignore */ }
    return seed;
  }

  function ask(type, payload) {
    return new Promise((resolve, reject) => {
      if (!globalThis.chrome?.runtime?.sendMessage) {
        reject(new Error("Extension messaging is unavailable"));
        return;
      }
      chrome.runtime.sendMessage({ type, ...payload }, (res) => {
        const err = chrome.runtime.lastError;
        if (err) {
          reject(new Error(err.message));
          return;
        }
        if (!res || res.error) reject(new Error(res?.error || "No response"));
        else resolve(res);
      });
    });
  }

  async function fetchVideos(shelf, nextOffset, nextPage) {
    if (previewing()) {
      if (nextOffset > 0 || nextPage > 0) return { items: [], done: true, weak: false };
      if (surface === "search") {
        const q = loadedQuery.toLowerCase();
        const matched = PREVIEW_VIDEOS.filter((video) => `${video.title} ${video.channel}`.toLowerCase().includes(q));
        return { items: matched.length ? matched : PREVIEW_VIDEOS, done: true, weak: !matched.length };
      }
      return { items: PREVIEW_VIDEOS, done: true, weak: false };
    }
    if (surface === "search") return ask("ht:search", { q: loadedQuery });
    const topics = L.normalizeTopics(settings.topics);
    const res = await ask("ht:videos", {
      shelf,
      offset: nextOffset,
      page: nextPage,
      seed: getSeed(),
      topics,
    });
    return res;
  }

  function mastheadHeight() {
    const bar = document.getElementById("masthead");
    const h = bar ? bar.getBoundingClientRect().height : 0;
    return h > 20 ? h : 56;
  }

  function placeFeed() {
    if (!feedRoot) return;
    feedRoot.style.top = mastheadHeight() + "px";
  }

  function resetPaging() {
    requestGen += 1;
    items = [];
    seen = new Set();
    offset = 0;
    page = 0;
    done = false;
    loading = false;
  }

  function topicNote() {
    const topics = L.normalizeTopics(settings.topics);
    if (!topics.length) return "Hacker News recommendations, playing on YouTube. Rankings from HackerTube.";
    const names = topics.map((id) => L.AREAS.find((area) => area.id === id)?.name || id);
    return `Topics: ${names.join(", ")}. Plays on YouTube.`;
  }

  function applyFeed() {
    const query = catalogQuery();
    if (wantSearch()) {
      document.documentElement.classList.add("ht-on");
      ensureOverlay("search", query);
    } else if (settings.feedEnabled && viewingHome() && !(previewing() && location.hash === "#search")) {
      document.documentElement.classList.add("ht-on");
      ensureOverlay("feed", "");
    } else {
      document.documentElement.classList.remove("ht-on");
      destroyFeed();
    }
    setTabIcon(wantTabIcon());
    clearTimeout(iconTimer);
    iconTimer = setTimeout(() => setTabIcon(wantTabIcon()), 500);
  }

  async function setFeedEnabled(on) {
    settings.feedEnabled = on;
    mirrorFlags();
    await storageSet({ feedEnabled: on });
    applyFeed();
  }

  async function setSearchEnabled(on) {
    settings.searchCatalog = on;
    mirrorFlags();
    await storageSet({ searchCatalog: on });
    applyFeed();
  }

  async function setShelf(shelf) {
    const next = L.normalizeShelf(shelf);
    if (next === settings.shelf) return;
    settings.shelf = next;
    paintChips();
    resetAndLoad();
    await storageSet({ shelf: next });
  }

  function ensureOverlay(kind, query) {
    const q = query || "";
    if (feedRoot && !feedRoot.isConnected) {
      feedRoot = null;
      io = null;
    }
    if (feedRoot && surface === kind && loadedQuery === q) {
      placeFeed();
      applyTheme(feedRoot);
      if (noteEl) noteEl.textContent = kind === "search" ? `Catalog results for “${q}”. Plays on YouTube.` : topicNote();
      return;
    }
    destroyFeed();
    surface = kind;
    loadedQuery = q;
    noteEl = el("p", {
      class: "ht-note",
      text: kind === "search" ? `Catalog results for “${q}”. Plays on YouTube.` : topicNote(),
    });
    gridEl = el("div", { class: "ht-grid" });
    statusEl = el("div", { class: "ht-status", role: "status" });
    const sentinel = el("div", { class: "ht-sentinel" });
    feedRoot = el("section", {
      id: "ht-root",
      "aria-label": kind === "search" ? "HackerTube search" : "HackerTube feed",
    }, [
      buildBar(kind),
      noteEl,
      gridEl,
      statusEl,
      sentinel,
    ]);
    applyTheme(feedRoot);
    document.body.append(feedRoot);
    placeFeed();
    io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore();
    }, { root: feedRoot, rootMargin: "800px" });
    io.observe(sentinel);
    loadMore();
  }

  function buildBar(kind) {
    const chips = el("div", { class: "ht-chips" });
    chipEls = [];
    if (kind === "search") {
      chips.append(el("p", { class: "ht-query", text: `“${loadedQuery}”` }));
    } else {
      chipEls = L.SHELVES.map((shelf) => {
        const button = el("button", {
          class: "ht-chip",
          type: "button",
          text: shelf.label,
          "aria-pressed": settings.shelf === shelf.id ? "true" : "false",
          onclick: () => setShelf(shelf.id),
        });
        button.dataset.shelf = shelf.id;
        chips.append(button);
        return button;
      });
    }
    const searching = kind === "search";
    const toggle = el("button", {
      class: "ht-switch",
      type: "button",
      role: "switch",
      "aria-checked": "true",
      "aria-label": searching
        ? "Catalog search on. Show YouTube results."
        : "HackerTube feed on. Switch back to YouTube.",
      onclick: () => (searching ? setSearchEnabled(false) : setFeedEnabled(false)),
    });
    return el("div", { class: "ht-bar" }, [
      logo(),
      chips,
      el("div", { class: "ht-switch-wrap" }, [el("span", { text: searching ? "Search" : "Feed" }), toggle]),
    ]);
  }

  function paintChips() {
    for (const button of chipEls) {
      button.setAttribute("aria-pressed", button.dataset.shelf === settings.shelf ? "true" : "false");
    }
  }

  function destroyFeed() {
    requestGen += 1;
    io?.disconnect();
    io = null;
    feedRoot?.remove();
    feedRoot = null;
    gridEl = null;
    statusEl = null;
    noteEl = null;
    chipEls = [];
    surface = "";
    loadedQuery = "";
    resetPaging();
  }

  function resetAndLoad() {
    if (!gridEl) return;
    resetPaging();
    gridEl.replaceChildren();
    setStatus("");
    loadMore();
  }

  function showSkeletons() {
    gridEl.replaceChildren();
    for (let i = 0; i < 8; i += 1) {
      gridEl.append(el("div", { class: "ht-card ht-skel" }, [
        el("div", { class: "ht-thumb" }),
        el("div", { class: "ht-line" }),
        el("div", { class: "ht-line short" }),
      ]));
    }
  }

  async function loadMore() {
    if (loading || done || !feedRoot) return;
    const gen = requestGen;
    const shelf = settings.shelf;
    loadedShelf = shelf;
    const first = items.length === 0;
    loading = true;
    if (first) showSkeletons();
    try {
      const topicsOn = surface === "feed" && L.normalizeTopics(settings.topics).length > 0;
      const payload = await fetchVideos(shelf, offset, page);
      const batch = Array.isArray(payload) ? payload : (payload?.items || []);
      const finished = Array.isArray(payload)
        ? batch.length < L.PAGE
        : !!payload?.done || (!topicsOn && surface !== "search" && batch.length < L.PAGE);
      if (gen !== requestGen || !feedRoot) return;
      const fresh = [];
      for (const video of batch) {
        const vid = L.safeVid(video && video.vid);
        if (!vid || seen.has(vid)) continue;
        seen.add(vid);
        fresh.push(video);
      }
      offset += batch.length;
      page += 1;
      if (finished || surface === "search") done = true;
      const start = items.length;
      items.push(...fresh);
      if (first) gridEl.replaceChildren();
      fresh.forEach((video, index) => {
        const card = renderCard(video, start + index);
        if (card) gridEl.append(card);
      });
      if (payload && payload.weak && noteEl && surface === "search") {
        noteEl.textContent = `No strong catalog matches for “${loadedQuery}”. Closest videos, playing on YouTube.`;
      }
      if (!items.length) setStatus("empty");
      else if (done && surface !== "search") setStatus("end");
      else setStatus("");
      if (!done) {
        requestAnimationFrame(() => {
          if (gen !== requestGen || !feedRoot) return;
          const sentinel = feedRoot.querySelector(".ht-sentinel");
          if (!sentinel) return;
          const rect = sentinel.getBoundingClientRect();
          if (rect.top < feedRoot.getBoundingClientRect().bottom + 400) loadMore();
        });
      }
    } catch (err) {
      if (gen !== requestGen || !feedRoot) return;
      if (first) gridEl.replaceChildren();
      setStatus("error", err.message || "Could not reach HackerTube");
    } finally {
      if (gen === requestGen) loading = false;
    }
  }

  function renderCard(video, index) {
    const vid = L.safeVid(video.vid);
    if (!vid) return null;
    const thumb = el("div", { class: "ht-thumb" });
    const img = el("img", {
      alt: "",
      src: L.thumbUrl(video),
      decoding: "async",
      loading: index < 8 ? "eager" : "lazy",
    });
    img.addEventListener("error", () => img.remove());
    thumb.append(img);
    if (video.duration_s) {
      thumb.append(el("span", { class: "ht-dur", text: L.formatDuration(video.duration_s) }));
    }
    const open = el("a", { class: "ht-open", href: L.youtubeWatch(vid) }, [
      thumb,
      el("h3", { class: "ht-title", text: video.title || "Untitled" }),
    ]);
    if (video.channel) open.append(el("p", { class: "ht-channel", text: video.channel }));
    const subBits = [];
    if (video.views) subBits.push(L.formatCount(video.views) + " views");
    const when = L.formatWhen(video.published);
    if (when) subBits.push(when);
    if (subBits.length) open.append(el("p", { class: "ht-sub", text: subBits.join(" · ") }));
    open.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      location.assign(open.href);
    });
    return el("article", { class: "ht-card" }, [open]);
  }

  function setStatus(kind, detail) {
    if (!statusEl) return;
    statusEl.replaceChildren();
    if (kind === "empty") {
      if (surface === "search") {
        statusEl.append(
          el("p", { text: `Nothing in the catalog for “${loadedQuery}”.` }),
          el("button", {
            class: "ht-btn ht-btn--ghost",
            type: "button",
            text: "Show YouTube results",
            onclick: () => setSearchEnabled(false),
          }),
        );
        return;
      }
      statusEl.append(el("p", { text: "Nothing on this shelf." }));
    } else if (kind === "end") {
      statusEl.append(el("p", { text: "End of this shelf. Catalog from HackerTube, ODC-By 1.0." }));
    } else if (kind === "error") {
      statusEl.append(
        el("p", { text: detail || "Couldn't load HackerTube." }),
        el("button", {
          class: "ht-btn ht-btn--ghost",
          type: "button",
          text: "Try again",
          onclick: () => {
            done = false;
            setStatus("");
            loadMore();
          },
        }),
        el("button", {
          class: "ht-btn ht-btn--ghost",
          type: "button",
          text: "Back to YouTube",
          onclick: () => setFeedEnabled(false),
        }),
      );
    }
  }

  function closePopup() {
    if (popTimer) {
      clearTimeout(popTimer);
      popTimer = null;
    }
    untrap?.();
    untrap = null;
    popNode?.remove();
    popBack?.remove();
    popNode = null;
    popBack = null;
  }

  function showPopup() {
    if (popupShown || popNode) return;
    if (!L.promptsActive(settings)) return;
    if (!document.body) return;
    popupShown = true;

    const on = !!settings.feedEnabled;
    const modal = viewingHome() && !on;
    const title = on ? "HackerTube feed is on." : "You opened YouTube.";
    const body = on
      ? "The YouTube logo opens that catalog. Playback stays here."
      : (modal
        ? "The home feed is whatever the algorithm queued up. Swap it for HackerTube: videos people on Hacker News have recommended since 2007. They still play here."
        : "Swap the home feed for HackerTube. The logo in the corner will open that catalog, still playing here.");

    const titleEl = el("h2", { class: "ht-pop-title", id: "ht-pop-title", text: title });
    const stat = el("div", { class: "ht-stat", hidden: true });
    const primary = el("button", {
      class: "ht-btn ht-btn--primary",
      type: "button",
      text: on ? "Keep it" : (modal ? "Swap the feed" : "Swap the home feed"),
      onclick: async () => {
        if (!on) await setFeedEnabled(true);
        closePopup();
      },
    });
    const secondary = el("button", {
      class: "ht-btn ht-btn--ghost",
      type: "button",
      text: on ? "Back to YouTube" : "Not this time",
      onclick: async () => {
        if (on) await setFeedEnabled(false);
        closePopup();
      },
    });
    const pause = el("button", {
      class: "ht-btn ht-btn--text",
      type: "button",
      text: "Pause these for 7 days",
      onclick: async () => {
        await storageSet({ popupPausedUntil: Date.now() + L.WEEK });
        closePopup();
      },
    });
    const closer = el("button", {
      class: "ht-x",
      type: "button",
      "aria-label": "Dismiss",
      onclick: () => closePopup(),
    }, [closeIcon()]);

    popNode = el("div", {
      id: "ht-pop",
      class: modal ? "ht-pop--modal" : "ht-pop--toast",
      role: "dialog",
      "aria-modal": modal ? "true" : "false",
      "aria-labelledby": "ht-pop-title",
    }, [
      closer,
      logo(),
      titleEl,
      el("p", { class: "ht-pop-body", text: body }),
      stat,
      el("div", { class: "ht-actions" }, [primary, secondary, pause]),
    ]);
    applyTheme(popNode);
    if (modal) {
      popBack = el("div", { id: "ht-pop-back" });
      popBack.addEventListener("click", () => closePopup());
      document.body.append(popBack, popNode);
      primary.focus();
    } else {
      popNode.style.top = (mastheadHeight() + 12) + "px";
      document.body.append(popNode);
    }

    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closePopup();
        return;
      }
      if (!modal || event.key !== "Tab") return;
      const items = [...popNode.querySelectorAll("button, a")];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    untrap = () => document.removeEventListener("keydown", onKey, true);
    fillStats(stat);
    if (on) popTimer = setTimeout(closePopup, 5000);
  }

  async function fillStats(stat) {
    try {
      const stats = previewing()
        ? { videos: 6454, first_year: "2007", last_year: "2026" }
        : (await ask("ht:stats")).stats;
      if (!stat.isConnected || !stats || !stats.videos) return;
      const from = stats.first_year || "2007";
      const to = stats.last_year || "";
      stat.textContent = `${Number(stats.videos).toLocaleString()} videos` + (to ? ` · ${from}–${to}` : "");
      stat.hidden = false;
    } catch {
      /* the prompt still works without the count */
    }
  }

  function onStorage(changes, area) {
    if (area !== "local") return;
    let touched = false;
    for (const key of Object.keys(L.DEFAULTS)) {
      if (Object.prototype.hasOwnProperty.call(changes, key)) {
        settings[key] = changes[key].newValue;
        touched = true;
      }
    }
    if (!touched) return;
    if (Object.prototype.hasOwnProperty.call(changes, "feedEnabled") || Object.prototype.hasOwnProperty.call(changes, "searchCatalog")) {
      mirrorFlags();
    }
    let reload = false;
    if (Object.prototype.hasOwnProperty.call(changes, "shelf")) {
      settings.shelf = L.normalizeShelf(settings.shelf);
      paintChips();
      if (feedRoot && surface === "feed" && settings.shelf !== loadedShelf) reload = true;
    }
    if (Object.prototype.hasOwnProperty.call(changes, "topics")) {
      settings.topics = L.normalizeTopics(settings.topics);
      if (noteEl && surface === "feed") noteEl.textContent = topicNote();
      if (feedRoot && surface === "feed") reload = true;
    }
    if (reload) resetAndLoad();
    applyFeed();
  }

  function onNavigate() {
    applyFeed();
  }

  async function boot() {
    if (!shouldRun()) {
      document.documentElement.classList.remove("ht-on");
      return;
    }
    try {
      const stored = await chrome.storage.local.get(L.DEFAULTS);
      settings = { ...L.DEFAULTS, ...stored };
      settings.shelf = L.normalizeShelf(settings.shelf);
      settings.topics = L.normalizeTopics(settings.topics);
      settings.searchCatalog = !!settings.searchCatalog;
      mirrorFlags();
    } catch {
      document.documentElement.classList.remove("ht-on");
      return;
    }
    applyFeed();
    setTimeout(showPopup, 280);
    chrome.storage.onChanged.addListener(onStorage);
    document.addEventListener("yt-navigate-finish", onNavigate);
    window.addEventListener("popstate", onNavigate);
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      popupShown = false;
      applyFeed();
      showPopup();
    });
    const themeObs = new MutationObserver(() => {
      applyTheme(feedRoot);
      applyTheme(popNode);
    });
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["dark", "theme"] });
    window.addEventListener("resize", placeFeed);
  }

  function previewBoot() {
    document.documentElement.setAttribute("dark", "");
    const hash = location.hash;
    settings = {
      ...L.DEFAULTS,
      feedEnabled: hash === "#feed" || hash === "#on" || hash === "#topics",
      searchCatalog: hash === "#search",
      topics: hash === "#topics" ? ["software", "math-theory"] : [],
      popupEveryVisit: true,
      shelf: "foryou",
    };
    applyFeed();
    if (hash !== "#feed" && hash !== "#search" && hash !== "#topics") showPopup();
    window.addEventListener("hashchange", () => {
      closePopup();
      popupShown = false;
      const next = location.hash;
      settings.feedEnabled = next === "#feed" || next === "#on" || next === "#topics";
      settings.searchCatalog = next === "#search";
      settings.topics = next === "#topics" ? ["software", "math-theory"] : [];
      applyFeed();
      if (next !== "#feed" && next !== "#search" && next !== "#topics") showPopup();
    });
  }

  function whenReady(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true });
    else fn();
  }

  const PREVIEW_VIDEOS = [
    {
      vid: "fNk_zzaMoSs",
      title: "Vectors | Chapter 1, Essence of linear algebra",
      channel: "3Blue1Brown",
      published: "2016-08-06T00:05:49Z",
      duration_s: 592,
      views: 12988516,
      why_hn: "HN's go-to recommendation for learning linear algebra intuition, repeatedly credited with making concepts click and complementing textbooks.",
      hn: { recommenders: 17, first: "2018", last: "2026" },
    },
    {
      vid: "FITJMJjASUs",
      title: "Ruby Conf 12 - Y Not- Adventures in Functional Programming by Jim Weirich",
      channel: "Confreaks",
      published: "2012-11-11T01:26:45Z",
      duration_s: 3202,
      views: 65385,
      why_hn: "Repeatedly recommended as the talk that makes the Y combinator click, even for people who do not use Ruby.",
      hn: { recommenders: 17, first: "2013", last: "2026" },
    },
    {
      vid: "NGFhc8R_uO4",
      title: "Indistinguishable From Magic: Manufacturing Modern Computer Chips",
      channel: "Andor Gafotas",
      published: "2012-08-02T17:03:45Z",
      duration_s: 3680,
      views: 208862,
      why_hn: "HN's usual in-depth introduction to how modern chips are actually manufactured.",
      hn: { recommenders: 19, first: "2016", last: "2024" },
    },
    {
      vid: "Unzc731iCUY",
      title: "How to Speak",
      channel: "MIT OpenCourseWare",
      published: "2019-12-20T19:24:42Z",
      duration_s: 3823,
      views: 23520984,
      why_hn: "The lecture HN sends people who are about to give a talk.",
      hn: { recommenders: 17, first: "2020", last: "2025" },
    },
  ];

  if (previewing()) whenReady(previewBoot);
  else {
    prehide();
    whenReady(boot);
  }
})();
