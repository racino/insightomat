import { clampText, escapeHtml } from "@/lib/text";

const POSITIONS = ["bottom-right", "bottom-left", "top-right", "top-left", "center"];
const OPEN_MODES = ["overlay", "window"];
const TRIGGERS = ["manual", "delay", "scroll", "click", "page"];
const SCROLL_UNITS = ["percent", "px"];
const FREQUENCIES = ["always", "session", "once"];

export function defaultWidget() {
  return {
    text: "Masz chwilę? Prosimy o wypełnienie krótkiej ankiety.",
    button: "Rozpocznij",
    width: 400,
    height: 640,
    position: "bottom-right",
    openMode: "overlay",
    trigger: "manual",
    delay: 5,
    scroll: 50,
    scrollUnit: "percent",
    selector: "",
    page: "",
    frequency: "session",
  };
}

function readInt(value, min, max) {
  if (typeof value === "string" && value.trim() === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < min || number > max) return null;
  return number;
}

function choice(value, allowed) {
  return allowed.includes(value) ? value : null;
}

export function presentWidget(value) {
  const widget = defaultWidget();
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  if (typeof source.text === "string") widget.text = source.text.slice(0, 2000);
  if (typeof source.button === "string" && source.button.trim()) widget.button = source.button.trim().slice(0, 40);
  const width = readInt(source.width, 280, 960);
  if (width != null) widget.width = width;
  const height = readInt(source.height, 320, 900);
  if (height != null) widget.height = height;
  if (choice(source.position, POSITIONS)) widget.position = source.position;
  if (choice(source.openMode, OPEN_MODES)) widget.openMode = source.openMode;
  if (choice(source.trigger, TRIGGERS)) widget.trigger = source.trigger;
  if (choice(source.scrollUnit, SCROLL_UNITS)) widget.scrollUnit = source.scrollUnit;
  const delay = readInt(source.delay, 0, 3600);
  if (delay != null) widget.delay = delay;
  const scroll = readInt(source.scroll, 1, widget.scrollUnit === "px" ? 20000 : 100);
  if (scroll != null) widget.scroll = scroll;
  else if (widget.scrollUnit === "percent" && widget.scroll > 100) widget.scroll = 50;
  if (typeof source.selector === "string") widget.selector = source.selector.trim().slice(0, 200);
  if (typeof source.page === "string") widget.page = source.page.trim().slice(0, 300);
  if (choice(source.frequency, FREQUENCIES)) widget.frequency = source.frequency;
  return widget;
}

export function normalizeWidget(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Ustawienia widgetu są nieprawidłowe" };
  }
  const widget = defaultWidget();
  if ("text" in input) widget.text = clampText(input.text, 2000);
  if ("button" in input) widget.button = clampText(input.button, 40) || widget.button;
  if ("width" in input) {
    const width = readInt(input.width, 280, 960);
    if (width == null) return { ok: false, error: "Szerokość okna musi być liczbą od 280 do 960" };
    widget.width = width;
  }
  if ("height" in input) {
    const height = readInt(input.height, 320, 900);
    if (height == null) return { ok: false, error: "Wysokość okna musi być liczbą od 320 do 900" };
    widget.height = height;
  }
  if ("position" in input) {
    if (!choice(input.position, POSITIONS)) return { ok: false, error: "Pozycja okna jest nieprawidłowa" };
    widget.position = input.position;
  }
  if ("openMode" in input) {
    if (!choice(input.openMode, OPEN_MODES)) return { ok: false, error: "Sposób otwarcia jest nieprawidłowy" };
    widget.openMode = input.openMode;
  }
  if ("trigger" in input) {
    if (!choice(input.trigger, TRIGGERS)) return { ok: false, error: "Trigger jest nieprawidłowy" };
    widget.trigger = input.trigger;
  }
  if ("scrollUnit" in input) {
    if (!choice(input.scrollUnit, SCROLL_UNITS)) return { ok: false, error: "Jednostka scrolla jest nieprawidłowa" };
    widget.scrollUnit = input.scrollUnit;
  }
  if ("delay" in input) {
    const delay = readInt(input.delay, 0, 3600);
    if (delay == null) return { ok: false, error: "Czas musi być liczbą sekund od 0 do 3600" };
    widget.delay = delay;
  }
  if ("scroll" in input || "scrollUnit" in input) {
    const scroll = readInt("scroll" in input ? input.scroll : widget.scroll, 1, widget.scrollUnit === "px" ? 20000 : 100);
    if (scroll == null) {
      return {
        ok: false,
        error: widget.scrollUnit === "px"
          ? "Scroll w pikselach musi być liczbą od 1 do 20000"
          : "Scroll w procentach musi być liczbą od 1 do 100",
      };
    }
    widget.scroll = scroll;
  }
  if ("selector" in input) widget.selector = clampText(input.selector, 200);
  if ("page" in input) widget.page = clampText(input.page, 300);
  if ("frequency" in input) {
    if (!choice(input.frequency, FREQUENCIES)) return { ok: false, error: "Częstotliwość jest nieprawidłowa" };
    widget.frequency = input.frequency;
  }
  if (widget.trigger === "click" && !widget.selector) return { ok: false, error: "Podaj selektor CSS" };
  if (widget.trigger === "page" && !widget.page) return { ok: false, error: "Podaj adres strony" };
  return { ok: true, widget };
}

