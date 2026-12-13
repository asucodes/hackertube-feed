const HT = globalThis.HTLib;

const feed = document.getElementById("feed");
const ask = document.getElementById("ask");
const catalog = document.getElementById("catalog");
const state = document.getElementById("state");
const pause = document.getElementById("pause");
const resume = document.getElementById("resume");
const topics = document.getElementById("topics");

for (const area of HT.AREAS) {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = area.id;
  input.addEventListener("change", saveTopics);
  const name = document.createElement("span");
  name.textContent = area.name;
  const label = document.createElement("label");
  label.className = "topic";
  label.append(input, name);
  topics.append(label);
}

function selectedTopics() {
  return HT.normalizeTopics([...topics.querySelectorAll("input:checked")].map((input) => input.value));
}

function saveTopics() {
  const store = globalThis.chrome?.storage?.local;
  const next = selectedTopics();
  if (!store) return;
  store.set({ topics: next });
}

function paint(settings) {
  const picked = new Set(HT.normalizeTopics(settings.topics));
  feed.checked = !!settings.feedEnabled;
  ask.checked = !!settings.popupEveryVisit;
  catalog.checked = !!settings.searchCatalog;
  state.textContent = settings.feedEnabled ? "On" : "Off";
  state.classList.toggle("on", !!settings.feedEnabled);
  for (const input of topics.querySelectorAll("input")) input.checked = picked.has(input.value);

  const until = Number(settings.popupPausedUntil) || 0;
  const paused = until > Date.now();
  pause.hidden = !paused;
  resume.hidden = !paused;
  if (paused) {
    const when = new Date(until).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    pause.textContent = "Prompts paused until " + when + ".";
  }
}

const store = globalThis.chrome?.storage?.local;
if (store) store.get(HT.DEFAULTS).then(paint);
else paint(HT.DEFAULTS);

feed.addEventListener("change", () => {
  store?.set({ feedEnabled: feed.checked });
});

ask.addEventListener("change", () => {
  store?.set({ popupEveryVisit: ask.checked });
});

catalog.addEventListener("change", () => {
  store?.set({ searchCatalog: catalog.checked });
});

resume.addEventListener("click", () => {
  store?.set({ popupPausedUntil: 0 });
});

if (globalThis.chrome?.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    store.get(HT.DEFAULTS).then(paint);
  });
}
