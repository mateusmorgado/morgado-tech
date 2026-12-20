/*
 * Browser script for index.html: everything that runs after the page has loaded.
 * One closure, so the sections below share state (language, theme, chat). In order:
 *   preferences, theme and language, scroll restore, token meter, side stage,
 *   chat + A2UI renderer, chat launcher, live avatar, typewriter, header, reveal-on-scroll,
 *   hero memoji, nextTram card, infrastructure dialogs, hero meteors, footer links, social bar,
 *   project showcases (Kinderbuch, ChecklistPro), field photos map.
 * Each section starts with a short comment saying what it does.
 */
(function () {
  const root = document.documentElement;
  // saved preferences (localStorage can be blocked: then nothing is remembered)
  const pref = {
    get(k) {
      try {
        return localStorage.getItem("pref-" + k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("pref-" + k, v);
      } catch (e) {}
    },
  };
  // theme
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const savedTheme = pref.get("theme");
  let theme =
    savedTheme === "dark" || savedTheme === "light" ? savedTheme : mq.matches ? "dark" : "light";
  const sun =
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
  const moon = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
  const ico = document.getElementById("themeIco");
  function applyTheme() {
    root.dataset.theme = theme;
    ico.innerHTML = theme === "dark" ? sun : moon;
  }
  applyTheme();
  document.getElementById("themeBtn").addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme();
    pref.set("theme", theme);
  });
  // language
  const langBtn = document.getElementById("langBtn");
  const savedLang = pref.get("lang");
  let lang = savedLang === "en" ? "en" : "de";
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "de" || q === "en") lang = q;
  function applyLang() {
    root.dataset.lang = lang;
    root.lang = lang;
    langBtn.querySelector(".de").className = "de " + (lang === "de" ? "on" : "off");
    langBtn.querySelector(".en").className = "en " + (lang === "en" ? "on" : "off");
    document.title =
      lang === "de"
        ? "Mateus Morgado — IT · Cloud · Web · GIS"
        : "Mateus Morgado — IT · Cloud · Web · GIS";
  }
  applyLang();
  langBtn.addEventListener("click", () => {
    lang = lang === "de" ? "en" : "de";
    applyLang();
    pref.set("lang", lang);
  });

  // restore exact scroll position on page refresh (even with content-visibility: auto)
  (function () {
    const KEY = "scroll-y";
    const save = () => {
      try {
        sessionStorage.setItem(KEY, String(Math.round(window.scrollY)));
      } catch (_) {}
    };
    let t = 0,
      userMoved = false;
    addEventListener(
      "scroll",
      () => {
        if (t) return;
        t = setTimeout(() => {
          t = 0;
          save();
        }, 150);
      },
      { passive: true },
    );
    addEventListener("pagehide", save);
    addEventListener("beforeunload", save);
    const nav = (
      (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) ||
      {}
    ).type;
    if (nav === "reload" && !location.hash) {
      let y = 0;
      try {
        y = parseInt(sessionStorage.getItem(KEY) || "0", 10) || 0;
      } catch (_) {}
      if (y > 0) {
        const stopRestore = () => {
          userMoved = true;
        };
        ["wheel", "touchstart", "pointerdown", "keydown"].forEach((ev) =>
          addEventListener(ev, stopRestore, { once: true, passive: true }),
        );
        const apply = () => {
          if (!userMoved) window.scrollTo({ top: y, left: 0, behavior: "instant" });
        };
        apply();
        requestAnimationFrame(apply);
        addEventListener(
          "load",
          () => {
            apply();
            setTimeout(apply, 120);
          },
          { once: true },
        );
      }
    }
  })();

  // token meter: real Gemini usage (chat reply usage + live avatar usageMetadata), kept for this browser tab
  const tokens = (function () {
    const nEl = document.getElementById("tokN"),
      lastEl = document.getElementById("tokLast"),
      box = document.getElementById("tokMeter");
    let total = 0,
      shown = 0,
      raf = 0,
      bumpT = 0;
    try {
      total = +sessionStorage.getItem("tok-total") || 0;
    } catch (e) {}
    const nf = () => new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-US");
    function draw() {
      nEl.textContent = nf().format(Math.round(shown));
    }
    function animate() {
      const d = total - shown;
      shown = Math.abs(d) < 1 ? total : shown + d * 0.12;
      draw();
      raf = shown === total ? 0 : requestAnimationFrame(animate);
    }
    function add(n, label) {
      n = Math.round(+n || 0);
      if (n <= 0) {
        if (label) lastEl.textContent = "0 · " + label;
        return;
      }
      total += n;
      try {
        sessionStorage.setItem("tok-total", total);
      } catch (e) {}
      if (label !== undefined) lastEl.textContent = label ? "+" + nf().format(n) + " " + label : "";
      box.classList.add("bump");
      clearTimeout(bumpT);
      bumpT = setTimeout(() => box.classList.remove("bump"), 900);
      if (!raf) raf = requestAnimationFrame(animate);
    }
    shown = total;
    draw();
    langBtn.addEventListener("click", draw);
    // hidden until the visitor asks for it
    const tg = document.getElementById("tokToggle");
    tg.addEventListener("click", () => {
      const open = box.classList.toggle("open");
      tg.setAttribute("aria-expanded", open);
      tg.querySelector(".tok-show").hidden = open;
      tg.querySelector(".tok-hide").hidden = !open;
    });
    return { add };
  })();

  let renderA2UISurface = null;

  // Desktop & tablet (>=768px) side stage: glides "How my AI twin is built" down first,
  // then turns the intro area 90 degrees in 3D to reveal the A2UI card outside the chat.
  const sideStage = (function () {
    const side = document.getElementById("chatSide"),
      stage = document.getElementById("chatStage"),
      intro = document.getElementById("chatIntro"),
      cardEl = document.getElementById("chatA2ui"),
      slot = document.getElementById("chatA2uiSlot"),
      closeBtn = document.getElementById("chatA2uiClose");
    const wideMQ = window.matchMedia("(min-width: 768px)");
    const reduceMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = false,
      seq = 0,
      timers = [],
      source = "";
    function clearTimers() {
      timers.forEach(clearTimeout);
      timers = [];
    }
    function after(ms, fn) {
      const t = setTimeout(fn, ms);
      timers.push(t);
      return t;
    }
    function clearAnim() {
      [intro, cardEl].forEach((el) => {
        if (el) el.classList.remove("turn-out", "turn-in", "turn-out-rev", "turn-in-rev");
      });
    }
    function measureHidden(el) {
      const wasHidden = el.hidden;
      const prevStyle = el.getAttribute("style");
      el.style.cssText =
        "visibility:hidden;position:absolute;left:0;right:0;top:0;pointer-events:none;animation:none";
      el.hidden = false;
      const h = el.offsetHeight;
      el.hidden = wasHidden;
      if (prevStyle === null) el.removeAttribute("style");
      else el.setAttribute("style", prevStyle);
      return h;
    }
    function show(messages, opts) {
      if (
        !side ||
        !stage ||
        !intro ||
        !cardEl ||
        !slot ||
        !renderA2UISurface ||
        !Array.isArray(messages) ||
        !messages.length
      )
        return false;
      if (!wideMQ.matches) return false;
      const mySeq = ++seq;
      clearTimers();
      clearAnim();
      source = (opts && opts.source) || "chat";
      const renderOpts = {
        container: slot,
        replace: true,
        cached: !!(opts && opts.cached),
        omitChips: !!(opts && opts.omitChips),
        onFollowup: opts && opts.onFollowup,
      };

      if (reduceMQ.matches) {
        renderA2UISurface(messages, renderOpts);
        intro.hidden = true;
        cardEl.hidden = false;
        active = true;
        side.classList.remove("stage-prep");
        side.classList.add("stage-card");
        stage.style.height = "";
        return true;
      }

      if (!active) {
        // First card: (1) glide "How my AI twin is built" link down first, (2) 90° turn intro -> card
        const fromH = stage.offsetHeight;
        renderA2UISurface(messages, renderOpts);
        const toH = measureHidden(cardEl);
        stage.style.height = fromH + "px";
        void stage.offsetHeight;
        side.classList.add("stage-prep");
        stage.style.height = Math.max(fromH, toH) + "px";

        after(220, () => {
          if (mySeq !== seq) return;
          intro.classList.add("turn-out");
          after(260, () => {
            if (mySeq !== seq) return;
            intro.hidden = true;
            intro.classList.remove("turn-out");
            cardEl.hidden = false;
            cardEl.classList.add("turn-in");
            side.classList.remove("stage-prep");
            side.classList.add("stage-card");
            active = true;
            stage.style.height = toH + "px";
            after(400, () => {
              if (mySeq !== seq) return;
              cardEl.classList.remove("turn-in");
              stage.style.height = "";
            });
          });
        });
      } else {
        // Subsequent card: 90° turn old card out -> new card in
        const fromH = stage.offsetHeight;
        stage.style.height = fromH + "px";
        void stage.offsetHeight;
        cardEl.classList.add("turn-out");
        after(250, () => {
          if (mySeq !== seq) return;
          cardEl.classList.remove("turn-out");
          renderA2UISurface(messages, renderOpts);
          const toH = cardEl.offsetHeight;
          stage.style.height = toH + "px";
          void cardEl.offsetWidth;
          cardEl.classList.add("turn-in");
          after(380, () => {
            if (mySeq !== seq) return;
            cardEl.classList.remove("turn-in");
            stage.style.height = "";
          });
        });
      }
      return true;
    }
    function hide(onlySource) {
      if (!side || !stage || !intro || !cardEl || !active) return;
      if (onlySource && source !== onlySource) return;
      const mySeq = ++seq;
      clearTimers();
      clearAnim();
      if (reduceMQ.matches) {
        cardEl.hidden = true;
        intro.hidden = false;
        active = false;
        source = "";
        slot.replaceChildren();
        side.classList.remove("stage-prep", "stage-card");
        stage.style.height = "";
        return;
      }
      const fromH = stage.offsetHeight;
      const toH = measureHidden(intro);
      stage.style.height = fromH + "px";
      void stage.offsetHeight;
      cardEl.classList.add("turn-out-rev");
      after(250, () => {
        if (mySeq !== seq) return;
        cardEl.hidden = true;
        cardEl.classList.remove("turn-out-rev");
        slot.replaceChildren();
        intro.hidden = false;
        intro.classList.add("turn-in-rev");
        side.classList.remove("stage-prep", "stage-card");
        active = false;
        source = "";
        stage.style.height = toH + "px";
        after(380, () => {
          if (mySeq !== seq) return;
          intro.classList.remove("turn-in-rev");
          stage.style.height = "";
        });
      });
    }
    if (closeBtn) closeBtn.addEventListener("click", () => hide());
    return { isWide: () => wideMQ.matches, show, hide, isActive: () => active };
  })();

  // chat
  (function () {
    const log = document.getElementById("chatLog"),
      form = document.getElementById("chatForm"),
      input = document.getElementById("chatInput"),
      sendBtn = document.getElementById("chatSend"),
      chipsEl = document.getElementById("chips"),
      voiceBtn = document.getElementById("voiceBtn"),
      micBtn = document.getElementById("micBtn");
    const T = {
      de: {
        hi: "Hi! Ich bin der KI-Zwilling von Mateus. Frag mich alles zu meinem Werdegang, meinen Projekten oder meiner Arbeitsweise.",
        ph: "Nachricht an Mateus…",
        hear: "In meiner Stimme anhören",
        stop: "Stopp",
        err: "Der Chat ist gerade nicht erreichbar. Schreib mir bitte über das Kontaktformular.",
        busy: "Gerade viele Anfragen. Versuch es in einer Minute noch einmal.",
        voiceErr: "Die Sprachausgabe ist gerade nicht verfügbar. Bitte versuche es später erneut.",
        on: "Stimme an",
        off: "Stimme aus",
        chips: [
          "Welche Projekte hast du gebaut?",
          "Welche Cloud- & IT-Skills bringst du mit?",
          "Wie kann ich dich für ein Gespräch erreichen?",
          "Welche Serien schaust du gern?",
        ],
      },
      en: {
        hi: "Hi! I am the AI twin of Mateus. Ask me anything about my background, my projects or how I work.",
        ph: "Message Mateus…",
        hear: "Hear it in my voice",
        stop: "Stop",
        err: "The chat is not reachable right now. Please use the contact form instead.",
        busy: "Lots of requests right now. Please try again in a minute.",
        voiceErr: "Voice output is unavailable right now. Please try again later.",
        on: "Voice on",
        off: "Voice off",
        chips: [
          "Which projects have you built?",
          "What cloud & IT skills do you bring?",
          "How can I reach you for an interview?",
          "What series do you like?",
        ],
      },
    };
    let history = [],
      voiceOn = false,
      audio = null,
      sending = false,
      voiceRequest = 0,
      voiceController = null;
    const L = () => T[lang];
    function wrap(d) {
      if (!/^bot/.test(d.className.replace("msg ", ""))) return d;
      const r = document.createElement("div");
      r.className = "msg-row";
      r.innerHTML =
        '<span class="mini" aria-hidden="true"><img src="assets/memoji-poster.webp" alt="" width="56" height="56"></span>';
      r.appendChild(d);
      return r;
    }
    function add(cls, text) {
      const d = document.createElement("div");
      d.className = "msg " + cls;
      d.textContent = text;
      log.appendChild(wrap(d));
      log.scrollTop = log.scrollHeight;
      return d;
    }
    const PLAY =
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>';
    function hearLbl(b) {
      b.innerHTML =
        PLAY + "<span>" + (b.classList.contains("playing") ? L().stop : L().hear) + "</span>";
    }
    function addReply(text) {
      const d = add("bot", text);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hear";
      hearLbl(b);
      b.onclick = () => {
        if (b.classList.contains("playing")) stopVoice();
        else speak(text, b);
      };
      d.appendChild(b);
      log.scrollTop = log.scrollHeight;
      return d;
    }

    // Google A2UI v1.0 Vanilla JS renderer (createSurface / updateDataModel / updateComponents / deleteSurface)
    const A2UI = (function () {
      const DOCS = {
        comptia_verify: "https://certification.platform.comptia.org/verifycert/6-2C6-29654R",
        az900: "https://learn.microsoft.com/en-us/users/mateusmorgado/credentials/D47CEE3D778634BD",
      };
      const EXTERNALS = {
        nexttram_promo: "https://nexttram.morgado.tech/",
        nexttram_app: "https://app.nexttram.morgado.tech/",
        nexttram_code: "https://github.com/mateusmorgado/next-tram",
        checklist_promo: "https://checklist.morgado.tech/",
        checklist_app: "https://app.checklist.morgado.tech/",
        checklist_code: "https://github.com/mateusmorgado/checklist-app",
        kinderbuch_app: "https://kinderbuch.morgado.tech/",
        kinderbuch_code: "https://github.com/mateusmorgado/Kinderbuch-KI",
        feldfotos_code: "https://github.com/mateusmorgado/geo-photo-map",
      };
      const SECTIONS = new Set([
        "projekte",
        "nexttram",
        "checklistpro",
        "kinderbuch",
        "feldfotos",
        "geo",
        "werdegang",
        "skills",
        "sprachen",
        "cloud",
        "leistungen",
        "kontakt",
        "publikationen",
      ]);
      const INFRA = new Set(["ai", "kb", "cl", "nt", "geo"]);
      const ICONS = {
        arrow:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
        external:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>',
        play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
        diagram:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7.4v9.2M17 9c0 2.6-7.6 1.6-7.6 3"/><circle cx="17" cy="5" r="2.4" fill="currentColor"/><circle cx="17" cy="19" r="2.4" fill="currentColor"/><circle cx="7" cy="12" r="2.4" fill="currentColor"/></svg>',
        doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
        verified:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6"/><path d="m9.5 9 1.8 1.8L14.8 7.3"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/></svg>',
        mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
        avatar:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
        map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
        books:
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18"/><rect x="4" y="15.5" width="14" height="4.5" rx="1"/><rect x="6" y="11" width="13" height="4.5" rx="1" transform="rotate(-4 12.5 13.25)"/><path d="M8 11V4.5h3V11M13.5 10.5l1.6-6.3 2.9.7-1.5 6"/></svg>',
      };
      const surfaces = new Map();

      function ptrParts(p) {
        return String(p || "")
          .replace(/^\//, "")
          .split("/")
          .filter(Boolean)
          .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
      }
      function getPtr(dm, p) {
        if (!p || p === "/") return dm;
        let cur = dm;
        for (const k of ptrParts(p)) {
          if (cur == null || typeof cur !== "object") return undefined;
          cur = cur[k];
        }
        return cur;
      }
      function setPtr(dm, p, val) {
        if (!p || p === "/") return val && typeof val === "object" ? val : {};
        const parts = ptrParts(p);
        let cur = dm;
        for (let i = 0; i < parts.length - 1; i++) {
          const k = parts[i];
          if (!cur[k] || typeof cur[k] !== "object") cur[k] = {};
          cur = cur[k];
        }
        const last = parts[parts.length - 1];
        if (val === null) delete cur[last];
        else cur[last] = val;
        return dm;
      }
      function resolve(v, dm) {
        return v && typeof v === "object" && typeof v["@path"] === "string"
          ? getPtr(dm, v["@path"])
          : v;
      }
      function resolveCtx(ctx, dm) {
        if (!ctx || typeof ctx !== "object") return {};
        const out = {};
        for (const [k, v] of Object.entries(ctx)) out[k] = resolve(v, dm);
        return out;
      }

      async function dispatch(action, dm, triggerEl, onFollowup) {
        if (!action || typeof action["@call"] !== "string") return;
        const name = action["@call"],
          ctx = resolveCtx(action.context, dm);
        if (name === "scroll_to_section" && SECTIONS.has(ctx.section)) {
          const el = document.getElementById(ctx.section);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else if (name === "open_infra" && INFRA.has(ctx.key)) {
          document.dispatchEvent(
            new CustomEvent("infra:open", {
              detail: {
                key: ctx.key,
                view: ctx.view === "video" ? "video" : "diagram",
              },
            }),
          );
        } else if (name === "open_gis_map") {
          document.dispatchEvent(new Event("gis:open"));
        } else if (name === "open_maps" && Number.isFinite(+ctx.lat) && Number.isFinite(+ctx.lng)) {
          const lat = +ctx.lat,
            lng = +ctx.lng;
          if (Math.abs(lat) <= 85 && Math.abs(lng) <= 180) {
            window.open(
              "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(lat + "," + lng),
              "_blank",
              "noopener,noreferrer",
            );
          }
        } else if (name === "open_document" && DOCS[ctx.id]) {
          window.open(DOCS[ctx.id], "_blank", "noopener,noreferrer");
        } else if (name === "open_external" && EXTERNALS[ctx.id]) {
          window.open(EXTERNALS[ctx.id], "_blank", "noopener,noreferrer");
        } else if (name === "open_mailto") {
          const sub = ctx.subject
            ? "?subject=" + encodeURIComponent(String(ctx.subject).slice(0, 120))
            : "";
          window.location.href = "mailto:mateus@morgado.tech" + sub;
        } else if (name === "submit_contact") {
          const cardEl = triggerEl && triggerEl.closest(".a2ui-card");
          if (!cardEl || triggerEl.disabled) return;
          const nm = String(ctx.name || "").trim(),
            em = String(ctx.email || "").trim(),
            sub = String(ctx.subject || "").trim(),
            msg = String(ctx.message || "").trim();
          const flds = {
            name: nm.length > 0,
            email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em),
            message: msg.length > 0,
          };
          let ok = true;
          Object.entries(flds).forEach(([k, good]) => {
            const w = cardEl.querySelector('[data-field="' + k + '"]');
            if (w) w.classList.toggle("err", !good);
            if (!good) ok = false;
          });
          let st = cardEl.querySelector(".a2ui-fstatus");
          if (!st) {
            st = document.createElement("div");
            st.className = "a2ui-fstatus";
            st.setAttribute("role", "status");
            st.setAttribute("aria-live", "polite");
            cardEl.appendChild(st);
          }
          if (!ok) {
            st.className = "a2ui-fstatus bad";
            st.textContent =
              lang === "de"
                ? "Bitte fülle Name, gültige E-Mail und Nachricht aus."
                : "Please fill in your name, a valid email and your message.";
            return;
          }
          triggerEl.disabled = true;
          st.className = "a2ui-fstatus";
          st.textContent = lang === "de" ? "Wird gesendet…" : "Sending…";
          try {
            const r = await fetch("https://formsubmit.co/ajax/mateus@morgado.tech", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
              },
              body: JSON.stringify({
                name: nm,
                email: em,
                betreff: sub,
                message: msg,
                _subject: "Portfolio (Chat): " + (sub || "Nachricht von " + nm),
                _template: "table",
                _captcha: "false",
                _honey: "",
              }),
            });
            if (!r.ok) throw new Error("send");
            st.className = "a2ui-fstatus ok";
            st.textContent =
              lang === "de"
                ? "Danke! Deine Nachricht ist angekommen – Mateus meldet sich bald."
                : "Thanks! Your message has arrived – Mateus will get back to you soon.";
            cardEl.querySelectorAll("input,textarea").forEach((el) => {
              el.disabled = true;
            });
          } catch (_) {
            triggerEl.disabled = false;
            st.className = "a2ui-fstatus bad";
            st.textContent =
              lang === "de"
                ? "Senden fehlgeschlagen. Schreib gern direkt an mateus@morgado.tech."
                : "Could not send right now. Please email mateus@morgado.tech directly.";
          }
        } else if (name === "prefill_contact") {
          const cf = document.getElementById("cform"),
            sec = document.getElementById("kontakt");
          if (cf) {
            const sub = cf.querySelector('input[name="betreff"]'),
              msg = cf.querySelector('textarea[name="message"]'),
              nm = cf.querySelector('input[name="name"]');
            if (sub && ctx.subject) sub.value = String(ctx.subject).slice(0, 160);
            if (msg && ctx.message) msg.value = String(ctx.message).slice(0, 2000);
            cf.classList.remove("a2ui-flash");
            void cf.offsetWidth;
            cf.classList.add("a2ui-flash");
            if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
            if (nm) setTimeout(() => nm.focus({ preventScroll: true }), 600);
          }
        } else if (name === "start_avatar") {
          const card = document.getElementById("chatCard"),
            avBtn = document.getElementById("avBtn");
          if (card && avBtn && !avBtn.hidden && card.dataset.mode !== "avatar") avBtn.click();
        } else if (name === "open_bookshelf") {
          const el = document.getElementById("skills");
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          setTimeout(() => document.dispatchEvent(new Event("bookshelf:open")), 380);
        } else if (name === "open_lightbox" && Array.isArray(ctx.items)) {
          const safe = ctx.items
            .filter(
              (it) =>
                it &&
                typeof it.src === "string" &&
                /^assets\/[a-zA-Z0-9._\/-]+\.(webp|png|jpe?g|svg)$/.test(it.src) &&
                !it.src.includes(".."),
            )
            .map((it) => ({
              src: it.src,
              caption: [it.title, it.caption].filter(Boolean).join(" — "),
            }));
          if (safe.length)
            document.dispatchEvent(
              new CustomEvent("lightbox:open", {
                detail: { items: safe, index: ctx.index | 0, wide: !!ctx.wide },
              }),
            );
        } else if (name === "ask_followup" && ctx.prompt) {
          (onFollowup || ask)(String(ctx.prompt));
        }
      }

      function renderNode(id, surf, depth = 0) {
        if (depth > 14) return null;
        const def = surf.components.get(id);
        if (!def) return null;
        const dm = surf.dataModel,
          type = def.component;
        const childIds = Array.isArray(def.children?.items)
          ? def.children.items
          : def.child
            ? [def.child]
            : [];

        if (type === "Column") {
          const el = document.createElement("div");
          el.className = "a2ui-col" + (def.gap === "sm" ? " gap-sm" : "");
          childIds.forEach((cid) => {
            const c = renderNode(cid, surf, depth + 1);
            if (c) el.appendChild(c);
          });
          return el;
        }
        if (type === "Row") {
          const el = document.createElement("div");
          el.className = "a2ui-row" + (def.grid === 2 ? " grid2" : def.wrap ? " wrap" : "");
          childIds.forEach((cid) => {
            const c = renderNode(cid, surf, depth + 1);
            if (c) el.appendChild(c);
          });
          return el;
        }
        if (type === "TextField") {
          const wrap = document.createElement("label");
          wrap.className = "a2ui-fld";
          if (def.field) wrap.dataset.field = String(def.field);
          if (def.label) {
            const sp = document.createElement("span");
            sp.textContent = String(resolve(def.label, dm));
            wrap.appendChild(sp);
          }
          const inp = document.createElement(def.multiline ? "textarea" : "input");
          if (def.multiline) {
            inp.rows = def.rows || 3;
          } else {
            inp.type = ["email", "text", "tel"].includes(def.inputType) ? def.inputType : "text";
          }
          if (def.required) inp.required = true;
          if (def.maxLength) inp.maxLength = def.maxLength;
          const initVal = resolve(def.value, dm);
          if (initVal != null) inp.value = String(initVal);
          const bindPath =
            def.value && typeof def.value === "object" && typeof def.value["@path"] === "string"
              ? def.value["@path"]
              : null;
          inp.addEventListener("input", () => {
            wrap.classList.remove("err");
            if (bindPath) setPtr(dm, bindPath, inp.value);
          });
          wrap.appendChild(inp);
          return wrap;
        }
        if (type === "Card") {
          const el = document.createElement("div");
          const v =
            def.variant === "project"
              ? " is-project"
              : def.variant === "highlight"
                ? " is-highlight"
                : def.variant === "cinema"
                  ? " is-cinema"
                  : "";
          el.className = "a2ui-card" + v;
          if (def.variant === "project") {
            const body = document.createElement("div");
            body.className = "a2ui-card-body";
            childIds.forEach((cid) => {
              const cdef = surf.components.get(cid),
                c = renderNode(cid, surf, depth + 1);
              if (!c) return;
              if (cdef && cdef.component === "Image" && !el.firstChild) el.appendChild(c);
              else body.appendChild(c);
            });
            el.appendChild(body);
          } else {
            childIds.forEach((cid) => {
              const c = renderNode(cid, surf, depth + 1);
              if (c) el.appendChild(c);
            });
          }
          return el;
        }
        if (type === "Carousel") {
          const slides = childIds.map((cid) => renderNode(cid, surf, depth + 1)).filter(Boolean);
          if (!slides.length) return null;
          if (slides.length === 1) return slides[0];
          const car = document.createElement("div");
          car.className = "a2ui-car";
          car.setAttribute("role", "region");
          car.setAttribute("aria-roledescription", "carousel");
          const lblTxt = String(resolve(def.label, dm) || "");
          if (lblTxt) car.setAttribute("aria-label", lblTxt);

          const stage = document.createElement("div");
          stage.className = "a2ui-car-stage";
          const prev = document.createElement("button");
          prev.type = "button";
          prev.className = "a2ui-car-btn prev";
          prev.setAttribute("aria-label", lang === "de" ? "Vorherige Karte" : "Previous card");
          prev.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
          const track = document.createElement("div");
          track.className = "a2ui-car-track";
          track.tabIndex = 0;
          const next = document.createElement("button");
          next.type = "button";
          next.className = "a2ui-car-btn next";
          next.setAttribute("aria-label", lang === "de" ? "Nächste Karte" : "Next card");
          next.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
          stage.append(prev, track, next);

          const foot = document.createElement("div");
          foot.className = "a2ui-car-foot";
          const dots = document.createElement("div");
          dots.className = "a2ui-car-dots";
          dots.setAttribute("role", "tablist");
          const cnt = document.createElement("span");
          cnt.className = "a2ui-car-cnt";
          cnt.setAttribute("aria-live", "polite");
          foot.append(dots, cnt);

          let idx = 0;
          const dotBtns = [];
          slides.forEach((s, i) => {
            const sl = document.createElement("div");
            sl.className = "a2ui-car-slide";
            sl.appendChild(s);
            track.appendChild(sl);
            const d = document.createElement("button");
            d.type = "button";
            d.className = "a2ui-car-dot";
            d.setAttribute("role", "tab");
            d.setAttribute("aria-label", i + 1 + " / " + slides.length);
            d.addEventListener("click", () => go(i));
            dots.appendChild(d);
            dotBtns.push(d);
          });
          function sync(i) {
            idx = Math.max(0, Math.min(slides.length - 1, i));
            cnt.textContent = idx + 1 + " / " + slides.length;
            prev.disabled = idx === 0;
            next.disabled = idx === slides.length - 1;
            dotBtns.forEach((d, k) => d.setAttribute("aria-selected", String(k === idx)));
          }
          function go(i) {
            const t = Math.max(0, Math.min(slides.length - 1, i));
            sync(t);
            const w = track.clientWidth || 1;
            track.scrollTo({ left: t * w, behavior: "smooth" });
          }
          prev.addEventListener("click", () => go(idx - 1));
          next.addEventListener("click", () => go(idx + 1));
          let scT = 0;
          track.addEventListener(
            "scroll",
            () => {
              clearTimeout(scT);
              scT = setTimeout(() => {
                const w = track.clientWidth;
                if (w > 0) sync(Math.round(track.scrollLeft / w));
              }, 60);
            },
            { passive: true },
          );
          track.addEventListener("keydown", (e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              go(idx - 1);
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              go(idx + 1);
            }
          });
          sync(0);
          car.append(stage, foot);
          return car;
        }
        if (type === "MediaCard") {
          const src = String(resolve(def.src, dm) || "");
          if (!/^assets\/[a-zA-Z0-9._\/-]+\.(webp|png|jpe?g|svg)$/.test(src) || src.includes(".."))
            return null;
          const title = String(resolve(def.title, dm) || ""),
            cap = String(resolve(def.caption, dm) || ""),
            fit = String(resolve(def.fit, dm) || "cover");
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "a2ui-media";
          btn.title = String(resolve(def.zoomHint, dm) || title);
          const stage = document.createElement("div");
          stage.className = "a2ui-media-stage" + (fit === "contain" ? " contain" : "");
          const img = document.createElement("img");
          img.src = src;
          img.alt = title;
          img.loading = "lazy";
          img.decoding = "async";
          const zoom = document.createElement("span");
          zoom.className = "a2ui-media-zoom";
          zoom.setAttribute("aria-hidden", "true");
          zoom.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
          stage.append(img, zoom);
          const capEl = document.createElement("div");
          capEl.className = "a2ui-media-cap";
          if (title) {
            const b = document.createElement("b");
            b.textContent = title;
            capEl.appendChild(b);
          }
          if (cap) {
            const sp = document.createElement("span");
            sp.textContent = cap;
            capEl.appendChild(sp);
          }
          btn.append(stage, capEl);
          btn.addEventListener("click", () => dispatch(def.action, dm, btn, surf.onFollowup));
          return btn;
        }
        if (type === "ShowcaseDeck") {
          const raw = resolve(def.items, dm);
          if (!Array.isArray(raw) || !raw.length) return null;
          const items = raw.filter(
            (it) =>
              it &&
              typeof it.src === "string" &&
              /^assets\/[a-zA-Z0-9._\/-]+\.(webp|png|jpe?g|svg)$/.test(it.src) &&
              !it.src.includes(".."),
          );
          if (!items.length) return null;
          const theme = String(resolve(def.theme, dm) || "book") === "cinema" ? "cinema" : "book";
          const hint = String(resolve(def.hint, dm) || "");
          const zoomHint = String(resolve(def.zoomHint, dm) || "");
          const deck = document.createElement("div");
          deck.className = "a2ui-deck is-" + theme;
          const fan = document.createElement("div");
          fan.className = "a2ui-deck-fan";
          fan.setAttribute("role", "listbox");
          fan.style.setProperty("--n", String(items.length));
          const info = document.createElement("div");
          info.className = "a2ui-deck-info";
          const meta = document.createElement("div");
          meta.className = "a2ui-deck-meta";
          const titleEl = document.createElement("b");
          const subRow = document.createElement("div");
          subRow.className = "a2ui-deck-sub";
          const capEl = document.createElement("span");
          const tagEl = document.createElement("em");
          tagEl.className = "a2ui-deck-tag";
          subRow.append(capEl, tagEl);
          meta.append(titleEl, subRow);
          const zoomBtn = document.createElement("button");
          zoomBtn.type = "button";
          zoomBtn.className = "a2ui-deck-zoom";
          zoomBtn.title = zoomHint || "Zoom";
          zoomBtn.setAttribute("aria-label", zoomHint || "Zoom");
          zoomBtn.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
          info.append(meta, zoomBtn);

          let active = 0;
          const btns = [];
          const openAt = (i) => {
            if (!def.action) return;
            const act = {
              ...def.action,
              context: { ...(def.action.context || {}), index: i },
            };
            dispatch(act, dm, btns[i], surf.onFollowup);
          };
          const select = (i) => {
            active = ((i % items.length) + items.length) % items.length;
            btns.forEach((b, k) => {
              const on = k === active;
              b.classList.toggle("is-active", on);
              b.setAttribute("aria-selected", String(on));
              b.style.zIndex = String(on ? items.length + 4 : items.length - Math.abs(k - active));
            });
            const it = items[active];
            titleEl.textContent = String(it.title || "");
            capEl.textContent = String(it.caption || "");
            tagEl.textContent = String(it.tag || "");
            tagEl.hidden = !it.tag;
          };

          const mid = (items.length - 1) / 2;
          items.forEach((it, i) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "a2ui-deck-item";
            b.setAttribute("role", "option");
            b.setAttribute(
              "aria-label",
              String(it.title || "") + (it.caption ? " — " + it.caption : ""),
            );
            const rel = mid ? (i - mid) / mid : 0;
            const deg = (rel * 10).toFixed(1);
            const drop = (Math.abs(rel) * 7).toFixed(1);
            b.style.setProperty("--i", String(i));
            b.style.setProperty("--deg", deg + "deg");
            b.style.setProperty("--drop", drop + "px");
            const img = document.createElement("img");
            img.src = it.src;
            img.alt = String(it.title || "");
            img.loading = "lazy";
            img.decoding = "async";
            b.appendChild(img);
            b.addEventListener("pointerenter", (e) => {
              if (e.pointerType === "mouse") select(i);
            });
            b.addEventListener("focus", () => select(i));
            b.addEventListener("click", () => {
              if (active === i) openAt(i);
              else select(i);
            });
            fan.appendChild(b);
            btns.push(b);
          });
          zoomBtn.addEventListener("click", () => openAt(active));
          fan.addEventListener("keydown", (e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              select(active + 1);
              btns[active].focus();
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              select(active - 1);
              btns[active].focus();
            }
          });
          select(0);
          deck.append(fan, info);
          if (hint) {
            const h = document.createElement("div");
            h.className = "a2ui-deck-hint";
            h.textContent = hint;
            deck.appendChild(h);
          }
          return deck;
        }
        if (type === "MapCard") {
          const raw = resolve(def.items, dm);
          if (!Array.isArray(raw) || !raw.length) return null;
          const items = raw.filter(
            (p) =>
              p &&
              typeof p.name === "string" &&
              Number.isFinite(+p.lat) &&
              Number.isFinite(+p.lng) &&
              Math.abs(+p.lat) <= 85 &&
              Math.abs(+p.lng) <= 180,
          );
          if (!items.length) return null;
          const eyebrow = String(resolve(def.eyebrow, dm) || "");
          const openLbl = String(
            resolve(def.openMapsLabel, dm) || (lang === "de" ? "In Maps öffnen" : "Open in Maps"),
          );

          const card = document.createElement("div");
          card.className = "a2ui-card is-highlight a2ui-map-card";
          const stage = document.createElement("div");
          stage.className = "a2ui-map-stage";
          const tilesEl = document.createElement("div");
          tilesEl.className = "a2ui-map-tiles";
          const pulse = document.createElement("span");
          pulse.className = "a2ui-map-pulse";
          pulse.setAttribute("aria-hidden", "true");
          const pin = document.createElement("span");
          pin.className = "a2ui-map-pin";
          pin.setAttribute("aria-hidden", "true");
          pin.innerHTML =
            '<svg viewBox="0 0 30 36" fill="none"><path d="M15 1.5C7.82 1.5 2 7.32 2 14.5c0 9.2 11.4 18.9 12.2 19.55a1.25 1.25 0 0 0 1.6 0C16.6 33.4 28 23.7 28 14.5 28 7.32 22.18 1.5 15 1.5Z" fill="#F2B48A" stroke="#14151A" stroke-width="2"/><circle cx="15" cy="14" r="4.5" fill="#14151A"/></svg>';
          const coordsEl = document.createElement("span");
          coordsEl.className = "a2ui-map-coords";
          const zBox = document.createElement("div");
          zBox.className = "a2ui-map-zoom";
          const zIn = document.createElement("button");
          zIn.type = "button";
          zIn.textContent = "+";
          zIn.setAttribute("aria-label", lang === "de" ? "Hineinzoomen" : "Zoom in");
          const zOut = document.createElement("button");
          zOut.type = "button";
          zOut.textContent = "−";
          zOut.setAttribute("aria-label", lang === "de" ? "Herauszoomen" : "Zoom out");
          zBox.append(zIn, zOut);
          const attr = document.createElement("span");
          attr.className = "a2ui-map-attr";
          attr.textContent = "© Esri · OSM";
          stage.append(tilesEl, pulse, pin, coordsEl, zBox, attr);

          const body = document.createElement("div");
          body.className = "a2ui-map-body";
          const topRow = document.createElement("div");
          topRow.className = "a2ui-map-top";
          const eyEl = document.createElement("div");
          eyEl.className = "a2ui-t-eyebrow";
          eyEl.textContent = eyebrow;
          const tagEl = document.createElement("span");
          tagEl.className = "a2ui-map-tag";
          topRow.append(eyEl, tagEl);

          const headEl = document.createElement("div");
          headEl.className = "a2ui-map-head";
          const nameEl = document.createElement("b");
          const regEl = document.createElement("span");
          headEl.append(nameEl, regEl);

          const noteEl = document.createElement("div");
          noteEl.className = "a2ui-map-note";
          const actsEl = document.createElement("div");
          actsEl.className = "a2ui-map-acts";
          const openBtn = document.createElement("button");
          openBtn.type = "button";
          openBtn.className = "a2ui-btn secondary";
          openBtn.innerHTML = ICONS.external + "<span></span>";
          openBtn.querySelector("span").textContent = openLbl;
          actsEl.appendChild(openBtn);

          let active = 0,
            curZoom = items[0].zoom || 12;
          const tabBtns = [];
          let tabsEl = null;
          if (items.length > 1) {
            tabsEl = document.createElement("div");
            tabsEl.className = "a2ui-map-tabs";
            tabsEl.setAttribute("role", "tablist");
            items.forEach((p, i) => {
              const tb = document.createElement("button");
              tb.type = "button";
              tb.className = "a2ui-map-tab";
              tb.setAttribute("role", "tab");
              tb.textContent = p.name;
              tb.addEventListener("click", () => select(i));
              tabsEl.appendChild(tb);
              tabBtns.push(tb);
            });
            body.appendChild(tabsEl);
          }
          body.append(topRow, headEl, noteEl, actsEl);
          card.append(stage, body);

          function fmtCoord(v, pos, neg) {
            return Math.abs(v).toFixed(2) + "° " + (v >= 0 ? pos : neg);
          }
          function drawTiles(lat, lng, z) {
            const n = Math.pow(2, z);
            const fx = ((lng + 180) / 360) * n;
            const rad = (lat * Math.PI) / 180;
            const fy = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
            const tx = Math.floor(fx),
              ty = Math.floor(fy);
            const ox = (fx - tx) * 256,
              oy = (fy - ty) * 256;
            const frag = document.createDocumentFragment();
            for (let dy = -1; dy <= 1; dy++) {
              const y = ty + dy;
              if (y < 0 || y >= n) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const x = (((tx + dx) % n) + n) % n;
                const img = document.createElement("img");
                img.src =
                  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/" +
                  z +
                  "/" +
                  y +
                  "/" +
                  x;
                img.onerror = () => {
                  if (!img.dataset.fb) {
                    img.dataset.fb = "1";
                    img.src = "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png";
                  }
                };
                img.alt = "";
                img.decoding = "async";
                img.referrerPolicy = "no-referrer";
                img.style.left = "calc(50% + " + Math.round(dx * 256 - ox) + "px)";
                img.style.top = "calc(50% + " + Math.round(dy * 256 - oy) + "px)";
                frag.appendChild(img);
              }
            }
            tilesEl.replaceChildren(frag);
            zIn.disabled = z >= 17;
            zOut.disabled = z <= 4;
          }
          function select(i, keepZoom) {
            active = ((i % items.length) + items.length) % items.length;
            const p = items[active];
            curZoom = keepZoom ? curZoom : Math.max(4, Math.min(17, Math.round(+p.zoom || 12)));
            tabBtns.forEach((tb, k) => {
              const on = k === active;
              tb.classList.toggle("is-active", on);
              tb.setAttribute("aria-selected", String(on));
            });
            nameEl.textContent = p.name;
            regEl.textContent = p.region || "";
            regEl.hidden = !p.region;
            noteEl.textContent = p.note || "";
            noteEl.hidden = !p.note;
            tagEl.textContent = p.tag || "";
            tagEl.hidden = !p.tag;
            coordsEl.textContent = fmtCoord(+p.lat, "N", "S") + " · " + fmtCoord(+p.lng, "E", "W");
            pin.classList.remove("drop");
            void pin.offsetWidth;
            pin.classList.add("drop");
            drawTiles(+p.lat, +p.lng, curZoom);
          }
          zIn.addEventListener("click", () => {
            if (curZoom < 17) {
              curZoom++;
              select(active, true);
            }
          });
          zOut.addEventListener("click", () => {
            if (curZoom > 4) {
              curZoom--;
              select(active, true);
            }
          });
          openBtn.addEventListener("click", () => {
            const p = items[active];
            dispatch(
              {
                "@call": "open_maps",
                context: { lat: p.lat, lng: p.lng, label: p.name },
              },
              dm,
              openBtn,
              surf.onFollowup,
            );
          });
          select(0);
          return card;
        }
        if (type === "Text") {
          const txt = resolve(def.text, dm);
          if (txt == null || txt === "") return null;
          const el = document.createElement("div");
          const v = ["eyebrow", "title", "subtitle", "body", "mono", "caption"].includes(
            def.variant,
          )
            ? def.variant
            : "body";
          el.className = "a2ui-t-" + v;
          el.textContent = String(txt);
          return el;
        }
        if (type === "Image") {
          const src = String(resolve(def.src, dm) || "");
          if (!/^assets\/[a-zA-Z0-9._\/-]+\.(webp|png|jpe?g|svg)$/.test(src) || src.includes(".."))
            return null;
          const img = document.createElement("img");
          img.className = "a2ui-img";
          img.src = src;
          img.loading = "lazy";
          img.decoding = "async";
          img.alt = String(resolve(def.alt, dm) || "");
          return img;
        }
        if (type === "BadgeList") {
          const arr = resolve(def.items, dm);
          if (!Array.isArray(arr) || !arr.length) return null;
          const wrap = document.createElement("div");
          wrap.className = "a2ui-badges";
          arr.forEach((it) => {
            const label = typeof it === "string" ? it : it && it.label;
            if (!label) return;
            const tone =
              it && ["strong", "working", "related"].includes(it.tone) ? it.tone : "neutral";
            const sp = document.createElement("span");
            sp.className = "a2ui-badge " + tone;
            sp.textContent = String(label);
            wrap.appendChild(sp);
          });
          return wrap;
        }
        if (type === "Timeline") {
          const arr = resolve(def.items, dm);
          if (!Array.isArray(arr) || !arr.length) return null;
          const ol = document.createElement("ol");
          ol.className = "a2ui-tl";
          arr.forEach((st) => {
            if (!st || !st.title) return;
            const li = document.createElement("li");
            if (st.when) {
              const w = document.createElement("span");
              w.className = "tl-when";
              w.textContent = String(st.when);
              li.appendChild(w);
            }
            const t = document.createElement("b");
            t.className = "tl-ttl";
            t.textContent = String(st.title);
            li.appendChild(t);
            if (st.detail) {
              const d = document.createElement("span");
              d.className = "tl-det";
              d.textContent = String(st.detail);
              li.appendChild(d);
            }
            ol.appendChild(li);
          });
          return ol;
        }
        if (type === "DocumentItem") {
          const title = resolve(def.title, dm);
          if (!title) return null;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "a2ui-doc";
          const ic = document.createElement("span");
          ic.className = "a2ui-doc-ic";
          ic.innerHTML = ICONS[def.icon] || ICONS.doc;
          const tx = document.createElement("span");
          tx.className = "a2ui-doc-tx";
          const b = document.createElement("b");
          b.textContent = String(title);
          tx.appendChild(b);
          const sub = resolve(def.subtitle, dm);
          if (sub) {
            const sm = document.createElement("small");
            sm.textContent = String(sub);
            tx.appendChild(sm);
          }
          btn.append(ic, tx);
          if (def.badge) {
            const tg = document.createElement("span");
            tg.className = "a2ui-doc-tag";
            tg.textContent = String(def.badge);
            btn.appendChild(tg);
          }
          btn.addEventListener("click", () => dispatch(def.action, dm, btn, surf.onFollowup));
          return btn;
        }
        if (type === "Button") {
          const btn = document.createElement("button");
          btn.type = "button";
          const v = ["primary", "secondary", "ghost"].includes(def.variant)
            ? def.variant
            : "secondary";
          btn.className = "a2ui-btn " + v;
          if (def.icon && ICONS[def.icon]) {
            const sp = document.createElement("span");
            sp.innerHTML = ICONS[def.icon];
            btn.appendChild(sp.firstChild);
          }
          const lbl = def.child ? renderNode(def.child, surf, depth + 1) : null;
          if (lbl) btn.appendChild(lbl);
          else {
            const sp = document.createElement("span");
            sp.textContent = String(resolve(def.label, dm) || "");
            btn.appendChild(sp);
          }
          btn.addEventListener("click", () => dispatch(def.action, dm, btn, surf.onFollowup));
          return btn;
        }
        if (type === "ChipList") {
          if (surf.omitChips) return null;
          const arr = resolve(def.items, dm);
          if (!Array.isArray(arr) || !arr.length) return null;
          const box = document.createElement("div");
          box.className = "a2ui-chips-box";
          if (def.label) {
            const lb = document.createElement("div");
            lb.className = "a2ui-t-caption";
            lb.textContent = String(resolve(def.label, dm));
            box.appendChild(lb);
          }
          const row = document.createElement("div");
          row.className = "a2ui-chips";
          arr.forEach((c) => {
            if (!c || !c.label) return;
            const b = document.createElement("button");
            b.type = "button";
            b.className = "a2ui-chip";
            b.textContent = String(c.label);
            b.addEventListener("click", () =>
              dispatch(
                {
                  "@call": "ask_followup",
                  context: { prompt: c.prompt || c.label },
                },
                dm,
                b,
                surf.onFollowup,
              ),
            );
            row.appendChild(b);
          });
          box.appendChild(row);
          return box;
        }
        if (type === "Divider") {
          const d = document.createElement("div");
          d.className = "a2ui-div";
          return d;
        }
        return null;
      }

      function hasVisual(messages) {
        if (!Array.isArray(messages)) return false;
        return messages.some(
          (m) =>
            m &&
            m.updateComponents &&
            Array.isArray(m.updateComponents.components) &&
            m.updateComponents.components.some(
              (c) => c && c.component && c.component !== "Column" && c.component !== "ChipList",
            ),
        );
      }
      function hasChips(messages) {
        if (!Array.isArray(messages)) return false;
        return messages.some(
          (m) =>
            m &&
            m.updateComponents &&
            Array.isArray(m.updateComponents.components) &&
            m.updateComponents.components.some((c) => c && c.component === "ChipList"),
        );
      }

      function renderMessages(messages, opts) {
        if (!Array.isArray(messages) || !messages.length) return;
        const container = (opts && (opts.container || opts.target)) || log;
        const isChatLog = container === log;
        const onFollowup = (opts && opts.onFollowup) || ask;
        const onlyChips = !!(opts && opts.onlyChips);
        const omitChips = !!(opts && opts.omitChips);
        const touched = new Set();
        messages.forEach((m) => {
          if (!m || typeof m !== "object") return;
          if (m.createSurface && m.createSurface.surfaceId) {
            const sid = m.createSurface.surfaceId;
            if (!onlyChips || !surfaces.has(sid)) {
              surfaces.set(sid, {
                id: sid,
                catalogId: m.createSurface.catalogId || "",
                dataModel: {},
                components: new Map(),
                el: null,
                onFollowup,
              });
            }
            touched.add(sid);
          }
          if (m.updateDataModel && m.updateDataModel.surfaceId) {
            const s = surfaces.get(m.updateDataModel.surfaceId);
            if (s) {
              s.dataModel = setPtr(s.dataModel, m.updateDataModel.path, m.updateDataModel.value);
              touched.add(s.id);
            }
          }
          if (
            m.updateComponents &&
            m.updateComponents.surfaceId &&
            Array.isArray(m.updateComponents.components)
          ) {
            const s = surfaces.get(m.updateComponents.surfaceId);
            if (s) {
              m.updateComponents.components.forEach((c) => {
                if (c && c.id) s.components.set(c.id, c);
              });
              touched.add(s.id);
            }
          }
          if (m.deleteSurface && m.deleteSurface.surfaceId) {
            const s = surfaces.get(m.deleteSurface.surfaceId);
            if (s && s.el) s.el.remove();
            surfaces.delete(m.deleteSurface.surfaceId);
          }
        });

        touched.forEach((sid) => {
          const surf = surfaces.get(sid);
          if (!surf || !surf.components.has("root")) return;
          surf.onFollowup = onFollowup;
          if (onlyChips) {
            surf.omitChips = false;
            const chipWrap = document.createElement("div");
            chipWrap.className = "a2ui-wrap";
            chipWrap.dataset.surface = sid + "-chips";
            let added = 0;
            surf.components.forEach((def, cid) => {
              if (def && def.component === "ChipList") {
                const el = renderNode(cid, surf, 0);
                if (el) {
                  chipWrap.appendChild(el);
                  added++;
                }
              }
            });
            if (!added) return;
            container.appendChild(chipWrap);
            if (isChatLog) log.scrollTop = log.scrollHeight;
            return;
          }
          surf.omitChips = omitChips;
          const tree = renderNode("root", surf, 0);
          if (!tree) return;
          const wrapEl = document.createElement("div");
          wrapEl.className = "a2ui-wrap";
          wrapEl.dataset.surface = sid;
          wrapEl.appendChild(tree);
          if (opts && opts.replace) {
            container.replaceChildren(wrapEl);
          } else if (surf.el && surf.el.parentNode === container) {
            surf.el.replaceWith(wrapEl);
          } else {
            container.appendChild(wrapEl);
          }
          surf.el = wrapEl;
          if (isChatLog) log.scrollTop = log.scrollHeight;
        });
      }
      renderA2UISurface = renderMessages;
      return { renderMessages, hasVisual, hasChips };
    })();
    function renderChips() {
      chipsEl.innerHTML = "";
      if (history.length) return;
      L().chips.forEach((c) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "qchip";
        b.textContent = c;
        b.onclick = () => ask(c);
        chipsEl.appendChild(b);
      });
    }
    function refreshLang() {
      input.placeholder = L().ph;
      if (!history.length) {
        log.innerHTML = "";
        add("bot", L().hi);
        renderChips();
      }
    }
    // voice output
    function stopVoice() {
      voiceRequest++;
      if (voiceController) {
        voiceController.abort();
        voiceController = null;
      }
      if (audio) {
        audio.pause();
        audio = null;
      }
      voiceBtn.classList.remove("speaking");
      log.querySelectorAll(".hear.playing").forEach((b) => {
        b.classList.remove("playing");
        hearLbl(b);
      });
    }
    function voiceFailed(request) {
      if (request !== voiceRequest) return;
      voiceRequest++;
      if (voiceController) voiceController.abort();
      audio = null;
      voiceController = null;
      voiceBtn.classList.remove("speaking");
      log.querySelectorAll(".hear.playing").forEach((b) => {
        b.classList.remove("playing");
        hearLbl(b);
      });
      add("err", L().voiceErr);
    }
    async function speak(text, btn) {
      if ((!voiceOn && !btn) || document.getElementById("chatPane").hidden) return;
      stopVoice();
      if (!btn) btn = [...log.querySelectorAll(".hear")].pop();
      const request = voiceRequest,
        controller = new AbortController();
      voiceController = controller;
      voiceBtn.classList.add("speaking");
      if (btn) {
        btn.classList.add("playing");
        hearLbl(btn);
      }
      try {
        const r = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
          signal: controller.signal,
        });
        if (request !== voiceRequest) return;
        if (!r.ok) throw new Error("tts");
        const j = await r.json();
        if (!j.audio || !j.mime) throw new Error("tts response");
        if (request !== voiceRequest) return;
        audio = new Audio("data:" + j.mime + ";base64," + j.audio);
        audio.onended = () => {
          if (request === voiceRequest) {
            audio = null;
            voiceController = null;
            stopVoice();
          }
        };
        audio.onerror = () => voiceFailed(request);
        await audio.play();
      } catch (e) {
        if (request === voiceRequest) voiceFailed(request);
      }
    }
    function applyVoice() {
      voiceBtn.setAttribute("aria-pressed", voiceOn);
    }
    voiceOn = pref.get("voice") === "on";
    applyVoice();
    voiceBtn.addEventListener("click", () => {
      voiceOn = !voiceOn;
      applyVoice();
      pref.set("voice", voiceOn ? "on" : "off");
      if (!voiceOn) stopVoice();
      else {
        const last = [...history].reverse().find((m) => m.role === "assistant");
        if (last) speak(last.content);
      }
    });
    // chat
    async function ask(text) {
      text = text.trim();
      if (!text || sending) return;
      sending = true;
      sendBtn.disabled = true;
      stopVoice();
      chipsEl.innerHTML = "";
      add("me", text);
      document.dispatchEvent(new Event("chat:asked"));
      history.push({ role: "user", content: text });
      input.value = "";
      const tyB = document.createElement("div");
      tyB.className = "msg bot typing";
      tyB.innerHTML = "<i></i><i></i><i></i>";
      const ty = wrap(tyB);
      log.appendChild(ty);
      log.scrollTop = log.scrollHeight;
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history, lang }),
        });
        ty.remove();
        if (r.status === 429) {
          history.pop();
          add("err", L().busy);
        } else if (!r.ok) throw new Error("chat");
        else {
          const j = await r.json();
          history.push({ role: "assistant", content: j.reply });
          addReply(j.reply);
          if (Array.isArray(j.a2ui) && j.a2ui.length) {
            if (sideStage.isWide()) {
              if (A2UI.hasVisual(j.a2ui))
                sideStage.show(j.a2ui, {
                  cached: !!j.cached,
                  onFollowup: ask,
                  source: "chat",
                  omitChips: true,
                });
              if (A2UI.hasChips(j.a2ui))
                A2UI.renderMessages(j.a2ui, {
                  cached: !!j.cached,
                  onlyChips: true,
                });
            } else {
              A2UI.renderMessages(j.a2ui, { cached: !!j.cached });
            }
          }
          speak(j.reply);
          if (j.cached) tokens.add(0, lang === "de" ? "zwischengespeichert" : "cached preset");
          else if (j.usage && j.usage.total)
            tokens.add(j.usage.total, lang === "de" ? "letzte Antwort" : "last reply");
        }
      } catch (e) {
        ty.remove();
        history.pop();
        add("err", L().err);
      }
      sending = false;
      sendBtn.disabled = false;
      input.focus();
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      ask(input.value);
    });
    // voice input (browser speech recognition, where available)
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      micBtn.hidden = false;
      let rec = null;
      micBtn.addEventListener("click", () => {
        if (rec) {
          rec.stop();
          return;
        }
        rec = new SR();
        rec.lang = lang === "de" ? "de-DE" : "en-US";
        rec.interimResults = false;
        rec.onresult = (e) => {
          ask(e.results[0][0].transcript);
        };
        rec.onend = () => {
          micBtn.classList.remove("rec");
          rec = null;
        };
        rec.onerror = () => {};
        micBtn.classList.add("rec");
        rec.start();
      });
    }
    refreshLang();
    langBtn.addEventListener("click", () => {
      stopVoice();
      refreshLang();
      log.querySelectorAll(".hear").forEach(hearLbl);
    });
    document.addEventListener("chatvoice:stop", stopVoice);
    document.addEventListener("chat:prompt", (e) => {
      const p = e.detail && e.detail.prompt;
      if (p) ask(String(p));
    });
    // stop the narration once the chat card is scrolled out of view
    new IntersectionObserver((es) => {
      if (!es[es.length - 1].isIntersecting) stopVoice();
    }).observe(document.getElementById("chatCard"));
  })();

  // chat launcher: the memoji sits bottom-left once the visitor starts scrolling, hides while the
  // "Ask my AI" section (the full chat) is on screen, and when the Projects section comes into view
  // the greeting bubble pops out for 3.5 s and closes by itself, leaving just the memoji.
  (function () {
    const pop = document.getElementById("askPop"),
      chat = document.getElementById("chat"),
      card = document.getElementById("chatCard"),
      proj = document.getElementById("projekte");
    if (!pop || !chat) return;
    let chatVisible = false,
      projSeen = false,
      talked = false,
      talkT = 0;
    pop.hidden = false;
    const update = () => {
      const on = scrollY > 200 && !chatVisible;
      pop.classList.toggle("show", on);
      if (chatVisible) hush();
      else if (on && projSeen) talk();
    };
    function hush() {
      clearTimeout(talkT);
      pop.classList.remove("talk");
    }
    function talk() {
      if (talked || chatVisible) return;
      talked = true;
      pop.classList.add("talk");
      talkT = setTimeout(hush, 3500);
    }
    new IntersectionObserver(
      (es) => {
        chatVisible = es[es.length - 1].isIntersecting;
        update();
      },
      { threshold: 0.25 },
    ).observe(chat);
    if (proj)
      new IntersectionObserver(
        (es) => {
          if (es[es.length - 1].isIntersecting) {
            projSeen = true;
            update();
          }
        },
        { rootMargin: "0px 0px -40% 0px" },
      ).observe(proj);
    addEventListener("scroll", update, { passive: true });
    update();
    const go = () => {
      hush();
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        const i = document.getElementById("chatInput");
        if (i && !document.getElementById("chatPane").hidden) i.focus({ preventScroll: true });
      }, 700);
    };
    document.getElementById("askPopGo").onclick = go;
    document.getElementById("askPopAva").onclick = go;
    document.getElementById("askPopX").onclick = hush;
    // back-to-top button: visible exactly when the memoji is (and not while its greeting bubble is out)
    const tt = document.getElementById("toTop");
    if (tt) {
      const sync = () => {
        const on = pop.classList.contains("show") && !pop.classList.contains("talk");
        tt.classList.toggle("show", on);
        tt.inert = !on;
      };
      new MutationObserver(sync).observe(pop, {
        attributes: true,
        attributeFilter: ["class"],
      });
      sync();
      tt.addEventListener("click", (e) => {
        e.preventDefault();
        scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
        tt.blur();
      });
    }
  })();
  // hero scroll cue (all screens) fades once the visitor starts scrolling
  (function () {
    const R = document.documentElement,
      f = () => R.classList.toggle("cue-off", scrollY > 40);
    addEventListener("scroll", f, { passive: true });
    f();
  })();

  // live avatar (Gemini Live Avatar through the Google Cloud service). Empty = feature hidden.
  const AVATAR_WS = "wss://mateus-avatar-ifiiz3xuoq-ez.a.run.app/live";
  (function () {
    if (!AVATAR_WS) return;
    const $ = (id) => document.getElementById(id);
    const card = $("chatCard"),
      avBtn = $("avBtn"),
      chatPane = $("chatPane"),
      avPane = $("avatarPane"),
      stage = $("avStage"),
      video = $("avVideo"),
      idle = $("avIdle"),
      live = $("avLive"),
      startBtn = $("avStart"),
      startLabel = $("avStartLabel"),
      endBtn = $("avEnd"),
      muteBtn = $("avMute"),
      muteLabel = $("avMuteLabel"),
      timerEl = $("avTimer"),
      statusEl = $("avStatus"),
      form = $("avForm"),
      input = $("avInput"),
      a2uiBox = $("avA2ui"),
      a2uiSlot = $("avA2uiSlot"),
      a2uiClose = $("avA2uiClose");
    avBtn.hidden = false;
    function hideSideA2UI() {
      sideStage.hide("avatar");
      if (a2uiBox) {
        a2uiBox.hidden = true;
        if (a2uiSlot) a2uiSlot.replaceChildren();
      }
    }
    function showSideA2UI(messages, opts) {
      if (!renderA2UISurface || !Array.isArray(messages) || !messages.length) return;
      if (card.dataset.mode !== "avatar") return;
      const onFollowup = (prompt) => {
        if (ws && ws.readyState === 1) {
          sendText(prompt);
        } else {
          mode("chat");
          document.dispatchEvent(new CustomEvent("chat:prompt", { detail: { prompt } }));
        }
      };
      if (sideStage.isWide()) {
        sideStage.show(messages, {
          cached: !!(opts && opts.cached),
          onFollowup,
          source: "avatar",
        });
        return;
      }
      if (!a2uiBox || !a2uiSlot) return;
      renderA2UISurface(messages, {
        container: a2uiSlot,
        replace: true,
        cached: !!(opts && opts.cached),
        onFollowup,
      });
      a2uiBox.hidden = false;
    }
    if (a2uiClose) a2uiClose.addEventListener("click", hideSideA2UI);
    const MSG = {
      de: {
        conn: "Verbinde...",
        mic: "Bitte erlaube den Mikrofonzugriff.",
        busy: "Gerade ausgelastet. Bitte später noch einmal versuchen oder den Chat nutzen.",
        end: "Gespräch beendet. Danke fürs Zuhören.",
        timeout: "Die 3 Minuten sind um. Schreib mir gern über das Kontaktformular.",
        err: "Verbindung fehlgeschlagen. Bitte nutze den Chat.",
        talk: "Sprich einfach los.",
      },
      en: {
        conn: "Connecting...",
        mic: "Please allow microphone access.",
        busy: "Busy right now. Please try later or use the chat.",
        end: "Conversation ended. Thanks for listening.",
        timeout: "The 3 minutes are up. Feel free to reach me via the contact form.",
        err: "Connection failed. Please use the chat.",
        talk: "Just start talking.",
      },
    };
    const M = () => MSG[lang];
    function refreshInputPlaceholder() {
      input.placeholder = lang === "de" ? "Nachricht" : "Message";
    }
    refreshInputPlaceholder();
    langBtn.addEventListener("click", refreshInputPlaceholder);
    function setConnecting(connecting) {
      startBtn.disabled = connecting;
      startBtn.setAttribute("aria-busy", String(connecting));
      startLabel.innerHTML = connecting
        ? '<span lang="de">Verbinde...</span><span lang="en">Connecting...</span>'
        : '<span lang="de">Gespräch starten</span><span lang="en">Start conversation</span>';
    }
    function setMuted(muted) {
      muteBtn.classList.toggle("muted", muted);
      muteBtn.setAttribute("aria-pressed", String(muted));
      muteLabel.innerHTML = muted
        ? '<span lang="de">Stumm</span><span lang="en">Muted</span>'
        : '<span lang="de">Mikro</span><span lang="en">Mic</span>';
    }
    const orbVid = avPane.querySelector(".av-orb video");
    const stillAv = matchMedia("(prefers-reduced-motion: reduce)").matches;
    function mode(m) {
      const av = m === "avatar";
      if (av && !chatPane.hidden) {
        const h = chatPane.offsetHeight;
        avPane.hidden = false;
        const disc = avPane.querySelector(":scope > .chat-disc");
        stage.style.setProperty(
          "--idle-h",
          Math.max(320, h - (disc ? disc.offsetHeight : 0) - 16) + "px",
        );
      }
      card.dataset.mode = m;
      chatPane.hidden = av;
      avPane.hidden = !av;
      avBtn.setAttribute("aria-pressed", String(av));
      avBtn.setAttribute(
        "aria-label",
        av ? "Zurück zum Chat / Back to chat" : "Mit Avatar sprechen / Talk to my avatar",
      );
      if (orbVid) {
        if (av && !stillAv) {
          orbVid.preload = "auto";
          const p = orbVid.play();
          if (p && p.catch) p.catch(() => {});
        } else {
          try {
            orbVid.pause();
          } catch (e) {}
        }
      }
      if (av) document.dispatchEvent(new Event("chatvoice:stop"));
      else {
        stop();
        hideSideA2UI();
      }
    }
    avBtn.onclick = () => {
      hidePeek();
      mode(card.dataset.mode === "avatar" ? "chat" : "avatar");
    };
    // small live-avatar peek: 2.5 s after the visitor's first chat message, once per visit
    const peek = $("avPeek"),
      peekVid = peek.querySelector("video");
    let peekDone = false,
      peekT = 0;
    try {
      peekDone = sessionStorage.getItem("avpeek") === "1";
    } catch (e) {}
    function hidePeek() {
      clearTimeout(peekT);
      peek.classList.remove("show");
      setTimeout(() => {
        peek.hidden = true;
        try {
          peekVid.pause();
        } catch (e) {}
      }, 550);
    }
    document.addEventListener("chat:asked", () => {
      if (peekDone) return;
      peekDone = true;
      try {
        sessionStorage.setItem("avpeek", "1");
      } catch (e) {}
      setTimeout(() => {
        if (card.dataset.mode === "avatar") return;
        peek.hidden = false;
        requestAnimationFrame(() => requestAnimationFrame(() => peek.classList.add("show")));
        try {
          const pr = peekVid.play();
          if (pr) pr.catch(() => {});
        } catch (e) {}
        peekT = setTimeout(hidePeek, 4000);
      }, 2500);
    });
    peek.onclick = () => {
      hidePeek();
      mode("avatar");
    };

    let usedLive = 0;
    let ws = null,
      ms = null,
      sb = null,
      queue = [],
      mimeSel = null,
      mic = null,
      tick = null,
      left = 0,
      playCtx = null,
      nextT = 0;
    let turnId = 0,
      turnUser = "",
      turnBot = "",
      turnHasA2ui = false,
      turnDone = false,
      endTurnT = 0,
      companionAC = null;
    const setStatus = (t) => (statusEl.textContent = t || "");
    function beginNewTurn(userText) {
      clearTimeout(endTurnT);
      endTurnT = 0;
      clearTimeout(inT);
      inT = 0;
      inBuf = "";
      if (companionAC) {
        companionAC.abort();
        companionAC = null;
      }
      turnId++;
      turnUser = userText || "";
      turnBot = "";
      turnHasA2ui = false;
      turnDone = false;
    }
    function sendText(v) {
      v = String(v || "").trim();
      if (!v || !ws || ws.readyState !== 1) return;
      beginNewTurn(v);
      ws.send(
        JSON.stringify({
          clientContent: {
            turns: [{ role: "user", parts: [{ text: v }] }],
            turnComplete: true,
          },
        }),
      );
      maybeAvatarA2UI(v, turnId);
    }
    async function fetchCompanionA2UI(userText, assistantText, tid) {
      if (companionAC) companionAC.abort();
      const ac = new AbortController();
      companionAC = ac;
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "a2ui_companion",
            userText,
            assistantText,
            lang,
          }),
          signal: ac.signal,
        });
        if (!r.ok || ac.signal.aborted || tid !== turnId) return;
        const j = await r.json();
        if (ac.signal.aborted || tid !== turnId || card.dataset.mode !== "avatar" || turnHasA2ui)
          return;
        if (Array.isArray(j.a2ui) && j.a2ui.length) {
          turnHasA2ui = true;
          showSideA2UI(j.a2ui);
        }
        if (j.usage && j.usage.total)
          tokens.add(j.usage.total, lang === "de" ? "A2UI Begleiter" : "A2UI companion");
      } catch (_) {}
    }
    const b64 = (u) => {
      const std = u.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(std);
      const a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return a;
    };
    const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

    // --- MP4 playback via MediaSource
    const CAND = [
      'video/mp4; codecs="avc1.42E01E, mp4a.40.2"',
      'video/mp4; codecs="avc1.64001F, mp4a.40.2"',
      'video/mp4; codecs="avc1.4D401F, mp4a.40.2"',
      'video/mp4; codecs="avc1.42E01E"',
      "video/mp4",
    ];
    function revealVideo() {
      if (!ws || !stage.classList.contains("live")) return;
      if (!stage.classList.contains("on")) {
        stage.classList.add("on");
        setStatus("");
      }
    }
    function syncVideo() {
      if (!sb || sb.updating) return;
      if (sb.buffered.length) {
        const start = sb.buffered.start(0),
          end = sb.buffered.end(sb.buffered.length - 1);
        if (video.currentTime < start) {
          try {
            video.currentTime = start;
          } catch (_) {}
        }
        const gap = end - video.currentTime;
        video.playbackRate = gap > 3 ? 1.15 : gap > 1.2 ? 1.06 : 1;
        if (video.currentTime - start > 30) {
          try {
            sb.remove(0, video.currentTime - 10);
          } catch (_) {}
        }
      }
      if (video.paused && video.readyState >= 2) {
        video.play().catch(() => {});
      }
      if (video.readyState >= 2) revealVideo();
    }
    video.addEventListener("loadeddata", () => {
      if (video.paused) video.play().catch(() => {});
      revealVideo();
    });
    video.addEventListener("canplay", () => {
      if (video.paused) video.play().catch(() => {});
      revealVideo();
    });
    video.addEventListener("playing", revealVideo);
    function resetMedia() {
      queue = [];
      sb = null;
      mimeSel = null;
      ms = new MediaSource();
      video.src = URL.createObjectURL(ms);
    }
    function ensureSB(hint) {
      if (sb || ms.readyState !== "open") return !!sb;
      const list = (hint && /mp4/.test(hint) ? [hint] : []).concat(CAND);
      mimeSel = list.find((m) => MediaSource.isTypeSupported(m));
      if (!mimeSel) return false;
      sb = ms.addSourceBuffer(mimeSel);
      try {
        sb.mode = "sequence";
      } catch (_) {}
      sb.addEventListener("updateend", () => {
        syncVideo();
        pump();
      });
      return true;
    }
    function pump() {
      if (!sb || sb.updating) return;
      if (!queue.length) {
        syncVideo();
        return;
      }
      try {
        sb.appendBuffer(queue.shift());
      } catch (e) {
        if (e.name === "QuotaExceededError" && sb.buffered.length) {
          sb.remove(0, Math.max(0, video.currentTime - 2));
        }
      }
    }
    function onVideo(data, mime) {
      if (!ms) {
        return;
      }
      if (!sb && !ensureSB(mime)) {
        ms.addEventListener(
          "sourceopen",
          () => {
            ensureSB(mime);
            pump();
          },
          { once: true },
        );
        queue.push(b64(data));
        return;
      }
      queue.push(b64(data));
      pump();
    }
    // fallback: separate PCM audio (24 kHz)
    function onAudio(data) {
      if (!playCtx) playCtx = new AudioContext({ sampleRate: 24000 });
      const p = new Int16Array(b64(data).buffer.slice(0));
      const f = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) f[i] = p[i] / 32768;
      const buf = playCtx.createBuffer(1, f.length, 24000);
      buf.copyToChannel(f, 0);
      const src = playCtx.createBufferSource();
      src.buffer = buf;
      src.connect(playCtx.destination);
      nextT = Math.max(nextT, playCtx.currentTime);
      src.start(nextT);
      nextT += buf.duration;
    }

    // --- microphone -> 16 kHz PCM (2048 samples = 128 ms chunks for snappier turn start)
    async function startMic() {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const ctx = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: 16000,
      });
      const src = ctx.createMediaStreamSource(stream),
        proc = ctx.createScriptProcessor(2048, 1, 1);
      mic = { stream, ctx, proc, muted: false };
      proc.onaudioprocess = (e) => {
        if (mic.muted || !ws || ws.readyState !== 1) return;
        const f = e.inputBuffer.getChannelData(0),
          p = new Int16Array(f.length);
        for (let i = 0; i < f.length; i++) {
          const v = Math.max(-1, Math.min(1, f[i]));
          p[i] = v < 0 ? v * 32768 : v * 32767;
        }
        let bin = "";
        const u8 = new Uint8Array(p.buffer);
        for (let i = 0; i < u8.length; i += 0x8000)
          bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
        ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                data: btoa(bin),
                mimeType: "audio/pcm;rate=" + ctx.sampleRate,
              },
            },
          }),
        );
      };
      src.connect(proc);
      proc.connect(ctx.destination);
    }
    function stopMic() {
      if (mic) {
        try {
          mic.proc.disconnect();
          mic.stream.getTracks().forEach((t) => t.stop());
          mic.ctx.close();
        } catch (_) {}
        mic = null;
      }
      setMuted(false);
    }
    muteBtn.onclick = () => {
      if (!mic) return;
      mic.muted = !mic.muted;
      setMuted(mic.muted);
    };

    // --- session + single-source client-side A2UI trigger (0-token presets via /api/chat + a2ui_companion fallback, always with follow-ups and at most 1 card per turn)
    let inBuf = "",
      inT = 0,
      lastAvKey = "",
      lastAvAt = 0,
      avA2uiReq = 0;
    const SERIES_RE =
      /\b(lieblingsserie|lieblingsserien|serien?|tv\s+shows?|(?:favorite|favourite|watch(?:ing)?)\s+(?:tv\s+)?shows?|tv\s+series|(?:favorite|favourite|what|which)\s+series|fleabag|succession|game of thrones|pluribus)\b/;
    function matchAvatarIntent(text) {
      const s = String(text || "").toLowerCase();
      if (s.length < 4) return null;
      const l =
        /\b(the|what|which|show|your|have|projects|certificates|skills|contact|interview|pictures|photos|maps|screenshots|favorite|book|books|reading|movie|movies|film|films|series|watch|resume|experience|career|background|education|apps)\b/.test(
          s,
        )
          ? "en"
          : lang;
      if (
        /\b(lieblingsfilm|lieblingsfilme|filme?|movies?|kino|cinema|parasite|spirited away|social network|city of god|central station)\b/.test(
          s,
        )
      ) {
        return {
          key: "fav:movies",
          kind: "favorites",
          lang: l,
          q: l === "en" ? "What's your favorite movie?" : "Was ist dein Lieblingsfilm?",
        };
      }
      if (SERIES_RE.test(s)) {
        return {
          key: "fav:series",
          kind: "favorites",
          lang: l,
          q: l === "en" ? "What series do you like?" : "Welche Serien schaust du gern?",
        };
      }
      if (
        /\b(liest du|reading right now|currently reading|what are you reading|gerade.*les|aktuell.*les)\b/.test(
          s,
        )
      ) {
        return {
          key: "fav:reading",
          kind: "favorites",
          lang: l,
          q: l === "en" ? "What are you reading right now?" : "Was liest du gerade?",
        };
      }
      if (
        /\b(lieblingsbuch|lieblingsbücher|bücher|buch|books?|lesen|bren[eé] brown|sapolsky|kahneman|harari)\b/.test(
          s,
        ) &&
        !/kinderbuch/.test(s) &&
        !/\bbook\s+(an?\s+)?(call|meeting|interview|time|slot|appointment)\b/.test(s)
      ) {
        return {
          key: "fav:books",
          kind: "favorites",
          lang: l,
          q: l === "en" ? "What's your favorite book?" : "Was ist dein Lieblingsbuch?",
        };
      }
      if (
        /\b(woher kommst|wo kommst du her|wo hast du gelebt|wo wohnst du|where are you from|where do you come from|where have you lived|where do you live|bel[eé]m)\b/.test(
          s,
        ) &&
        !/museum|museen|urlaub|holiday|vacation|lieblingsort|favorite place/.test(s)
      ) {
        return {
          key: "loc:places",
          kind: "location",
          lang: l,
          q: l === "en" ? "Where are you from?" : "Woher kommst du?",
        };
      }
      if (
        /\b(bilder?|fotos?|screenshots?|pictures?|photos?|karten?|maps?|architektur|architecture|diagramme?|diagrams?)/.test(
          s,
        )
      ) {
        if (/kinderbuch|story|geschicht/.test(s))
          return {
            key: "gal:kb",
            kind: "gallery",
            lang: l,
            q:
              l === "en" ? "Show me Kinderbuch screenshots" : "Zeig mir Screenshots vom Kinderbuch",
          };
        if (/nexttram|tram|alexa/.test(s))
          return {
            key: "gal:nt",
            kind: "gallery",
            lang: l,
            q: l === "en" ? "Show me nextTram pictures" : "Zeig mir Bilder von nextTram",
          };
        if (/checklist/.test(s))
          return {
            key: "gal:cl",
            kind: "gallery",
            lang: l,
            q: l === "en" ? "Show me ChecklistPro pictures" : "Zeig mir Bilder von ChecklistPro",
          };
        if (/geo|karte|map|feld|harz/.test(s))
          return {
            key: "gal:geo",
            kind: "gallery",
            lang: l,
            q: l === "en" ? "Show me your geological maps" : "Zeig mir deine geologischen Karten",
          };
        if (/architektur|architecture|diagramm|diagram|infra/.test(s))
          return {
            key: "gal:arch",
            kind: "gallery",
            lang: l,
            q:
              l === "en"
                ? "Show me your architecture diagrams"
                : "Zeig mir deine Architektur-Diagramme",
          };
        return {
          key: "gal:hi",
          kind: "gallery",
          lang: l,
          q: l === "en" ? "Show me pictures of your work" : "Zeig mir Bilder von deiner Arbeit",
        };
      }
      if (
        /\b(kontakt|erreich|gespräch|interview|einstell|hire|contact|reach|e-?mail|nachricht|termin|job|stelle|position)/.test(
          s,
        )
      )
        return {
          key: "contact",
          kind: "contact",
          lang: l,
          q:
            l === "en"
              ? "How can I reach you for an interview?"
              : "Wie kann ich dich für ein Gespräch erreichen?",
        };
      if (
        /\b(zertifikat|abschluss|abschlüsse|diplom|certificate|degree|qualification|comptia|az-?900)/.test(
          s,
        )
      )
        return {
          key: "creds",
          kind: "credentials",
          lang: l,
          q:
            l === "en"
              ? "What certificates & degrees do you have?"
              : "Welche Zertifikate & Abschlüsse hast du?",
        };
      if (
        /\b(projekt|project|gebaut|built|nexttram|kinderbuch|checklistpro|feldfoto|apps?|github|portfolio)/.test(
          s,
        )
      )
        return {
          key: "proj",
          kind: "projects",
          lang: l,
          q: l === "en" ? "Which projects have you built?" : "Welche Projekte hast du gebaut?",
        };
      if (
        /\b(werdegang|vor der it|before it|lebenslauf|career|background|geologie|geology|wirecard|resum[eé]|cv|experience|erfahrung|studium|ausbildung|education)/.test(
          s,
        )
      )
        return {
          key: "tl",
          kind: "timeline",
          lang: l,
          q: l === "en" ? "What did you do before IT?" : "Was hast du vor der IT gemacht?",
        };
      if (
        /\b(skills?|kompetenz|tech[- ]?stack|stack|docker|aws|azure|cloud|linux|react|node|python|javascript|terraform|kubernetes)/.test(
          s,
        )
      )
        return {
          key: "skills",
          kind: "skills",
          lang: l,
          q:
            l === "en"
              ? "What cloud & IT skills do you bring?"
              : "Welche Cloud- & IT-Skills bringst du mit?",
        };
      return null;
    }
    async function maybeAvatarA2UI(text, tid) {
      if (!ws || ws.readyState !== 1 || turnHasA2ui) return false;
      const hit = matchAvatarIntent(text);
      if (!hit) return false;
      turnHasA2ui = true;
      const now = Date.now();
      if (hit.key === lastAvKey && now - lastAvAt < 12000) return true;
      lastAvKey = hit.key;
      lastAvAt = now;
      const reqId = ++avA2uiReq;
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: hit.q }],
            lang: hit.lang,
            inAvatar: true,
          }),
        });
        if (!r.ok || reqId !== avA2uiReq || tid !== turnId || !ws || ws.readyState !== 1)
          return true;
        const j = await r.json();
        if (reqId !== avA2uiReq || tid !== turnId) return true;
        if (Array.isArray(j.a2ui) && j.a2ui.length) {
          if (companionAC) {
            companionAC.abort();
            companionAC = null;
          }
          showSideA2UI(j.a2ui, { cached: !!j.cached });
        } else {
          turnHasA2ui = false;
        }
      } catch (_) {
        if (tid === turnId) turnHasA2ui = false;
      }
      return true;
    }
    function flushAvatarInput() {
      clearTimeout(inT);
      inT = 0;
      const t = inBuf.trim();
      inBuf = "";
      if (t && !turnHasA2ui) maybeAvatarA2UI(t, turnId);
    }
    function finishAvatarTurn() {
      clearTimeout(endTurnT);
      endTurnT = 0;
      if (turnDone) return;
      if (inBuf.trim()) flushAvatarInput();
      turnDone = true;
      const tid = turnId,
        u = turnUser.trim(),
        b = turnBot.trim();
      const dynLoc = /museum|museen|urlaub|holiday|vacation|lieblingsort|favorite place/i.test(u);
      if (!turnHasA2ui && u) maybeAvatarA2UI(u, tid);
      if (!turnHasA2ui && b && !dynLoc) maybeAvatarA2UI(b, tid);
      if (!turnHasA2ui && (b.length >= 25 || u.length >= 6)) fetchCompanionA2UI(u, b, tid);
    }

    function stop(msg) {
      clearInterval(tick);
      tick = null;
      clearTimeout(inT);
      inT = 0;
      clearTimeout(endTurnT);
      endTurnT = 0;
      inBuf = "";
      avA2uiReq++;
      stopMic();
      if (companionAC) {
        companionAC.abort();
        companionAC = null;
      }
      turnId++;
      turnUser = "";
      turnBot = "";
      turnHasA2ui = false;
      turnDone = false;
      if (ws) {
        try {
          ws.close();
        } catch (_) {}
        ws = null;
      }
      if (playCtx) {
        try {
          playCtx.close();
        } catch (_) {}
        playCtx = null;
        nextT = 0;
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
      ms = null;
      sb = null;
      queue = [];
      stage.classList.remove("on", "big", "live");
      live.hidden = true;
      idle.hidden = false;
      setConnecting(false);
      setStatus(msg || "");
    }
    async function start() {
      stage.classList.add("big");
      setConnecting(true);
      setStatus(M().conn);
      try {
        await startMic();
      } catch (e) {
        stage.classList.remove("big");
        setConnecting(false);
        setStatus(M().mic);
        return;
      }
      resetMedia();
      usedLive = 0;
      inBuf = "";
      lastAvKey = "";
      lastAvAt = 0;
      clearTimeout(endTurnT);
      endTurnT = 0;
      turnId++;
      turnUser = "";
      turnBot = "";
      turnHasA2ui = false;
      turnDone = false;
      ws = new WebSocket(AVATAR_WS + (AVATAR_WS.includes("?") ? "&" : "?") + "lang=" + lang);
      ws.onerror = () => stop(M().err);
      ws.onclose = () => {
        if (ws) stop(M().end);
      };
      ws.onmessage = async (ev) => {
        let t = ev.data;
        if (t instanceof Blob) t = await t.text();
        let m;
        try {
          m = JSON.parse(t);
        } catch (_) {
          return;
        }
        if (m.proxy) {
          if (m.proxy === "a2ui") {
            return;
          }
          if (m.proxy === "ready") {
            idle.hidden = true;
            live.hidden = false;
            stage.classList.add("live");
            left = m.seconds || 180;
            timerEl.textContent = fmt(left);
            setStatus(M().talk);
            tick = setInterval(() => {
              left--;
              timerEl.textContent = fmt(Math.max(0, left));
            }, 1000);
          } else if (m.proxy === "timeout") {
            const w = ws;
            ws = null;
            try {
              w.close();
            } catch (_) {}
            stop(M().timeout);
          } else if (m.proxy !== "closed") {
            const w = ws;
            ws = null;
            try {
              w.close();
            } catch (_) {}
            stop(m.proxy === "upstream_error" ? M().err : M().busy);
          }
          return;
        }
        const sc = m.serverContent || m.server_content;
        if (sc) {
          const parts = (sc.modelTurn || sc.model_turn || {}).parts || [];
          if (parts.length && inBuf.trim()) flushAvatarInput();
          for (const p of parts) {
            if (typeof p.text === "string" && p.text.trim()) {
              turnBot = (turnBot + " " + p.text).slice(-900);
            }
            const d = p.inlineData || p.inline_data;
            if (!d || !d.data) continue;
            const mt = d.mimeType || d.mime_type || "";
            if (/audio/.test(mt) && !/mp4|video/.test(mt)) onAudio(d.data);
            else onVideo(d.data, mt);
          }
          if (sc.interrupted) {
            if (playCtx) nextT = 0;
            beginNewTurn("");
          }
          const ot = sc.outputTranscription || sc.output_transcription;
          if (ot && ot.text) {
            if (inBuf.trim()) flushAvatarInput();
            turnBot = (turnBot + ot.text).slice(-900);
          }
          const it = sc.inputTranscription || sc.input_transcription;
          if (it && it.text) {
            if (turnDone) beginNewTurn("");
            turnUser = (turnUser + it.text).slice(-500);
            inBuf = (inBuf + it.text).slice(-280);
            clearTimeout(inT);
            inT = setTimeout(flushAvatarInput, 750);
          }
          if (sc.turnComplete || sc.turn_complete) {
            finishAvatarTurn();
          } else if (sc.generationComplete || sc.generation_complete) {
            if (!turnDone && !endTurnT) endTurnT = setTimeout(finishAvatarTurn, 550);
          }
        }
        const um = m.usageMetadata || m.usage_metadata;
        if (um) {
          const t = +(um.totalTokenCount || um.total_token_count) || 0;
          // Live usage is a running total for the session; if it ever resets, count it fresh
          const d = t >= usedLive ? t - usedLive : t;
          usedLive = t;
          tokens.add(d, lang === "de" ? "Live Avatar" : "live avatar");
        }
        const go = m.goAway || m.go_away;
        if (go) setStatus(M().timeout);
      };
    }
    startBtn.onclick = start;
    endBtn.onclick = () => stop(M().end);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v || !ws || ws.readyState !== 1) return;
      sendText(v);
      input.value = "";
    });
    document.addEventListener("avatar:prompt", (e) => {
      const p = e.detail && e.detail.prompt;
      if (p) sendText(p);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && ws) stop(M().end);
    });
    // end the live call once the card is scrolled out of view
    new IntersectionObserver((es) => {
      if (!es[es.length - 1].isIntersecting && ws) stop(M().end);
    }).observe(card);
    window.addEventListener("pagehide", () => stop());
  })();
  // typewriter
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll(".tw").forEach((el) => {
    const words = el.dataset.words.split("|");
    if (reduce) return;
    let w = 0,
      i = words[0].length,
      del = true;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    (async function loop() {
      if (window.__introDone) await window.__introDone;
      await wait(2200);
      while (true) {
        el.classList.add("typing");
        while (i > 0) {
          i--;
          el.textContent = words[w].slice(0, i);
          await wait(45);
        }
        await wait(350);
        w = (w + 1) % words.length;
        while (i < words[w].length) {
          i++;
          el.textContent = words[w].slice(0, i);
          await wait(95);
        }
        el.classList.remove("typing");
        await wait(2200);
      }
    })();
  });
  // header
  const header = document.getElementById("header");
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 40);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  // reveal
  const io = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  const lb = document.getElementById("lb"),
    lbImg = document.getElementById("lbImg"),
    lbCap = document.getElementById("lbCap"),
    lbDots = document.getElementById("lbDots");
  const galleries = {
    kb: [
      ["assets/kb2-welcome.webp", "Startseite", "Home"],
      ["assets/kb2-create.webp", "Idee eingeben", "Enter an idea"],
      ["assets/kb2-voice.webp", "Geschichte vorlesen lassen", "Have the story read aloud"],
      ["assets/kb2-picture.webp", "Bild der letzten Szene", "Picture of the last scene"],
      ["assets/kb2-library.webp", "Meine Geschichten", "My stories"],
    ],
    geo: [
      [
        "assets/geo/geo-karte.webp",
        "Geologische Karte (ArcGIS Pro)",
        "Geological map (ArcGIS Pro)",
      ],
      ["assets/geo/lage-karte.webp", "Lagekarte (ArcGIS Pro)", "Location map (ArcGIS Pro)"],
      ["assets/geo/strat-profile.webp", "Stratigraphische Profile", "Stratigraphic sections"],
      [
        "assets/geo/schwerminerale-index.webp",
        "Schwermineral-Indizes RuZi · GZi · ZTi",
        "Heavy-mineral indices RuZi · GZi · ZTi",
      ],
    ],
  };
  let shots = galleries.kb,
    cur = 0;
  function show(k) {
    cur = (k + shots.length) % shots.length;
    const sh = shots[cur];
    lbImg.src = sh[0];
    lbImg.alt = sh[lang === "de" ? 1 : 2];
    lbImg.style.animation = "none";
    void lbImg.offsetWidth;
    lbImg.style.animation = "";
    lbCap.textContent =
      String(cur + 1).padStart(2, "0") + " / 0" + shots.length + " · " + sh[lang === "de" ? 1 : 2];
    [...lbDots.children].forEach((d, i) => d.setAttribute("aria-current", i === cur));
  }
  function openGallery(name) {
    shots = galleries[name];
    lb.classList.toggle("is-map", name === "geo");
    lbDots.innerHTML = "";
    shots.forEach((_, k) => {
      const d = document.createElement("button");
      d.setAttribute("aria-label", String(k + 1));
      d.addEventListener("click", () => show(k));
      lbDots.appendChild(d);
    });
    show(0);
    lb.showModal();
  }
  document.addEventListener("lightbox:open", (e) => {
    const d = e.detail || {};
    if (!Array.isArray(d.items) || !d.items.length) return;
    shots = d.items.map((it) => [it.src, it.caption || "", it.caption || ""]);
    lb.classList.toggle("is-map", !!d.wide);
    lbDots.innerHTML = "";
    shots.forEach((_, k) => {
      const b = document.createElement("button");
      b.setAttribute("aria-label", String(k + 1));
      b.addEventListener("click", () => show(k));
      lbDots.appendChild(b);
    });
    show(Math.max(0, Math.min(shots.length - 1, d.index | 0)));
    lb.showModal();
  });
  // live avatar loop: keep it still for reduced-motion users
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    document.querySelectorAll(".av-orb video,.hero .avatar video").forEach((v) => {
      v.removeAttribute("autoplay");
      v.pause();
    });
  // hero memoji: video once, then the standing pose. Easter egg: a click shuffles between video, standing and chin-on-hands (which moves on to standing after 5 s)
  (function () {
    const a = document.getElementById("heroAva"),
      v = a && a.querySelector("video");
    if (!v) return;
    let cur = 0,
      t;
    function show(s) {
      cur = s;
      clearTimeout(t);
      a.classList.toggle("posed", s > 0);
      a.classList.toggle("stood", s === 2);
      if (s === 0) {
        v.currentTime = 0;
        v.play().catch(() => show(2));
      } else v.pause();
      if (s === 1 && !still) t = setTimeout(() => show(2), 5000);
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    v.addEventListener("ended", () => {
      if (cur === 0) show(2);
    });
    if (still) show(2);
    else if (!document.documentElement.classList.contains("hero-intro")) {
      v.preload = "metadata";
      v.play().catch(() => show(2));
    }
    const shuffle = () => {
      const o = [0, 1, 2].filter((s) => s !== cur);
      show(o[(Math.random() * o.length) | 0]);
    };
    a.addEventListener("click", shuffle);
    a.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        shuffle();
      }
    });
  })();
  // nextTram card: film slide (with the "leave in" countdown), the app on a phone and a watch, then the run for the tram, then Alex asking Alexa; plays only while on screen
  (function () {
    const box = document.getElementById("ntShow");
    if (!box) return;
    const slides = [...box.querySelectorAll(".nt-slide")],
      dots = [...box.querySelectorAll(".nt-dots button")];
    const v = box.querySelector(".nt-vid"),
      av = box.querySelector(".nt-appv"),
      rv = box.querySelector(".nt-runv"),
      out = document.getElementById("ntLeave"),
      ax = [...box.querySelectorAll(".nt-alexa video")];
    const axv = () =>
      ax.find((x) => x.lang === (document.documentElement.lang === "en" ? "en" : "de"));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let i = 0,
      t = 120,
      timer = null,
      slideT = null,
      visible = false;
    const fmt = () => {
      out.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    };
    function show(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle("on", k === i));
      dots.forEach((d, k) => {
        d.classList.toggle("on", k === i);
        d.setAttribute("aria-selected", String(k === i));
      });
      if (i === 0 && visible && !still) {
        v.play().catch(() => {});
      } else v.pause();
      av.pause();
      if (i === 1 && visible && !still) {
        av.currentTime = 0;
        av.play().catch(() => {});
      }
      rv.pause();
      if (i === 2 && visible && !still) {
        rv.currentTime = 0;
        rv.play().catch(() => {});
      }
      ax.forEach((x) => x.pause());
      if (i === 3 && visible && !still) {
        const a = axv();
        a.currentTime = 0;
        a.play().catch(() => {});
      }
      clearTimeout(slideT);
      if (visible && !still) slideT = setTimeout(() => show(i + 1), [2750, 4000, 8200, 7200][i]);
    }
    dots.forEach((d, k) => d.addEventListener("click", () => show(k)));
    fmt();
    if (still || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(
      (es) => {
        visible = es[0].isIntersecting;
        // every time the slideshow comes into view it starts again from the first slide
        if (visible) {
          v.preload = "auto";
          av.preload = "metadata";
          rv.preload = "metadata";
          ax.forEach((x) => (x.preload = "metadata"));
          t = 120;
          fmt();
          try {
            v.currentTime = 0;
          } catch (e) {}
          if (!timer)
            timer = setInterval(() => {
              t = t > 0 ? t - 1 : 120;
              fmt();
            }, 1000);
          show(0);
        } else {
          v.pause();
          av.pause();
          rv.pause();
          ax.forEach((x) => x.pause());
          clearTimeout(slideT);
          clearInterval(timer);
          timer = null;
        }
      },
      { threshold: 0.25 },
    ).observe(box);
  })();
  // infrastructure diagrams (data-infra buttons open one shared dialog): draw.io drawings, plus an explainer video where there is one
  (function () {
    const dlg = document.getElementById("infra");
    if (!dlg) return;
    const stage = document.getElementById("infraStage"),
      bar = document.getElementById("infraBar"),
      viewEl = document.getElementById("infraView"),
      ttl = document.getElementById("infraTitle"),
      desc = document.getElementById("infraDesc");
    const D = {
      ai: {
        img: "ai",
        w: 2400,
        h: 1635,
        video: {
          src: {
            de: "assets/ai-twin-explainer-de.mp4",
            en: "assets/ai-twin-explainer.mp4",
          },
          poster: {
            de: "assets/ai-twin-explainer-de-poster.webp",
            en: "assets/ai-twin-explainer-poster.webp",
          },
          label: {
            de: "Video: So läuft mein KI-Zwilling (15 s)",
            en: "Video: how my AI twin runs (14 s)",
          },
        },
        title: { de: "So läuft mein KI-Zwilling", en: "How my AI twin runs" },
        desc: {
          de: "Eine statische Seite auf Vercel, zwei Serverless Functions und ein kleiner Dienst auf Google Cloud Run. Antworten kommen als interaktive A2UI-Karten, 32 vorbereitete Fragen sofort und ohne KI-Tokens. Alle Schlüssel bleiben serverseitig, das Wissen liegt in einem privaten Bucket.",
          en: "A static page on Vercel, two serverless functions and one small service on Google Cloud Run. Answers arrive as interactive A2UI cards, and 32 preset questions are answered instantly with no AI tokens. Every key stays server-side, and the knowledge lives in a private bucket.",
        },
      },
      kb: {
        img: "kb",
        w: 2400,
        h: 1603,
        video: {
          src: {
            de: "assets/kinderbuch-explainer-de.mp4",
            en: "assets/kinderbuch-explainer.mp4",
          },
          poster: {
            de: "assets/kinderbuch-explainer-de-poster.webp",
            en: "assets/kinderbuch-explainer-poster.webp",
          },
          label: {
            de: "Video: So ist das Kinderbuch gebaut (50 s)",
            en: "Video: how Kinderbuch is built (44 s)",
          },
        },
        title: {
          de: "KI-Kindergeschichten-Generator",
          en: "AI Children's Story Generator",
        },
        desc: {
          de: "Next.js-Frontend auf Vercel und eine Express-API auf Google Cloud Run, die als Einzige MongoDB, Gemini und ElevenLabs kennt. Ein MCP-Server lässt Claude und ChatGPT Geschichten schreiben.",
          en: "A Next.js frontend on Vercel and an Express API on Google Cloud Run, the only part that knows MongoDB, Gemini and ElevenLabs. An MCP server lets Claude and ChatGPT write stories.",
        },
      },
      cl: {
        img: "cl",
        w: 2400,
        h: 1426,
        title: { de: "ChecklistPro", en: "ChecklistPro" },
        desc: {
          de: "Zwei statische Vercel-Projekte: die App als PWA, die alle Listen offline auf dem Gerät behält, und die Promo-Website. Nur Fehlermeldungen verlassen das Gerät.",
          en: "Two static Vercel projects: the app, a PWA that keeps every list offline on the device, and the promo website. Only bug reports leave the device.",
        },
      },
      nt: {
        img: "nt",
        w: 2400,
        h: 1539,
        title: { de: "nextTram", en: "nextTram" },
        desc: {
          de: "Ein Vercel-Projekt liefert die PWA und drei kleine Functions für Favoriten, MCP und Alexa. Die Abfahrten kommen direkt von öffentlichen Fahrplan-APIs, ohne Schlüssel und ohne Konto.",
          en: "One Vercel project serves the PWA and three small functions for favorites, MCP and Alexa. Departures come straight from public transit APIs, with no keys and no account.",
        },
      },
      geo: {
        img: "geo",
        w: 2400,
        h: 1516,
        title: { de: "Feldfotos × Geologie", en: "Field photos × geology" },
        desc: {
          de: "Ein Python-Skript fragt für jedes Foto BGR und SGU nach dem Gestein. Die Vorschaubilder liegen in Google Cloud Storage, die Karte in ArcGIS Online.",
          en: "A Python script asks BGR and SGU which rock lies under each photo. The previews live in Google Cloud Storage, the map in ArcGIS Online.",
        },
      },
    };
    const bi = (v, f) =>
      v && v.de !== undefined ? f(v.de, ' lang="de"') + f(v.en, ' lang="en"') : f(v, "");
    const html = (v) => bi(v, (s, a) => (a ? `<span${a}>${s}</span>` : s));
    let data,
      view = "diagram";
    // one <video> per video file, created early (button in view / hovered) so it is already buffering when the dialog opens
    const vids = {};
    let vidAC;
    function vidEl(V) {
      const L = document.documentElement.lang === "en" ? "en" : "de",
        K = V.src[L];
      if (!vids[K]) {
        const v = document.createElement("video");
        v.className = "infra-vid";
        v.controls = true;
        v.playsInline = true;
        v.preload = "auto";
        v.poster = V.poster[L];
        v.src = V.src[L];
        v.setAttribute("aria-label", V.label[L]);
        vids[K] = v;
        v.load();
      }
      return vids[K];
    }
    document.querySelectorAll("[data-infra]").forEach((b) => {
      const V = D[b.dataset.infra] && D[b.dataset.infra].video;
      if (!V) return;
      const warm = () => vidEl(V);
      ["pointerenter", "focus", "touchstart"].forEach((ev) =>
        b.addEventListener(ev, warm, { once: true, passive: true }),
      );
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(
          (es) => {
            if (es.some((e) => e.isIntersecting)) {
              io.disconnect();
              warm();
            }
          },
          { rootMargin: "200px" },
        );
        io.observe(b);
      }
    });
    function draw() {
      Object.values(vids).forEach((x) => x.pause());
      const vid = view === "video" && data.video;
      dlg.classList.toggle("is-video", !!vid);
      bar.hidden = !data.video;
      viewEl
        .querySelectorAll("button")
        .forEach((b) =>
          b.setAttribute("aria-pressed", String(b.dataset.view === (vid ? "video" : "diagram"))),
        );
      if (vid) {
        const v = vidEl(data.video),
          w = document.createElement("div");
        w.className = "infra-vidwrap";
        w.append(v);
        w.insertAdjacentHTML(
          "beforeend",
          '<div class="infra-spin" aria-hidden="true"><i></i><div class="intro-bar"><span></span></div></div>',
        );
        stage.replaceChildren(w);
        vidAC && vidAC.abort();
        vidAC = new AbortController();
        const sig = { signal: vidAC.signal };
        // never autoplay: show the poster with a big play button; once pressed, show Alex coding for at least 1.5 s while buffering so playback never stalls
        v.pause();
        v.currentTime = 0;
        w.classList.add("idle");
        w.style.setProperty("--ib-p", ".12");
        w.insertAdjacentHTML(
          "beforeend",
          '<button type="button" class="infra-play" aria-label="' +
            (document.documentElement.lang === "en" ? "Play video" : "Video abspielen") +
            '"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg></button>',
        );
        const MIN_BUF_MS = matchMedia("(prefers-reduced-motion: reduce)").matches ? 300 : 1500;
        let go = false,
          asked = false,
          tAsk = 0,
          rafId = 0,
          maxT = 0,
          minDone = false;
        const stopTrack = () => {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (maxT) {
            clearTimeout(maxT);
            maxT = 0;
          }
        };
        vidAC.signal.addEventListener("abort", stopTrack);
        const ready = () => {
          stopTrack();
          w.style.setProperty("--ib-p", "1");
          w.classList.add("ready");
        };
        const bufRatio = () => {
          if (v.readyState >= 4) return 1;
          if (!v.buffered.length) return 0;
          const tgt = Math.min(4, v.duration || 4);
          return Math.min(1, v.buffered.end(0) / tgt);
        };
        const enough = () => bufRatio() >= 1;
        const start = () => {
          if (go || !asked) return;
          go = true;
          stopTrack();
          w.style.setProperty("--ib-p", "1");
          v.play().then(ready, ready);
        };
        const tick = () => {
          if (go || !asked) return;
          const elapsed = performance.now() - tAsk,
            tp = Math.min(1, elapsed / MIN_BUF_MS);
          if (tp >= 1) minDone = true;
          const bp = bufRatio(),
            p = minDone ? Math.max(0.75, bp) : Math.min(tp, Math.max(0.18, bp * 0.9 + 0.15 * tp));
          w.style.setProperty("--ib-p", Math.min(0.98, Math.max(0.12, p)).toFixed(3));
          if (minDone && enough()) {
            start();
            return;
          }
          rafId = requestAnimationFrame(tick);
        };
        const ask = () => {
          if (asked) return;
          asked = true;
          tAsk = performance.now();
          minDone = false;
          w.classList.remove("idle");
          if (v.readyState === 0) v.load();
          rafId = requestAnimationFrame(tick);
          maxT = setTimeout(start, 6000);
        };
        w.querySelector(".infra-play").addEventListener("click", ask, sig);
        v.addEventListener(
          "play",
          () => {
            if (!asked) {
              asked = true;
              go = true;
              w.classList.remove("idle");
              w.style.setProperty("--ib-p", "1");
            }
          },
          sig,
        );
        v.addEventListener("playing", ready, sig);
        v.addEventListener(
          "waiting",
          () => {
            w.classList.remove("ready");
            w.style.setProperty("--ib-p", ".55");
          },
          sig,
        );
        ["progress", "canplay", "canplaythrough"].forEach((ev) =>
          v.addEventListener(
            ev,
            () => {
              if (minDone && enough()) start();
            },
            sig,
          ),
        );
        return;
      }
      // both languages are in the page; the hidden one is display:none, so lazy loading never fetches it
      stage.innerHTML = ["de", "en"]
        .map((L) => {
          const src = `assets/infra/${data.img}-${L}.webp`,
            alt =
              (L === "de" ? "Infrastruktur-Diagramm: " : "Infrastructure diagram: ") +
              data.title[L];
          return `<a class="infra-img" lang="${L}" href="${src}" target="_blank" rel="noopener" title="${L === "de" ? "In voller Größe öffnen" : "Open full size"}"><img src="${src}" width="${data.w}" height="${data.h}" alt="${alt}" loading="lazy" decoding="async"></a>`;
        })
        .join("");
    }
    viewEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      view = b.dataset.view;
      draw();
    });
    function open(key, initialView) {
      data = D[key];
      if (!data) return;
      view = initialView === "video" && data.video ? "video" : "diagram";
      ttl.innerHTML = html(data.title);
      desc.innerHTML = html(data.desc);
      draw();
      dlg.showModal();
      dlg.scrollTop = 0;
    }
    document
      .querySelectorAll("[data-infra]")
      .forEach((b) => b.addEventListener("click", () => open(b.dataset.infra)));
    document.addEventListener("infra:open", (e) => {
      const d = e.detail || {};
      if (d.key) open(d.key, d.view);
    });
    document.getElementById("infraClose").addEventListener("click", () => dlg.close());
    dlg.addEventListener("close", () => {
      vidAC && vidAC.abort();
      const v = stage.querySelector("video");
      if (v) v.pause();
    });
    dlg.addEventListener("click", (e) => {
      const r = dlg.getBoundingClientRect();
      if (
        e.target === dlg &&
        (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      )
        dlg.close();
    });
  })();
  // hero meteors, re-aimed on every pass so the reveal and language switches can't skew them:
  // 1) in from the top left corner, burning out just before "listens"/"zuhört"; 2) about 3 s later, from "problem" down to the bottom centre
  (function () {
    const h = document.querySelector(".hero");
    if (!h) return;
    const vis = (sel) => [...h.querySelectorAll(sel)].find((e) => e.getClientRects().length);
    const aim = (m, x0, y0, x1, y1) => {
      const dx = x1 - x0,
        dy = y1 - y0;
      m.style.setProperty("--mx", x0 + "px");
      m.style.setProperty("--my", y0 + "px");
      m.style.setProperty("--ml", Math.hypot(dx, dy) + "px");
      m.style.setProperty("--ma", Math.atan2(dy, dx) + "rad");
    };
    const paths = {
      listens(hr) {
        const em = vis("h1 em");
        if (!em) return;
        const r = em.getBoundingClientRect(),
          fs = parseFloat(getComputedStyle(em).fontSize);
        return [0, 0, r.left - hr.left - fs * 0.2, r.top + r.height * 0.12 - hr.top];
      },
      problem(hr) {
        const w = vis("h1 .belt");
        if (!w) return;
        const r = w.getBoundingClientRect();
        return [
          r.left + r.width * 0.6 - hr.left,
          r.top + r.height * 0.5 - hr.top,
          hr.width / 2,
          hr.height,
        ];
      },
    };
    h.querySelectorAll(".hero-meteor").forEach((m) => {
      const place = () => {
        const hr = h.getBoundingClientRect(),
          p = paths[m.dataset.path](hr);
        m.style.display = p ? "" : "none";
        if (p) aim(m, ...p);
      };
      place();
      addEventListener("resize", place);
      if (document.fonts) document.fonts.ready.then(place);
      const t = m.querySelector("i");
      t.addEventListener("animationstart", place);
      t.addEventListener("animationiteration", place);
    });
  })();
  // hero light: after hovering the contact button it drifts to the bottom right, towards the scroll
  (function () {
    const h = document.querySelector(".hero"),
      b = h && h.querySelector(".btn-light");
    if (b) b.addEventListener("mouseleave", () => h.classList.add("glow-away"));
  })();
  // footer feedback links: reuse the contact form with the subject filled in
  (function () {
    const f = document.getElementById("cform");
    if (!f) return;
    document.querySelectorAll("footer a[data-subject-de]").forEach((a) =>
      a.addEventListener("click", () => {
        const sub = f.elements.betreff,
          msg = f.elements.message;
        const mine = [...document.querySelectorAll("footer a[data-subject-de]")].some(
          (x) => sub.value === x.dataset.subjectDe || sub.value === x.dataset.subjectEn,
        );
        if (sub && (!sub.value.trim() || mine))
          sub.value = lang === "de" ? a.dataset.subjectDe : a.dataset.subjectEn;
        if (msg) setTimeout(() => msg.focus({ preventScroll: true }), 700);
      }),
    );
  })();
  // collapsible social bar
  (function () {
    const bar = document.getElementById("socialBar"),
      btn = document.getElementById("socialToggle"),
      links = document.getElementById("socialLinks");
    function set(c) {
      bar.classList.toggle("collapsed", c);
      btn.setAttribute("aria-expanded", String(!c));
      links.inert = c;
    }
    btn.addEventListener("click", () => set(!bar.classList.contains("collapsed")));
    // tucked away from the start, opens at contact
    const hero = document.querySelector(".hero"),
      contact = document.getElementById("kontakt"),
      foot = document.querySelector("footer");
    let zone = "",
      tick = 0,
      dockT;
    function place() {
      tick = 0;
      const vh = window.innerHeight,
        hb = hero ? hero.getBoundingClientRect().bottom : 0;
      const inHero = hb > vh * 0.5;
      const ct = inHero ? Infinity : contact ? contact.getBoundingClientRect().top : Infinity;
      const atEnd = innerWidth <= 700 && scrollY + vh >= document.documentElement.scrollHeight - 40; // phones: tuck the bar away at the very end
      const z = inHero ? "hero" : atEnd ? "end" : ct < vh * 0.75 ? "contact" : "mid";
      if (z !== zone) {
        if (zone) {
          bar.classList.add("docking");
          clearTimeout(dockT);
          dockT = setTimeout(() => bar.classList.remove("docking"), 600);
        }
        zone = z;
        set(z !== "contact");
      }
      const ft = inHero ? Infinity : foot ? foot.getBoundingClientRect().top : Infinity; // lift the bar clear of the footer
      bar.style.setProperty(
        "--sb",
        (z === "hero"
          ? vh - hb + 16
          : z === "end"
            ? Math.max(12, (vh - ft - 48) / 2)
            : Math.max(16, vh - ft + 16)) + "px",
      );
    }
    const req = () => {
      if (!tick) tick = requestAnimationFrame(place);
    };
    addEventListener("scroll", req, { passive: true });
    addEventListener("resize", req);
    req();
  })();
  // easter egg: click the dot after “Cloud”
  (function () {
    const dot = document.querySelector(".statement h2 .dot");
    if (!dot) return;
    const svg =
      '<svg class="cloud-egg" viewBox="0 0 48 36" aria-hidden="true"><g class="bob"><path d="M12 30a8 8 0 0 1-1.2-15.9A11 11 0 0 1 32 11.5 9.5 9.5 0 0 1 36 30z" fill="#F2B48A" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="15" cy="24" r="2.2" fill="#FF7A6B" opacity=".55"/><circle cx="31" cy="24" r="2.2" fill="#FF7A6B" opacity=".55"/><circle cx="19" cy="20.5" r="1.5" fill="#14151A"/><circle cx="27" cy="20.5" r="1.5" fill="#14151A"/><path d="M20.6 24q2.4 2.2 4.8 0" fill="none" stroke="#14151A" stroke-width="1.5" stroke-linecap="round"/></g></svg>';
    dot.addEventListener("click", () => {
      dot.insertAdjacentHTML("beforeend", svg);
      const c = dot.lastElementChild;
      c.style.setProperty("--dx", (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 35) + "%");
      setTimeout(() => c.remove(), 2000);
    });
  })();
  // highlight slideshows: a big pause/play in the middle. Mouse: shows on hover. Touch: tap the slide to pause/resume.
  function bigPause(root, small) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "big-pp";
    b.tabIndex = -1;
    b.setAttribute("aria-hidden", "true");
    b.innerHTML =
      small.querySelector(".i-pause").outerHTML + small.querySelector(".i-play").outerHTML;
    root.appendChild(b);
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)");
    let ft = 0;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      small.click();
    });
    root.addEventListener("click", (e) => {
      if (mouse.matches || e.target.closest('button,a,input,label,video[controls],[role="button"]'))
        return;
      small.click();
      b.classList.add("flash");
      clearTimeout(ft);
      ft = setTimeout(() => b.classList.remove("flash"), 900);
    });
  }
  // Kinderbuch showcase: the step list walks through story → own voice → picture, then starts over
  (function () {
    const root = document.getElementById("kbShow");
    if (!root) return;
    const scr = [...root.querySelectorAll(".kb-scr")],
      steps = [...root.querySelectorAll(".kb-step")],
      bars = [...document.getElementById("kbBars").children];
    const DUR = [6200, 5600, 5600],
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cur = -1,
      tm = 0,
      t0 = 0,
      left = 0,
      userPaused = false,
      inView = false,
      started = false;
    const running = () => started && !still && !userPaused && inView && !document.hidden;
    function go(i) {
      cur = i;
      [scr, steps].forEach((g) => g.forEach((el, k) => el.classList.remove("on")));
      root.classList.remove("k0", "k1", "k2");
      void root.offsetWidth;
      scr[i].classList.add("on");
      steps[i].classList.add("on");
      root.classList.add("k" + i);
      bars.forEach((b, k) => {
        b.classList.remove("on");
        b.classList.toggle("done", k < i);
        b.setAttribute("aria-current", k === i);
      });
      void root.offsetWidth;
      bars[i].style.setProperty("--d", DUR[i] + "ms");
      bars[i].classList.add("on");
      left = DUR[i];
      sync(true);
    }
    function sync(fresh) {
      clearTimeout(tm);
      if (running()) {
        root.classList.remove("paused");
        t0 = Date.now();
        tm = setTimeout(() => go((cur + 1) % scr.length), left);
      } else {
        if (!fresh && t0) left = Math.max(0, left - (Date.now() - t0));
        t0 = 0;
        root.classList.add("paused");
      }
    }
    function hold() {
      if (t0) {
        left = Math.max(0, left - (Date.now() - t0));
        t0 = 0;
      }
    }
    bars.forEach((b, k) =>
      b.addEventListener("click", () => {
        started = true;
        go(k);
      }),
    );
    bigPause(root, document.getElementById("kbPP"));
    document.getElementById("kbPP").addEventListener("click", () => {
      hold();
      userPaused = !userPaused;
      root.classList.toggle("paused-user", userPaused);
      sync();
    });
    document.addEventListener("visibilitychange", () => {
      hold();
      sync();
    });
    if (still) {
      started = true;
      go(0);
      return;
    }
    // every time the slideshow comes into view it starts again from the first slide
    new IntersectionObserver(
      (es) => {
        const e = es[es.length - 1];
        hold();
        inView = e.isIntersecting;
        if (inView) {
          started = true;
          go(0);
        } else sync();
      },
      { threshold: 0.3 },
    ).observe(root);
  })();
  // ChecklistPro showcase: intro → story → colours → trailer → co-pilot takes off, then slides back to the start
  (function () {
    const root = document.getElementById("cpShow");
    if (!root) return;
    const track = document.getElementById("cpTrack"),
      slides = [...track.children],
      bars = [...document.getElementById("cpBars").children];
    const vids = slides.map((s) => s.querySelector("video")),
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conf = document.getElementById("cpConf"),
      COL = ["#ffe14d", "#6df5b9", "#fff", "#ffc2c2", "#6db7ff"];
    for (let k = 0; k < 26; k++) {
      const c = document.createElement("i");
      c.style.cssText =
        "left:" +
        (Math.random() * 96).toFixed(1) +
        "%;background:" +
        COL[k % COL.length] +
        ";animation-delay:" +
        (2.45 + Math.random() * 0.5).toFixed(2) +
        "s;animation-duration:" +
        (1.8 + Math.random() * 0.8).toFixed(2) +
        "s";
      conf.appendChild(c);
    }
    const DUR = [5900, 0, 0, 0, 6700];
    let cur = -1,
      tm = 0,
      t0 = 0,
      left = 0,
      userPaused = false,
      inView = false,
      started = false;
    const vidMs = (v) => (isFinite(v.duration) && v.duration > 0 ? v.duration * 1000 : 15000);
    const running = () => started && !still && !userPaused && inView && !document.hidden;
    function go(i) {
      track.classList.toggle("back", cur === slides.length - 1 && i === 0);
      cur = i;
      track.style.transform = "translateX(" + -i * 100 + "%)";
      const prev = cur;
      slides.forEach((s, k) => {
        if (k !== prev) s.classList.remove("on");
        s.setAttribute("aria-hidden", k !== i);
        s.inert = k !== i;
      });
      clearTimeout(go.t);
      slides[i].classList.remove("on");
      if (prev >= 0 && prev !== i)
        go.t = setTimeout(() => {
          if (cur !== prev) slides[prev].classList.remove("on");
        }, 1200);
      void track.offsetWidth;
      slides[i].classList.add("on");
      root.classList.toggle("cp-on-vid", slides[i].classList.contains("cp-dark"));
      const v = vids[i],
        ms = v ? vidMs(v) : DUR[i];
      bars.forEach((b, k) => {
        b.classList.remove("on");
        b.classList.toggle("done", k < i);
        b.setAttribute("aria-current", k === i);
      });
      void root.offsetWidth;
      bars[i].style.setProperty("--d", ms + "ms");
      bars[i].classList.add("on");
      vids.forEach((x) => {
        if (x && x !== v) x.pause();
      });
      if (v) {
        try {
          v.currentTime = 0;
        } catch (e) {}
      }
      clearTimeout(tm);
      left = v ? ms + 1500 : ms;
      sync(true);
    }
    const next = () => go((cur + 1) % slides.length);
    function sync(fresh) {
      clearTimeout(tm);
      const v = vids[cur];
      if (running()) {
        root.classList.remove("paused");
        t0 = Date.now();
        tm = setTimeout(next, left);
        if (v) {
          const p = v.play();
          if (p && p.catch) p.catch(() => {});
        }
      } else {
        if (!fresh && t0) left = Math.max(0, left - (Date.now() - t0));
        t0 = 0;
        root.classList.add("paused");
        if (v && !v.paused) v.pause();
      }
    }
    function hold() {
      if (t0) {
        left = Math.max(0, left - (Date.now() - t0));
        t0 = 0;
      }
    }
    vids.forEach(
      (v, k) =>
        v &&
        v.addEventListener("ended", () => {
          if (cur === k && running()) next();
        }),
    );
    bars.forEach((b, k) =>
      b.addEventListener("click", () => {
        started = true;
        go(k);
      }),
    );
    bigPause(root, document.getElementById("cpPP"));
    document.getElementById("cpPP").addEventListener("click", () => {
      hold();
      userPaused = !userPaused;
      root.classList.toggle("paused-user", userPaused);
      sync();
    });
    document.addEventListener("visibilitychange", () => {
      hold();
      sync();
    });
    const meta = () =>
      vids.forEach((v) => {
        if (v) v.preload = "metadata";
      });
    if (still) {
      vids.forEach((v) => {
        if (v) v.controls = true;
      });
      meta();
      started = true;
      go(0);
      return;
    }
    // every time the slideshow comes into view it starts again from the first slide;
    // once it has fully left the screen it already jumps back, so the slide-back isn't seen
    new IntersectionObserver(
      (es) => {
        const e = es[es.length - 1];
        hold();
        inView = e.isIntersecting;
        if (inView) {
          if (!started) meta();
          started = true;
          go(0);
        } else sync();
      },
      { threshold: 0.3 },
    ).observe(root);
    new IntersectionObserver(
      (es) => {
        if (!es[es.length - 1].isIntersecting && started && cur !== 0) {
          track.style.transition = "none";
          go(0);
          void track.offsetWidth;
          track.style.transition = "";
        }
      },
      { threshold: 0 },
    ).observe(root);
  })();
  // field photos x geology: the ArcGIS Online web map in a dialog, SDK loaded on first open, starts on the Sverige bookmark
  (function () {
    const dlg = document.getElementById("gisDlg");
    if (!dlg) return;
    const view = document.getElementById("gisView"),
      trips = document.getElementById("gisTrips"),
      load = document.getElementById("gisLoad");
    const SDK = "https://js.arcgis.com/4.31/",
      WEBMAP = "1a563f33274041efbc0cc80272f0ae15";
    let started = false,
      mv = null;
    const addJs = (src) =>
      new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = ok;
        s.onerror = no;
        document.head.appendChild(s);
      });
    function go(b, btn, instant) {
      [...trips.children].forEach((x) => x.setAttribute("aria-pressed", x === btn));
      if (mv) mv.goTo(b.viewpoint, { duration: instant ? 0 : 1400 }).catch(() => {});
    }
    async function start() {
      started = true;
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = SDK + "esri/themes/light/main.css";
      document.head.appendChild(css);
      try {
        await addJs(SDK);
      } catch (e) {
        load.textContent = "ArcGIS ✕";
        return;
      }
      window.require(["esri/WebMap", "esri/views/MapView"], (WebMap, MapView) => {
        const map = new WebMap({ portalItem: { id: WEBMAP } });
        mv = new MapView({
          container: view,
          map,
          popup: {
            dockEnabled: true,
            dockOptions: {
              buttonEnabled: false,
              breakpoint: false,
              position: "top-right",
            },
          },
        });
        map.when(() => {
          // our own pop-up, independent of how the web map's pop-up is configured
          const photos = map.allLayers.find(
            (l) => l.type === "geojson" || /photo/i.test(l.title || ""),
          );
          const T = {
            title: "{course}",
            outFields: ["*"],
            content: [
              {
                type: "media",
                mediaInfos: [
                  {
                    type: "image",
                    value: { sourceURL: "{img_url}", linkURL: "{img_url}" },
                  },
                ],
              },
              {
                type: "expression",
                expressionInfo: {
                  returnType: "dictionary",
                  expression: `
              var f=$feature; var rock=[];
              if(!IsEmpty(f.geo_rock)) Push(rock,f.geo_rock);
              if(!IsEmpty(f.geo_age)) Push(rock,f.geo_age);
              var meta=[Replace(f.region,'Hesse ','Hessen '), Text(f.date,'D MMM Y')];
              if(!IsEmpty(f.alt_m)) Push(meta, Text(Round(f.alt_m),'#,###')+' m');
              var h='<p style="margin:0 0 4px"><b>'+Concatenate(rock,' · ')+'</b></p>';
              if(!IsEmpty(f.geo_unit)) h+='<p style="margin:0 0 4px">'+f.geo_unit+'</p>';
              h+='<p style="margin:0;font-size:12px;opacity:.75">'+Concatenate(meta,' · ')+'<br>'+f.geo_source+'</p>';
              return {type:'text',text:h};`,
                },
              },
            ],
          };
          // set it again once the layer has loaded, so the web map's own pop-up can't win the race
          if (photos) {
            photos.popupTemplate = T;
            photos.when(() => {
              photos.popupTemplate = T;
            });
          }
          const bms = map.bookmarks.toArray();
          bms.forEach((b) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = b.name.replace(/^Hesse$/, "Hessen");
            btn.addEventListener("click", () => go(b, btn));
            trips.appendChild(btn);
          });
          const i = Math.max(
            0,
            bms.findIndex((b) => /sverige/i.test(b.name)),
          );
          if (bms[i]) mv.when(() => go(bms[i], trips.children[i], true));
        });
        mv.when(() => load.remove());
      });
    }
    function open(e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      dlg.showModal();
      if (!started) start();
    }
    document.querySelectorAll("[data-gis]").forEach((a) => a.addEventListener("click", open));
    document.addEventListener("gis:open", () => {
      dlg.showModal();
      if (!started) start();
    });
    document.getElementById("gisClose").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });
  })();
  document.getElementById("fanBtn")?.addEventListener("click", () => openGallery("kb"));
  document.getElementById("mapBtn").addEventListener("click", () => openGallery("geo"));
  document.getElementById("lbPrev").addEventListener("click", () => show(cur - 1));
  document.getElementById("lbNext").addEventListener("click", () => show(cur + 1));
  document.getElementById("lbClose").addEventListener("click", () => lb.close());
  lb.addEventListener("click", (e) => {
    if (e.target === lb || e.target.classList.contains("lb-stage")) lb.close();
  });
  lb.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(cur + 1);
    if (e.key === "ArrowLeft") show(cur - 1);
  });
  let tx = null;
  lb.addEventListener(
    "touchstart",
    (e) => {
      tx = e.touches[0].clientX;
    },
    { passive: true },
  );
  lb.addEventListener("touchend", (e) => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
    tx = null;
  });
  const form = document.getElementById("cform"),
    fst = document.getElementById("fstatus");
  const T = {
    de: {
      req: "Bitte fülle Name, eine gültige E-Mail und deine Nachricht aus.",
      sending: "Wird gesendet…",
      ok: "Danke! Deine Nachricht ist angekommen – ich melde mich bald.",
      bad: "Das hat leider nicht geklappt. Schreib mir gern direkt an mateus@morgado.tech.",
    },
    en: {
      req: "Please fill in your name, a valid email and your message.",
      sending: "Sending…",
      ok: "Thanks! Your message has arrived – I will get back to you soon.",
      bad: "Something went wrong. Feel free to email me directly at mateus@morgado.tech.",
    },
  };
  form.addEventListener("submit", (e) => {
    let okAll = true;
    ["name", "email", "message"].forEach((n) => {
      const el = form.elements[n];
      const v = el.value.trim();
      const good = v && (n !== "email" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
      el.closest(".fld").classList.toggle("err", !good);
      if (!good) okAll = false;
    });
    if (!okAll) {
      e.preventDefault();
      fst.className = "fstatus bad";
      fst.textContent = T[lang].req;
      return;
    }
    const b = form.elements.betreff.value.trim();
    form.elements._subject.value =
      "Portfolio: " + (b || "Neue Nachricht von " + form.elements.name.value.trim());
    if (!/vercel\.app$/.test(location.hostname) && !/^mateus/.test(location.hostname)) {
      form.elements._next.value = location.href.split("?")[0].split("#")[0] + "?gesendet=1#kontakt";
    }
    const btn = form.querySelector(".send");
    btn.disabled = true;
    fst.className = "fstatus";
    fst.textContent = T[lang].sending;
  });
  window.addEventListener("pageshow", () => {
    form.querySelector(".send").disabled = false;
    if (fst.textContent === T[lang].sending) fst.textContent = "";
  });
  if (new URLSearchParams(location.search).get("gesendet") === "1") {
    fst.className = "fstatus ok";
    fst.textContent = T[lang].ok;
    setTimeout(() => document.getElementById("kontakt").scrollIntoView(), 50);
    history.replaceState(null, "", location.pathname + "#kontakt");
  }
  document.getElementById("yr").textContent = new Date().getFullYear();
})();