export function widgetSnippet(scriptUrl) {
  const src = escapeHtml(String(scriptUrl || ""));
  return `<script>
  (function (w) {
    var current = w.Webankieta;
    if (current && typeof current.show === "function" && current._widgets) return;
    var stub = typeof current === "function" ? current : function () {};
    stub.q = stub.q || (current && current.q) || [];
    stub.show = function () { stub.q.push(["show"].concat([].slice.call(arguments))); };
    stub.hide = function () { stub.q.push(["hide"].concat([].slice.call(arguments))); };
    w.Webankieta = stub;
  })(window);
</script>
<script src="${src}" async></script>`;
}

export function widgetCalls(slug) {
  const id = JSON.stringify(String(slug || ""));
  return `Webankieta.show(${id})\nWebankieta.hide(${id})`;
}

function jsEmbed(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function publicConfig(config) {
  const widget = presentWidget(config);
  return {
    slug: String(config.slug || ""),
    surveyUrl: String(config.surveyUrl || ""),
    text: widget.text,
    button: widget.button,
    width: widget.width,
    height: widget.height,
    position: widget.position,
    openMode: widget.openMode,
    trigger: widget.trigger,
    delay: widget.delay,
    scroll: widget.scroll,
    scrollUnit: widget.scrollUnit,
    selector: widget.selector,
    page: widget.page,
    frequency: widget.frequency,
    auto: Boolean(config.auto) && widget.trigger !== "manual",
  };
}

const RUNTIME = `
  const current = window.Webankieta;
  let queue = [];
  let api = current && current._widgets && typeof current.show === "function" ? current : null;
  if (api) {
    queue = Array.isArray(api.q) ? api.q.slice() : [];
    api.q = [];
  } else {
    if (current && Array.isArray(current.q)) queue = current.q.slice();
    api = {
      q: [],
      _widgets: {},
      _pending: [],
      _armed: {},
      _timers: {},
      _seen: {},
      _listening: false,
    };
    api.show = function (slug, options) {
      const config = api._widgets[slug];
      if (!config) {
        api._pending.push(["show", slug, options || null]);
        return;
      }
      whenReady(function () { openWidget(config); });
    };
    api.hide = function (slug) {
      if (!api._widgets[slug]) {
        api._pending.push(["hide", slug]);
        return;
      }
      whenReady(function () { removeHost(slug); });
    };
    window.Webankieta = api;
  }
  api._widgets = api._widgets || {};
  api._pending = api._pending || [];
  api._armed = api._armed || {};
  api._timers = api._timers || {};
  api._seen = api._seen || {};
  if (incoming && incoming.slug) {
    clearTimeout(api._timers[incoming.slug]);
    delete api._timers[incoming.slug];
    api._widgets[incoming.slug] = incoming;
  }
  drain(queue);
  if (incoming && incoming.slug) flush(incoming.slug);
  if (incoming && incoming.slug && incoming.auto && !api._armed[incoming.slug]) {
    api._armed[incoming.slug] = true;
    evaluate(incoming);
  }

  function whenReady(fn) {
    if (document.body) fn();
    else document.addEventListener("DOMContentLoaded", fn, { once: true });
  }

  function drain(items) {
    (items || []).forEach(function (item) {
      if (!Array.isArray(item) || !item.length) return;
      const command = item[0];
      const args = item.slice(1);
      if (command === "show") api.show.apply(api, args);
      else if (command === "hide") api.hide.apply(api, args);
    });
  }

  function flush(slug) {
    const keep = [];
    api._pending.forEach(function (item) {
      if (!item || item[1] !== slug) {
        keep.push(item);
        return;
      }
      if (item[0] === "show") api.show(item[1], item[2] || undefined);
      else if (item[0] === "hide") api.hide(item[1]);
    });
    api._pending = keep;
  }

  function storageKey(slug) {
    return "webankieta:" + slug;
  }

  function readFlag(config) {
    try {
      const key = storageKey(config.slug);
      if (config.frequency === "session") return sessionStorage.getItem(key) === "1";
      if (config.frequency === "once") return localStorage.getItem(key) === "1";
    } catch (error) {
      return false;
    }
    return false;
  }

  function writeFlag(config) {
    if (!config || config.frequency === "always") return;
    try {
      const key = storageKey(config.slug);
      if (config.frequency === "session") sessionStorage.setItem(key, "1");
      if (config.frequency === "once") localStorage.setItem(key, "1");
    } catch (error) {
      return;
    }
  }

  function pageOk(config) {
    const fragment = String(config.page || "").trim().toLowerCase();
    if (!fragment) return config.trigger !== "page";
    return String(location.href || "").toLowerCase().indexOf(fragment) !== -1;
  }

  function reached(config) {
    const top = window.scrollY || document.documentElement.scrollTop || 0;
    if (config.scrollUnit === "px") return top >= Number(config.scroll);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (max <= 0) return true;
    return (top / max) * 100 >= Number(config.scroll);
  }

  function tryAuto(config) {
    const live = api._widgets[config.slug] || config;
    if (!live.auto || !pageOk(live)) return;
    if (live.frequency !== "always" && readFlag(live)) return;
    const stamp = live.frequency === "always" ? location.href : "1";
    if (api._seen[live.slug] === stamp) return;
    api._seen[live.slug] = stamp;
    writeFlag(live);
    whenReady(function () { openWidget(live); });
  }

  function restartDelay(config) {
    clearTimeout(api._timers[config.slug]);
    delete api._timers[config.slug];
    const live = api._widgets[config.slug] || config;
    if (!live.auto || live.trigger !== "delay" || !pageOk(live)) return;
    api._timers[live.slug] = setTimeout(function () {
      delete api._timers[live.slug];
      tryAuto(live);
    }, Math.max(0, Number(live.delay) || 0) * 1000);
  }

  function ensureListeners() {
    if (api._listening) return;
    api._listening = true;
    document.addEventListener("click", function (event) {
      const target = event.target;
      const el = target && target.nodeType === 1 ? target : target && target.parentElement;
      if (!el || !el.closest || el.closest("[data-webankieta]")) return;
      Object.keys(api._widgets).forEach(function (slug) {
        const config = api._widgets[slug];
        if (!config.auto || config.trigger !== "click" || !config.selector || !pageOk(config)) return;
        try {
          if (el.closest(config.selector)) tryAuto(config);
        } catch (error) {
          return;
        }
      });
    }, true);
    window.addEventListener("scroll", function () {
      Object.keys(api._widgets).forEach(function (slug) {
        const config = api._widgets[slug];
        if (!config.auto || config.trigger !== "scroll" || !pageOk(config)) return;
        if (reached(config)) tryAuto(config);
      });
    }, { passive: true });
    const onNav = function () {
      Object.keys(api._widgets).forEach(function (slug) {
        const config = api._widgets[slug];
        if (!config.auto) return;
        if (config.trigger === "delay") restartDelay(config);
        else if (config.trigger === "page") tryAuto(config);
        else if (config.trigger === "scroll" && pageOk(config) && reached(config)) tryAuto(config);
      });
    };
    window.addEventListener("popstate", onNav);
    window.addEventListener("webankieta:nav", onNav);
    patchHistory();
  }

  function patchHistory() {
    ["pushState", "replaceState"].forEach(function (name) {
      const original = history[name];
      if (!original || original.__webankieta) return;
      const wrapped = function () {
        const result = original.apply(this, arguments);
        window.dispatchEvent(new Event("webankieta:nav"));
        return result;
      };
      wrapped.__webankieta = true;
      history[name] = wrapped;
    });
  }

  function evaluate(config) {
    if (!config.auto) return;
    ensureListeners();
    if (config.trigger === "delay") restartDelay(config);
    else if (config.trigger === "scroll" && pageOk(config) && reached(config)) tryAuto(config);
    else if (config.trigger === "page") tryAuto(config);
  }

  function removeHost(slug) {
    const nodes = document.querySelectorAll("[data-webankieta]");
    for (let index = 0; index < nodes.length; index += 1) {
      if (nodes[index].getAttribute("data-webankieta") === slug) nodes[index].remove();
    }
  }

  function place(host, position) {
    host.style.top = "auto";
    host.style.right = "auto";
    host.style.bottom = "auto";
    host.style.left = "auto";
    host.style.transform = "none";
    const gap = "16px";
    if (position === "center") {
      host.style.top = "50%";
      host.style.left = "50%";
      host.style.transform = "translate(-50%, -50%)";
    } else if (position === "bottom-left") {
      host.style.bottom = gap;
      host.style.left = gap;
    } else if (position === "top-right") {
      host.style.top = gap;
      host.style.right = gap;
    } else if (position === "top-left") {
      host.style.top = gap;
      host.style.left = gap;
    } else {
      host.style.bottom = gap;
      host.style.right = gap;
    }
  }

  function surveySrc(config) {
    const join = String(config.surveyUrl || "").indexOf("?") === -1 ? "?" : "&";
    return config.surveyUrl + join + "embed=1";
  }

  function fillSurvey(body, config) {
    body.textContent = "";
    body.style.padding = "0";
    body.style.overflow = "hidden";
    const frame = document.createElement("iframe");
    frame.src = surveySrc(config);
    frame.title = "Ankieta";
    frame.setAttribute("style", "position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff;");
    body.appendChild(frame);
  }

  function fillIntro(body, config) {
    body.textContent = "";
    body.style.padding = "20px 20px 16px";
    body.style.overflow = "auto";
    const text = String(config.text || "").trim();
    if (text) {
      const paragraph = document.createElement("p");
      paragraph.textContent = text;
      paragraph.setAttribute("style", "white-space:pre-wrap;font:15px/1.5 ui-sans-serif,system-ui,sans-serif;color:#1c1917;margin:0 28px 16px 0;");
      body.appendChild(paragraph);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = config.button || "Rozpocznij";
    button.setAttribute("style", "border:0;border-radius:8px;background:#111;color:#fff;padding:10px 14px;font:600 14px/1.2 ui-sans-serif,system-ui,sans-serif;cursor:pointer;");
    button.addEventListener("click", function () {
      if (config.openMode === "window") {
        const opened = window.open(config.surveyUrl, "webankieta_" + config.slug, "popup=yes,width=" + config.width + ",height=" + config.height);
        if (opened) removeHost(config.slug);
        return;
      }
      fillSurvey(body, config);
    });
    body.appendChild(button);
  }

  function openWidget(config) {
    const live = api._widgets[config.slug] || config;
    const text = String(live.text || "").trim();
    const popup = live.openMode === "window";
    if (!text && popup) {
      const opened = window.open(live.surveyUrl, "webankieta_" + live.slug, "popup=yes,width=" + live.width + ",height=" + live.height);
      if (opened) {
        removeHost(live.slug);
        return;
      }
    }
    removeHost(live.slug);
    const host = document.createElement("div");
    host.setAttribute("data-webankieta", live.slug);
    host.style.all = "initial";
    host.style.display = "block";
    host.style.position = "fixed";
    host.style.zIndex = "2147483646";
    const width = Math.max(160, Math.min(Number(live.width) || 400, window.innerWidth - 24));
    const height = Math.max(160, Math.min(Number(live.height) || 640, window.innerHeight - 24));
    host.style.width = width + "px";
    host.style.height = height + "px";
    host.style.maxWidth = "calc(100vw - 24px)";
    host.style.maxHeight = "calc(100vh - 24px)";
    place(host, live.position);
    document.body.appendChild(host);
    const root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    const card = document.createElement("div");
    card.setAttribute("style", "position:relative;display:flex;flex-direction:column;width:100%;height:100%;box-sizing:border-box;background:#fff;color:#1c1917;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.22);overflow:hidden;");
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Zamknij");
    close.textContent = "×";
    close.setAttribute("style", "position:absolute;top:8px;right:8px;z-index:2;width:32px;height:32px;border:0;border-radius:999px;background:rgba(255,255,255,.92);color:#1c1917;cursor:pointer;font:18px/32px ui-sans-serif,system-ui,sans-serif;");
    close.addEventListener("click", function () { removeHost(live.slug); });
    const body = document.createElement("div");
    body.setAttribute("style", "position:relative;flex:1;min-height:0;box-sizing:border-box;");
    body.style.zIndex = "1";
    close.style.zIndex = "2";
    card.appendChild(body);
    card.appendChild(close);
    root.appendChild(card);
    if (!text && !popup) fillSurvey(body, live);
    else fillIntro(body, live);
  }
`;

export function renderWidgetScript(config) {
  const safe = config && config.slug ? publicConfig(config) : null;
  return `"use strict";\n(() => {\nconst incoming = ${jsEmbed(safe)};\n${RUNTIME}\n})();\n`;
}
