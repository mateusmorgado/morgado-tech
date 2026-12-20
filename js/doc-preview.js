/* Hover previews for certificate and document links (2026-12-08).
   Mouse / trackpad only: on touch devices links keep opening as before.
   A link gets a preview when its href matches a key in DOCS, or when it
   carries data-preview="<key>". */
(() => {
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const P = "assets/previews/";
  const pdf = { de: "PDF · Klicken zum Öffnen", en: "PDF · click to open" };
  const open = {
    de: "Diagramm · Klicken zum Öffnen",
    en: "Diagram · click to open",
  };
  const DOCS = {
    az900: {
      match: "learn.microsoft.com/en-us/users/mateusmorgado/credentials/",
      card: "az900",
      t: { de: "Microsoft Azure AZ-900", en: "Microsoft Azure AZ-900" },
      m: {
        de: "Verifiziert auf Microsoft Learn",
        en: "Verified on Microsoft Learn",
      },
      ok: true,
    },

    // Projects (2026-12-08): promo sites, apps, code, infrastructure, map.
    ntSite: {
      match: "//nexttram.morgado.tech",
      img: "nt-site.webp",
      r: 600 / 375,
      t: { de: "nextTram · Website", en: "nextTram · website" },
      m: { de: "nexttram.morgado.tech", en: "nexttram.morgado.tech" },
    },
    ntApp: {
      match: "//app.nexttram.morgado.tech",
      img: "nt-app.webp",
      r: 380 / 773,
      phone: true,
      t: { de: "nextTram · App", en: "nextTram · app" },
      m: { de: "app.nexttram.morgado.tech", en: "app.nexttram.morgado.tech" },
    },
    clSite: {
      match: "//checklist.morgado.tech",
      img: "cl-site.webp",
      r: 600 / 375,
      t: { de: "ChecklistPro · Website", en: "ChecklistPro · website" },
      m: { de: "checklist.morgado.tech", en: "checklist.morgado.tech" },
    },
    clApp: {
      match: "//app.checklist.morgado.tech",
      img: "cl-app.webp",
      r: 380 / 760,
      phone: true,
      t: { de: "ChecklistPro · App", en: "ChecklistPro · app" },
      m: { de: "app.checklist.morgado.tech", en: "app.checklist.morgado.tech" },
    },
    kbSite: {
      match: "//kinderbuch.morgado.tech",
      img: "kb-site.webp",
      r: 600 / 519,
      t: { de: "Kinderbuch · App", en: "Kinderbuch · app" },
      m: { de: "kinderbuch.morgado.tech", en: "kinderbuch.morgado.tech" },
    },
    gisMap: {
      match: "arcgis.com/apps/mapviewer",
      img: "gis-map.webp",
      r: 600 / 480,
      t: { de: "Interaktive Karte", en: "Interactive map" },
      m: { de: "ArcGIS Online", en: "ArcGIS Online" },
    },
    ghProfile: { profile: true },
    ghNt: { match: "github.com/mateusmorgado/next-tram", gh: "next-tram" },
    ghCl: {
      match: "github.com/mateusmorgado/checklist-app",
      gh: "checklist-app",
    },
    ghKb: {
      match: "github.com/mateusmorgado/Kinderbuch-KI",
      gh: "Kinderbuch-KI",
    },
    ghGeo: {
      match: "github.com/mateusmorgado/geo-photo-map",
      gh: "geo-photo-map",
    },
    "infra-nt": {
      img: "infra-nt-{L}.webp",
      r: 600 / 385,
      t: { de: "Infrastruktur nextTram", en: "nextTram infrastructure" },
      m: open,
    },
    "infra-cl": {
      img: "infra-cl-{L}.webp",
      r: 600 / 357,
      t: {
        de: "Infrastruktur ChecklistPro",
        en: "ChecklistPro infrastructure",
      },
      m: open,
    },
    "infra-kb": {
      img: "infra-kb-{L}.webp",
      r: 600 / 401,
      t: { de: "Infrastruktur Kinderbuch", en: "Kinderbuch infrastructure" },
      m: open,
    },
    "infra-geo": {
      img: "infra-geo-{L}.webp",
      r: 600 / 379,
      t: {
        de: "Infrastruktur Feldfotos-Karte",
        en: "Field photo map infrastructure",
      },
      m: open,
    },
  };

  // Repo cards: summary of each repository (README line, top-level files, language share by file size).
  const LC = {
    TypeScript: "#3178C6",
    Kotlin: "#A97BFF",
    CSS: "#663399",
    HTML: "#E34C26",
    JavaScript: "#F1E05A",
    Python: "#3572A5",
    Shell: "#89E051",
  };
  const REPOS = {
    "next-tram": {
      d: "“When is the next tram?” answered with zero friction: which stop, which tram, when to leave.",
      f: ["alexa/", "android/", "api/", "public/", "src/", "mcp-server.mjs"],
      l: [
        ["TypeScript", 64.6],
        ["Kotlin", 21.8],
        ["CSS", 9.6],
        ["HTML", 4],
      ],
    },
    "checklist-app": {
      d: "A minimal checklist prompt app. Plain React in a single index.html, no build step.",
      f: ["api/", "icons/", "index.html", "sw.js", "manifest.webmanifest"],
      l: [
        ["HTML", 94],
        ["JavaScript", 6],
      ],
    },
    "Kinderbuch-KI": {
      d: "One sentence in, an illustrated children\u2019s story out, read aloud, even in your own voice.",
      f: ["Backend/", "Frontend/", "docs/", "Dokumentation/", "sonar-project.properties"],
      l: [
        ["JavaScript", 98.5],
        ["CSS", 1.5],
      ],
    },
    "geo-photo-map": {
      d: "My geology field-course photos on a map, each one with the rock it was taken on.",
      f: ["docs/", "build.py", "courses.json", "terms_de_en.json", "requirements.txt"],
      l: [["Python", 100]],
    },
  };
  const GH =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';
  const DIR =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.22.78 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75z"/></svg>';
  const FILE =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 1.75C2 .78 2.78 0 3.75 0h6.59c.46 0 .91.18 1.24.51l2.91 2.91c.33.33.51.78.51 1.24v9.59A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .14.11.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5z"/></svg>';
  const repoCard = (name) => {
    const r = REPOS[name];
    return `<div class="dp-gh"><div class="dp-gh-h">${GH}<span>mateusmorgado / <b>${esc(name)}</b></span><em>Public</em></div>
      <p>${esc(r.d)}</p>
      <ul>${r.f.map((f) => `<li>${f.endsWith("/") ? DIR : FILE}${esc(f.replace(/\/$/, ""))}</li>`).join("")}</ul>
      <div class="dp-gh-bar">${r.l.map(([n, v]) => `<i style="flex:${v};background:${LC[n]}"></i>`).join("")}</div>
      <div class="dp-gh-l">${r.l.map(([n, v]) => `<span><i style="background:${LC[n]}"></i>${n} <small>${Math.round(v)}%</small></span>`).join("")}</div></div>`;
  };

  // GitHub profile card (2026-12-10): a small copy of github.com/mateusmorgado, filled from /api/gh-profile
  // and the contribution data of /api/github. Shows the fallback below until the live data has arrived.
  const PROFILE_RE = /^https:\/\/github\.com\/mateusmorgado\/?$/i;
  let prof = {
    login: "mateusmorgado",
    name: "Mateus Morgado",
    avatar: "https://avatars.githubusercontent.com/u/45144699?v=4",
    bio: null,
    location: null,
    followers: null,
    following: null,
    repos: null,
    pinned: null,
  };
  let profDays = null,
    profLoading = false;
  const loadProfile = () => {
    if (profLoading) return;
    profLoading = true;
    const j = (u) =>
      fetch(u)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    j("/api/gh-profile").then((d) => {
      if (!d) return;
      prof = {
        ...prof,
        ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)),
      };
      if (prof.avatar) new Image().src = prof.avatar;
      refreshProfile();
    });
    j("/api/github").then((d) => {
      if (d && d.days && d.days.length) {
        profDays = d;
        refreshProfile();
      }
    });
  };
  const profFallback = () =>
    Object.keys(REPOS).map((n) => ({
      name: n,
      desc: REPOS[n].d,
      lang: REPOS[n].l[0][0],
      stars: 0,
    }));
  const REPO_ICO =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.71 1.71.75.75 0 0 1-1.07 1.05A2.5 2.5 0 0 1 2 11.5zm10.5-1h-8a1 1 0 0 0-1 1v6.71A2.5 2.5 0 0 1 4.5 9h8zM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.09a.25.25 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2z"/></svg>';
  const PPL =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M2 5.5a3.5 3.5 0 1 1 5.9 2.54 5 5 0 0 1 2.86 4.36.75.75 0 1 1-1.5.06 3.5 3.5 0 0 0-7 0 .75.75 0 0 1-1.5-.06 5 5 0 0 1 2.87-4.36A3.5 3.5 0 0 1 2 5.5M11 4a3.5 3.5 0 0 1 1.84 6.48 5 5 0 0 1 2.65 4.08.75.75 0 0 1-1.5.13 3.5 3.5 0 0 0-2.78-3.07.75.75 0 0 1-.6-.73v-.35a.75.75 0 0 1 .4-.66A2 2 0 0 0 11 5.5a.75.75 0 0 1 0-1.5M5.5 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4"/></svg>';
  const PIN =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="m12.6 11.5-3.55 3.86a1.43 1.43 0 0 1-2.1 0L3.4 11.5a6 6 0 1 1 9.2 0M8 13.9l3.47-3.77a4.5 4.5 0 1 0-6.94 0zM8 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4"/></svg>';
  const STAR =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 .25a.75.75 0 0 1 .67.42l1.88 3.8 4.2.61a.75.75 0 0 1 .41 1.28l-3.04 2.96.72 4.18a.75.75 0 0 1-1.09.79L8 12.32l-3.75 1.97a.75.75 0 0 1-1.09-.79l.72-4.18L.84 6.36a.75.75 0 0 1 .41-1.28l4.2-.61L7.33.67A.75.75 0 0 1 8 .25"/></svg>';
  const fmtN = (n, l) => new Intl.NumberFormat(l).format(n);
  const profileCard = () => {
    const p = prof;
    const meta = [];
    if (p.followers != null)
      meta.push(
        `<span>${PPL}<b>${p.followers}</b> ${both({ de: "Follower", en: p.followers === 1 ? "follower" : "followers" })} · <b>${p.following ?? 0}</b> ${both({ de: "folge ich", en: "following" })}</span>`,
      );
    if (p.location) meta.push(`<span>${PIN}${esc(p.location)}</span>`);
    const pins = (p.pinned && p.pinned.length ? p.pinned : profFallback())
      .slice(0, 4)
      .map(
        (r) => `<li><span class="dp-ghp-rn">${REPO_ICO}<b>${esc(r.name)}</b><em>Public</em></span>
      <small>${esc(r.desc || "")}</small>
      <span class="dp-ghp-rm">${r.lang ? `<span><i style="background:${r.color || LC[r.lang] || "var(--faint)"}"></i>${esc(r.lang)}</span>` : ""}${r.stars ? `<span>${STAR}${r.stars}</span>` : ""}</span></li>`,
      )
      .join("");
    let heat = "";
    if (profDays) {
      // last 26 weeks, starting on a Sunday like the profile page
      const all = profDays.days,
        wd = new Date(all[all.length - 1][0] + "T00:00:00Z").getUTCDay();
      const days = all.slice(-(7 * 25 + wd + 1));
      const pad = new Date(days[0][0] + "T00:00:00Z").getUTCDay();
      const total = profDays.total;
      heat = `<div class="dp-ghp-heat"><div class="dp-ghp-k">${both({ de: `${fmtN(total, "de-DE")} Beiträge im letzten Jahr`, en: `${fmtN(total, "en-US")} contributions in the last year` })}</div>
        <div class="dp-ghp-grid">${'<i style="visibility:hidden"></i>'.repeat(pad)}${days.map((d) => `<i data-l="${d[2]}"></i>`).join("")}</div></div>`;
    }
    return `<div class="dp-ghp">
      <div class="dp-ghp-bar">${GH}<span>github.com/<b>${esc(p.login)}</b></span></div>
      <div class="dp-ghp-top"><img class="dp-ghp-av" src="${esc(p.avatar)}" alt="" decoding="async" onload="this.classList.add('ok')">
        <div><b class="dp-ghp-n">${esc(p.name || p.login)}</b><span class="dp-ghp-l">${esc(p.login)}</span></div></div>
      ${p.bio ? `<p class="dp-ghp-bio">${esc(p.bio)}</p>` : ""}
      ${meta.length ? `<div class="dp-ghp-meta">${meta.join("")}</div>` : ""}
      <div class="dp-ghp-k">${both({ de: "Angepinnt", en: "Pinned" })}${p.repos != null ? `<span>${p.repos} ${both({ de: "öffentliche Repos", en: "public repos" })}</span>` : ""}</div>
      <ul class="dp-ghp-pins">${pins}</ul>
      ${heat}
    </div>`;
  };

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const both = (o) => `<span lang="de">${esc(o.de)}</span><span lang="en">${esc(o.en)}</span>`;
  const AZ =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#0078D4" d="M10.2 3.5h5.1L9.6 20.5H4.3a.8.8 0 0 1-.75-1.06L8.9 4.06a.8.8 0 0 1 .75-.56z"/><path fill="#1490DF" d="M17.6 15.2H9.5a.37.37 0 0 0-.25.64l5.2 4.66h4.6z"/><path fill="#28A8EA" d="M15.3 3.5h-5.1L14.6 16l5.1 4.5h4.1z" opacity=".85"/></svg>';
  const CARDS = {
    az900: `<div class="dp-card">${AZ}<div class="dp-card-k">Microsoft Certified</div>
      <div class="dp-card-t">Azure Fundamentals</div><div class="dp-card-code">AZ-900</div>
      <div class="dp-card-n">Mateus Morgado</div>
      <div class="dp-card-id">Credential ID D47CEE3D778634BD</div></div>`,
  };

  const SEL = "a[href], button[data-infra]";
  const keyFor = (a) => {
    if (a.dataset.preview && DOCS[a.dataset.preview]) return a.dataset.preview;
    if (PROFILE_RE.test(a.getAttribute("href") || "")) return "ghProfile";
    if (a.matches(".nt-slide, .p-visual")) return null; // media cards already show the thing itself
    if (a.dataset.infra)
      return DOCS["infra-" + a.dataset.infra] ? "infra-" + a.dataset.infra : null;
    const h = a.getAttribute("href") || "";
    for (const k in DOCS) if (DOCS[k].match && h.includes(DOCS[k].match)) return k;
    return null;
  };

  let pop, cur, showT, hideT;
  const build = () => {
    pop = document.createElement("div");
    pop.className = "doc-preview";
    pop.setAttribute("aria-hidden", "true");
    document.body.appendChild(pop);
  };

  const place = (a) => {
    const r = a.getBoundingClientRect();
    const w = pop.offsetWidth,
      h = pop.offsetHeight,
      m = 12,
      gap = 12;
    const vw = document.documentElement.clientWidth,
      vh = window.innerHeight;
    let x = Math.min(Math.max(r.left + r.width / 2 - w / 2, m), vw - w - m);
    let above = r.top - gap - h >= m;
    if (!above && r.bottom + gap + h > vh - m) above = r.top > vh - r.bottom;
    const y = above ? r.top - gap - h : r.bottom + gap;
    pop.style.left = x + "px";
    pop.style.top = Math.max(m, y) + "px";
    pop.dataset.side = above ? "top" : "bottom";
    pop.style.transformOrigin = `${Math.round(r.left + r.width / 2 - x)}px ${above ? "100%" : "0"}`;
  };

  const show = (a, k) => {
    const d = DOCS[k];
    if (!pop) build();
    cur = a;
    const portrait = d.r && d.r < 1;
    pop.classList.toggle("is-portrait", !!portrait && !d.phone);
    pop.classList.toggle("is-phone", !!d.phone);
    pop.classList.toggle("is-card", !!(d.card || d.gh));
    pop.classList.toggle("is-gh", !!d.gh);
    pop.classList.toggle("is-ghp", !!d.profile);
    a._gh = !!d.profile;
    if (d.profile) {
      fillProfile();
      return reveal(a);
    }
    if (d.gh) {
      pop.innerHTML = repoCard(d.gh);
      return reveal(a);
    }
    const src = imgSrc(d);
    const media = d.card
      ? CARDS[d.card]
      : `<div class="dp-img" style="aspect-ratio:${d.r}"><img src="${src}" alt="" decoding="async" onload="this.classList.add('ok')"></div>`;
    pop.innerHTML = `${media}<div class="dp-cap"><b>${both(d.t)}</b><small>${d.ok ? "<i>✓</i>" : ""}${both(d.m)}</small></div>`;
    const im = pop.querySelector(".dp-img img");
    if (im && im.complete) im.classList.add("ok");
    reveal(a);
  };
  const imgSrc = (d) =>
    P + d.img.replace("{L}", document.documentElement.dataset.lang === "en" ? "en" : "de");
  const fillProfile = () => {
    pop.innerHTML = profileCard();
    const im = pop.querySelector(".dp-ghp-av");
    if (im && im.complete) im.classList.add("ok");
  };
  // Live data arrived while the card is open: swap the content in place, no re-entrance animation.
  const refreshProfile = () => {
    if (pop && cur && cur._gh && pop.classList.contains("is-ghp")) {
      fillProfile();
      place(cur);
    }
  };
  const reveal = (a) => {
    pop.classList.remove("is-on");
    place(a);
    void pop.offsetWidth;
    pop.classList.add("is-on");
  };

  const hide = () => {
    cur = null;
    if (pop) pop.classList.remove("is-on");
  };

  const enter = (e) => {
    if (!fine.matches) return;
    const a = e.target.closest && e.target.closest(SEL);
    if (!a) return;
    const k = keyFor(a);
    if (!k) return;
    clearTimeout(hideT);
    if (a === cur) return;
    clearTimeout(showT);
    if (DOCS[k].img) new Image().src = imgSrc(DOCS[k]);
    if (DOCS[k].profile) loadProfile();
    showT = setTimeout(() => show(a, k), cur ? 0 : reduce.matches ? 0 : 120);
  };
  const leave = (e) => {
    const a = e.target.closest && e.target.closest(SEL);
    if (!a || (e.relatedTarget && a.contains(e.relatedTarget))) return;
    clearTimeout(showT);
    hideT = setTimeout(hide, 60);
  };

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "mouse" || e.pointerType === "pen") enter(e);
  });
  document.addEventListener("pointerout", leave);
  document.addEventListener("focusin", (e) => {
    if (!fine.matches || !e.target.matches || !e.target.matches(":focus-visible")) return;
    const k = e.target.matches(SEL) && keyFor(e.target);
    if (k) {
      clearTimeout(hideT);
      show(e.target, k);
    }
  });
  document.addEventListener("focusout", () => {
    clearTimeout(showT);
    hide();
  });
  // Follow the link while the page scrolls (smooth scrolling, reveal effects); hide once it leaves the screen.
  let raf = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (!cur || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!cur) return;
        const r = cur.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) hide();
        else place(cur);
      });
    },
    { passive: true },
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
  document.addEventListener(
    "click",
    () => {
      clearTimeout(showT);
      hide();
    },
    true,
  );

  // Warm the cache once the pointer is fine, so the first hover shows a picture, not a blank box.
  const warm = () => {
    if (!fine.matches) return;
    if (document.querySelector('a[href^="https://github.com/mateusmorgado"]')) loadProfile();
    const seen = new Set();
    for (const k in DOCS)
      if (DOCS[k].m === pdf && DOCS[k].img && !seen.has(DOCS[k].img)) {
        seen.add(DOCS[k].img);
        new Image().src = P + DOCS[k].img;
      }
  };
  if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 4000 });
  else setTimeout(warm, 2500);
})();