/* anchor links: keep section titles clear of the fixed header. Measures the header, scrolls with that offset,
   and corrects once more after the smooth scroll ends (lazy images/videos above can shift the layout meanwhile). */
(function () {
  const R = document.documentElement,
    H = () => document.querySelector(".header");
  const setHdr = () => {
    const h = H();
    if (h) R.style.setProperty("--hdr", h.offsetHeight + "px");
  };
  const set = () => {
    setHdr();
    const f = document.querySelector("footer");
    if (f) R.style.setProperty("--foot", f.offsetHeight + "px");
  };
  setHdr();
  addEventListener("resize", set, { passive: true });
  addEventListener("load", set);
  const off = () => (H() ? H().offsetHeight : 72) + 20;
  const go = (el, smooth) =>
    scrollTo({
      top: Math.max(0, el.getBoundingClientRect().top + scrollY - off()),
      behavior: smooth ? "smooth" : "auto",
    });
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    history.pushState(null, "", "#" + id);
    go(el, true);
    let t;
    const fix = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        removeEventListener("scroll", fix);
        if (Math.abs(el.getBoundingClientRect().top - off()) > 4) go(el, false);
      }, 160);
    };
    addEventListener("scroll", fix, { passive: true });
    fix();
  });
  if (location.hash) {
    const el = document.getElementById(location.hash.slice(1));
    if (el) addEventListener("load", () => setTimeout(() => go(el, false), 60));
  }
})();

/* Project media top = x-height of the project title (desktop, side by side) */
(() => {
  const sec = document.getElementById("projekte");
  if (!sec) return;
  const arts = [...sec.querySelectorAll(".project")];
  let started = false;
  const fit = () => {
    const ys = arts.map((a) => {
      const col = a.firstElementChild,
        pr = a.querySelector(".xh-probe");
      return col && pr
        ? Math.max(0, Math.round(pr.getBoundingClientRect().top - col.getBoundingClientRect().top))
        : null;
    });
    arts.forEach((a, i) => {
      if (ys[i] !== null) a.style.setProperty("--xh-top", ys[i] + "px");
    });
  };
  const init = () => {
    if (started) return;
    started = true;
    arts.forEach((a) => {
      const h = a.querySelector("h3");
      if (!h || h.querySelector(".xh-probe")) return;
      const s = document.createElement("span");
      s.className = "xh-probe";
      s.setAttribute("aria-hidden", "true");
      h.prepend(s);
    });
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => requestAnimationFrame(fit));
      arts.forEach((a) => ro.observe(a.firstElementChild));
    }
    addEventListener("resize", fit, { passive: true });
  };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          io.disconnect();
          init();
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(sec);
  } else init();
})();
