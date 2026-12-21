"use strict";
(() => {
  const find = selector => document.querySelector(selector);
  const select = find("#language");
  const here = new URL(location.href);
  const isHome = Boolean(find("#home"));
  const local = location.protocol === "file:";
  const hash = "#youtube-shorts";

  if (isHome) {
    const supported = Array.from(select.options, option => option.value);
    const fixed = document.documentElement.dataset.locale;
    const candidates = [here.searchParams.get("lang"), fixed, ...(navigator.languages || [navigator.language]), "en"];
    const current = candidates.map(value => (value || "").toLowerCase().split(/[_-]/)[0])
      .find(value => supported.includes(value));
    const template = document.getElementById("home-" + current);
    if (template) find("#home").replaceChildren(template.content.cloneNode(true));
    const view = find("#home [data-language]");
    document.documentElement.lang = view.lang;
    document.title = view.dataset.title;
    for (const tag of document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]')) {
      tag.content = view.dataset.title;
    }
    for (const tag of document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]')) {
      tag.content = view.dataset.description;
    }
    if (here.searchParams.get("view") === "vertical") {
      for (const link of view.querySelectorAll(".work a:not(.play)")) link.hash = hash;
    }
    select.setAttribute("aria-label", view.dataset.language);
    select.value = current;
    select.addEventListener("change", () => {
      const url = new URL(location.href);
      if (fixed) {
        url.pathname = new URL(select.selectedOptions[0].dataset.link, here).pathname;
        url.searchParams.delete("lang");
      } else url.searchParams.set("lang", select.value);
      location.assign(url.href);
    });
    select.parentElement.hidden = false;
    find("#home").classList.add("ready");
    return;
  }

  const media = find(".screen");
  const player = find("video");
  const cover = find(".trailer");
  const alertLink = find("#fallback");
  const quiz = find(".quiz");
  const copy = find("#copy");
  const address = find("#url");
  const response = find("#copy-status");
  const formats = Array.from(document.querySelectorAll("[data-format]"));
  const seek = find("#seek");
  let pendingSeek = false;
  let seekTimeout = 0;
  let version = 0;
  let vertical = false;

  function cancelSeek() {
    clearTimeout(seekTimeout);
    pendingSeek = false;
  }

  function resetCover() {
    const restoreFocus = document.activeElement === player;
    player.pause();
    cancelSeek();
    player.hidden = true;
    cover.hidden = false;
    if (restoreFocus) cover.focus({ preventScroll: true });
  }

  function switchFormat(tall) {
    version++;
    resetCover();
    vertical = tall;
    const option = formats[tall ? 1 : 0];
    for (const item of formats) item.setAttribute("aria-pressed", String(item === option));
    media.classList.toggle("vertical", tall);
    alertLink.hidden = true;
    player.preload = "none";
    const orientation = option.textContent;
    cover.setAttribute("aria-label", cover.dataset.label + " · " + orientation);
    player.setAttribute("aria-label", player.dataset.label + " · " + orientation);
    [player.width, player.height] = tall ? [1080, 1920] : [1920, 1080];
    alertLink.href = cover.href = player.src = option.href;
    player.querySelector("a").href = option.href;
    player.poster = find(".trailer img").src = option.dataset.poster;
    for (const link of document.querySelectorAll(".languages a,.next")) link.hash = tall ? hash : "";
    for (const link of document.querySelectorAll(".studio,.back,.brand,#aquarium-puzzle")) {
      const dest = new URL(link.href);
      if (tall) dest.searchParams.set("view", "vertical");
      else dest.searchParams.delete("view");
      link.href = dest.href;
    }
    address.value = local ? find(".play").href : find('link[rel="canonical"]').href + (tall ? hash : "");
    address.hidden = true;
    response.textContent = "";
  }

  function failure() {
    alertLink.hidden = false;
    resetCover();
  }

  function showPlayer() {
    alertLink.hidden = true;
    player.hidden = false;
    cover.hidden = true;
    player.focus({preventScroll: true});
  }

  function jumpToClue() {
    if (!pendingSeek) return;
    cancelSeek();
    try {
      player.currentTime = Number(formats[vertical ? 1 : 0].dataset.clue);
      player.pause();
    } catch {
      failure();
    }
  }

  function plainClick(event) {
    return !(event.button || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey);
  }

  cover.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    cancelSeek();
    showPlayer();
    const request = version;
    player.play().catch(error => {
      if (request === version && !pendingSeek && error.name !== "AbortError") failure();
    });
  });
  player.addEventListener("error", () => {
    if (!player.hidden && player.error) failure();
  });
  player.addEventListener("ended", resetCover);
  player.addEventListener("loadedmetadata", jumpToClue);
  player.addEventListener("play", () => { if (!player.paused) cancelSeek(); });
  seek.addEventListener("click", () => {
    cancelSeek();
    showPlayer();
    player.pause();
    pendingSeek = true;
    if (player.readyState >= 1) jumpToClue();
    else {
      player.preload = "metadata";
      seekTimeout = setTimeout(() => { if (pendingSeek) failure(); }, 12000);
      player.load();
    }
  });
  formats.forEach((item, index) => item.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    if (Boolean(index) === vertical) return;
    switchFormat(Boolean(index));
    const url = new URL(location.href);
    url.hash = vertical ? hash : "";
    // Some file viewers disallow replacing the history entry.
    try { history.replaceState(history.state, "", url.href); } catch { location.hash = url.hash; }
  }));
  for (const item of formats) {
    item.addEventListener("keydown", event => {
      if (event.key !== " ") return;
      event.preventDefault();
      item.click();
    });
  }
  window.addEventListener("hashchange", () => {
    if ((location.hash === hash) !== vertical) switchFormat(location.hash === hash);
  });
  select.addEventListener("change", () => {
    const url = new URL(select.selectedOptions[0].dataset.link, location.href);
    if (vertical) url.hash = hash;
    location.assign(url.href);
  });
  select.parentElement.hidden = false;
  copy.addEventListener("click", async () => {
    const request = version;
    response.textContent = "";
    try {
      await navigator.clipboard.writeText(address.value);
      if (request !== version) return;
      address.hidden = true;
      response.textContent = copy.dataset.success;
    } catch {
      if (request !== version) return;
      response.textContent = copy.dataset.failed;
      address.hidden = false;
      address.focus();
      address.select();
    }
  });
  if (local) {
    copy.textContent = copy.dataset.local;
    address.setAttribute("aria-label", copy.dataset.local);
  }
  quiz.addEventListener("click", event => {
    const answer = event.target.closest("button[data-result]");
    if (!answer) return;
    quiz.querySelectorAll("[data-result]").forEach(button =>
      button.setAttribute("aria-pressed", String(button === answer)));
    const status = find(".quiz-status");
    status.dataset.state = answer.dataset.result;
    status.textContent = answer.dataset.feedback;
  });
  switchFormat(location.hash === hash);
  quiz.hidden = copy.hidden = seek.hidden = false;
})();
