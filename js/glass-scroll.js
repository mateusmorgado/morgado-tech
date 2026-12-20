/* Glass scrollbar (2026-12-08): the page's native scrollbar is hidden on desktop and replaced by a frosted-glass thumb
   that picks up the colours of whatever is passing beside it (red next to the ChecklistPro card, navy in the hero,
   yellow next to a yellow button ...). Scrolling itself stays native: wheel, keys, touchpad, find-in-page all work as before.
   The thumb can be dragged and the track clicked like a normal scrollbar. Touch screens and forced-colours mode keep
   the system scrollbar. */
(function () {
  const R = document.documentElement;
  if (
    !matchMedia("(hover:hover) and (pointer:fine)").matches ||
    matchMedia("(forced-colors: active)").matches
  )
    return;
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const css = `
@property --gs-c{syntax:'<color>';inherits:true;initial-value:#8890A3}
html.gs-on{scrollbar-width:none}
html.gs-on::-webkit-scrollbar{width:0;height:0;display:none}
.gs-rail{position:fixed;top:0;right:0;bottom:0;width:18px;z-index:60;opacity:0;pointer-events:none;transition:opacity .35s ease}
html.gs-on .gs-rail.on{opacity:1;pointer-events:auto}
html.hero-intro .gs-rail{opacity:0!important;pointer-events:none!important}
.gs-thumb{position:absolute;top:0;right:3px;width:10px;border-radius:999px;will-change:transform;cursor:var(--cur-pointer,pointer);
  --gs-c:#8890A3;
  background:
    linear-gradient(90deg,rgba(255,255,255,.55) 0,rgba(255,255,255,.12) 38%,rgba(255,255,255,0) 60%,rgba(255,255,255,.18) 100%),
    linear-gradient(180deg,color-mix(in srgb,var(--gs-c) 78%,rgba(255,255,255,.4)),color-mix(in srgb,var(--gs-c) 62%,transparent));
  -webkit-backdrop-filter:blur(6px) saturate(1.9) brightness(1.08);backdrop-filter:blur(6px) saturate(1.9) brightness(1.08);
  border:1px solid rgba(255,255,255,.5);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.7),inset 0 -1px 2px rgba(0,0,0,.12),0 0 14px -1px color-mix(in srgb,var(--gs-c) 70%,transparent),0 3px 10px -3px rgba(10,14,25,.35);
  transition:--gs-c .5s ease,width .2s ease,right .2s ease,border-color .3s}
/* night: quieter glass (Mateus 2026-12-08: "too strong"): dimmer tint, faint edge, small glow */
[data-theme="dark"] .gs-thumb{opacity:.62;border-color:rgba(255,255,255,.14);
  background:linear-gradient(90deg,rgba(255,255,255,.22) 0,rgba(255,255,255,.05) 40%,rgba(255,255,255,0) 60%,rgba(255,255,255,.08) 100%),
    linear-gradient(180deg,color-mix(in srgb,var(--gs-c) 45%,rgba(255,255,255,.08)),color-mix(in srgb,var(--gs-c) 30%,transparent));
  box-shadow:inset 0 1px 1px rgba(255,255,255,.18),0 0 8px -2px color-mix(in srgb,var(--gs-c) 35%,transparent)}
.gs-rail:hover .gs-thumb,.gs-thumb.drag{opacity:1}
.gs-rail:hover .gs-thumb,.gs-thumb.drag{width:13px;right:2px}
html.gs-drag,html.gs-drag *{user-select:none;-webkit-user-select:none}
@media (prefers-reduced-motion: reduce){.gs-thumb{transition:width .2s,right .2s}}`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  const rail = document.createElement("div");
  rail.className = "gs-rail";
  rail.setAttribute("aria-hidden", "true");
  const th = document.createElement("div");
  th.className = "gs-thumb";
  rail.appendChild(th);
  R.classList.add("gs-on");

  let vh = 0,
    dh = 0,
    tH = 0,
    tY = 0,
    max = 0;
  function measure() {
    vh = innerHeight;
    dh = Math.max(R.scrollHeight, document.body ? document.body.scrollHeight : 0);
    max = dh - vh;
    tH = Math.max(44, Math.round((vh * vh) / Math.max(dh, 1)));
    th.style.height = tH + "px";
    rail.classList.toggle("on", max > 4);
    place();
  }
  function place() {
    tY = max > 0 ? Math.round((scrollY / max) * (vh - tH)) : 0;
    th.style.transform = "translateY(" + tY + "px)";
  }

  /* ---------- colour sampling ---------- */
  const cv = document.createElement("canvas");
  cv.width = cv.height = 6;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const imgCache = new WeakMap();
  const one = document.createElement("canvas");
  one.width = one.height = 1;
  const ox = one.getContext("2d", { willReadFrequently: true });
  const pc = new Map();
  const parse = (s) => {
    if (!s || s === "transparent" || s === "none") return null;
    let c = pc.get(s);
    if (c !== undefined) return c;
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (m && m.index === 0) {
      const p = m[1]
        .split(/[ ,/]+/)
        .filter(Boolean)
        .map(Number);
      c = { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    } else {
      ox.clearRect(0, 0, 1, 1);
      ox.fillStyle = "#000";
      ox.fillStyle = s;
      ox.fillRect(0, 0, 1, 1);
      const d = ox.getImageData(0, 0, 1, 1).data;
      c = d[3] ? { r: d[0], g: d[1], b: d[2], a: d[3] / 255 } : null;
    }
    if (pc.size > 400) pc.clear();
    pc.set(s, c);
    return c;
  };
  function avgPixels(src, w, h) {
    try {
      cx.clearRect(0, 0, 6, 6);
      cx.drawImage(src, 0, 0, 6, 6);
      const d = cx.getImageData(0, 0, 6, 6).data;
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3] / 255;
        if (a < 0.3) continue;
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
      return n > 6 ? { r: r / n, g: g / n, b: b / n, a: 1 } : null;
    } catch (e) {
      return null;
    }
  } /* tainted (cross-origin) or not ready: no colour */
  function mediaColor(el) {
    if (el.tagName === "IMG") {
      if (!el.complete || !el.naturalWidth) return null;
      const k = el.currentSrc || el.src;
      let c = imgCache.get(el);
      if (c && c.k === k) return c.v;
      const v = avgPixels(el);
      imgCache.set(el, { k, v });
      return v;
    }
    if (el.tagName === "VIDEO") {
      if (el.readyState < 2) return null;
      return avgPixels(el);
    }
    return null;
  }
  /* gradients: the colour at the sampled spot of a linear gradient (top-to-bottom or left-to-right), else the average */
  function gradColor(bi, el, x, y) {
    const g = bi.slice(bi.indexOf("gradient"));
    const all = (g.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g) || [])
      .map(parse)
      .filter(Boolean);
    if (!all.length) return null;
    const A = all.reduce((s, c) => s + c.a, 0) / all.length;
    if (A < 0.6)
      return null; /* a mostly see-through scrim over a photo is not the colour you see: look underneath it */
    if (/^linear-gradient\(/.test(bi) && all.length > 1) {
      const rc = el.getBoundingClientRect();
      const hor = /^linear-gradient\((90deg|to right)/.test(bi),
        rev = /^linear-gradient\((0deg|to top|270deg|to left)/.test(bi);
      let f = hor ? (x - rc.left) / rc.width : (y - rc.top) / rc.height;
      f = Math.min(1, Math.max(0, rev ? 1 - f : f));
      const i = f * (all.length - 1),
        i0 = Math.floor(i),
        i1 = Math.min(all.length - 1, i0 + 1),
        t = i - i0,
        p = all[i0],
        q = all[i1];
      return {
        r: p.r + (q.r - p.r) * t,
        g: p.g + (q.g - p.g) * t,
        b: p.b + (q.b - p.b) * t,
        a: 1,
      };
    }
    let r = 0,
      gg = 0,
      b = 0,
      n = 0;
    for (const c of all) {
      if (c.a < 0.25) continue;
      r += c.r;
      gg += c.g;
      b += c.b;
      n++;
    }
    return n ? { r: r / n, g: gg / n, b: b / n, a: 1 } : null;
  }
  /* walk everything under the point, topmost first (transparent overlays such as the header are skipped) */
  function colorAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el === rail || el === th) continue;
      if (el === document.body || el === R) break;
      if (el.dataset && el.dataset.gs) {
        const c = parse(el.dataset.gs);
        if (c) return c;
      }
      const t = el.tagName;
      if (t === "IMG" || t === "VIDEO") {
        const c = mediaColor(el);
        if (c) return c;
        continue;
      }
      if (t === "CANVAS" || t === "svg" || t === "path") continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || +cs.opacity < 0.3) continue;
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0.35) return bg;
      if (cs.backgroundImage && cs.backgroundImage.indexOf("gradient") > -1) {
        const g = gradColor(cs.backgroundImage, el, x, y);
        if (g) return g;
      }
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  }

  const chroma = (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / 255;
  function hsl(c) {
    const r = c.r / 255,
      g = c.g / 255,
      b = c.b / 255,
      mx = Math.max(r, g, b),
      mn = Math.min(r, g, b),
      l = (mx + mn) / 2,
      d = mx - mn;
    let h = 0,
      s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    return [h * 60, s, l];
  }
  const XS = [
    0.97, 0.9, 0.8, 0.68, 0.55, 0.42,
  ]; /* fraction of viewport width, right (nearest the bar) first */
  let last = "";
  function sample() {
    if (!rail.classList.contains("on")) return;
    const w = innerWidth,
      dark = R.dataset.theme === "dark",
      S = [];
    let cmax = 0;
    for (const fy of [0.15, 0.5, 0.85]) {
      const y = Math.min(vh - 2, Math.max(2, tY + tH * fy));
      XS.forEach((fx, i) => {
        const c = colorAt(Math.round(w * fx) - 8, y);
        if (!c) return;
        const k = chroma(c);
        c.k = k;
        c.h = hsl(c)[0];
        c.w = (1 - i * 0.11) * (0.02 + k * k * k * 8);
        S.push(c);
        if (k > cmax) cmax = k;
      });
    }
    if (!S.length) return;
    /* the strongest colour beside the bar leads; only samples of a similar hue are blended in, so red + blue never turns pink */
    const lead = S.reduce((m, c) => (c.w > m.w ? c : m), S[0]);
    let r = 0,
      g = 0,
      b = 0,
      W = 0;
    for (const c of S) {
      const dh = Math.abs(((c.h - lead.h + 540) % 360) - 180);
      if (c.k > 0.12 && dh > 40) continue;
      r += c.r * c.w;
      g += c.g * c.w;
      b += c.b * c.w;
      W += c.w;
    }
    if (!W) return;
    let [h, s, l] = hsl({ r: r / W, g: g / W, b: b / W });
    s = Math.min(1, s * 1.15);
    /* keep the glass readable on both themes: light tints at night, deeper tints by day */
    const k = Math.min(1, cmax * 3);
    s = s * k;
    l = dark ? Math.min(0.6, Math.max(0.45, l)) : Math.min(0.55, Math.max(0.36, l));
    if (k < 0.2) {
      l = dark ? 0.55 : 0.4;
    }
    if (dark) s *= 0.7;
    const v = "hsl(" + (h | 0) + " " + Math.round(s * 100) + "% " + Math.round(l * 100) + "%)";
    if (v !== last) {
      last = v;
      th.style.setProperty("--gs-c", v);
    }
  }

  /* ---------- scheduling: thumb every frame while scrolling, colour at most ~12x a second ---------- */
  let raf = 0,
    lastS = 0,
    idle = 0;
  function frame(t) {
    raf = 0;
    place();
    if (t - lastS > 80) {
      lastS = t;
      sample();
    }
    clearTimeout(idle);
    idle = setTimeout(sample, 140);
  }
  const req = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  addEventListener("scroll", req, { passive: true });
  addEventListener(
    "resize",
    () => {
      measure();
      req();
    },
    { passive: true },
  );
  /* videos and animated cards change colour without scrolling: refresh slowly while the tab is visible */
  setInterval(
    () => {
      if (!document.hidden && !drag) sample();
    },
    RM ? 2500 : 900,
  );
  new MutationObserver(() => setTimeout(sample, 60)).observe(R, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  /* ---------- drag + track click ---------- */
  let drag = false,
    off = 0;
  th.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    drag = true;
    off = e.clientY - tY;
    th.setPointerCapture(e.pointerId);
    th.classList.add("drag");
    R.classList.add("gs-drag");
  });
  th.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const y = Math.min(vh - tH, Math.max(0, e.clientY - off));
    scrollTo({ top: (y / Math.max(1, vh - tH)) * max, behavior: "instant" });
  });
  const end = () => {
    if (!drag) return;
    drag = false;
    th.classList.remove("drag");
    R.classList.remove("gs-drag");
    sample();
  };
  th.addEventListener("pointerup", end);
  th.addEventListener("pointercancel", end);
  th.addEventListener("lostpointercapture", end);
  rail.addEventListener("pointerdown", (e) => {
    if (e.target !== rail || e.button !== 0) return;
    e.preventDefault();
    scrollBy({
      top: (e.clientY < tY ? -1 : 1) * vh * 0.88,
      behavior: RM ? "instant" : "smooth",
    });
  });

  function init() {
    document.body.appendChild(rail);
    measure();
    sample();
    if ("ResizeObserver" in window)
      new ResizeObserver(() => {
        measure();
      }).observe(document.body);
    addEventListener("load", () => {
      measure();
      sample();
    });
  }
  if (document.body) init();
  else addEventListener("DOMContentLoaded", init);
})();
