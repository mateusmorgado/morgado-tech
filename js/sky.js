// Living night sky for the hero and the contact section: stars are born one by one (3 at first, then
// more over time), the whole sky (canvas stars + the section's SVG constellations) turns very slowly
// around a pole above the top left like the night sky seen from Earth, and in the contact section faint
// meteors in the hero's style cross now and then (the hero keeps its own CSS meteors).
// Runs only while the section is on screen; reduced motion = a still sky with no meteors.
function sky(sec, o) {
  if (!sec) return;
  const cv = document.createElement("canvas");
  cv.className = "sky-cv";
  cv.setAttribute("aria-hidden", "true");
  const after = o.after && sec.querySelector(o.after);
  sec.insertBefore(cv, after ? after.nextSibling : sec.firstChild);
  const svgs = [...sec.querySelectorAll(o.svgs)];
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const RATE = (-0.06 * Math.PI) / 180; // rad per second of visible time (counter-clockwise, like facing north)
  let W = 0,
    H = 0,
    dpr = 1,
    px = 0,
    py = 0,
    cap = 80,
    ang = 0,
    stars = [],
    meteors = [],
    nextStar = 0,
    nextMeteor = 0,
    t = 0,
    last = 0,
    raf = 0,
    onScreen = false;

  // one soft glow sprite, scaled per star
  const spr = document.createElement("canvas");
  spr.width = spr.height = 32;
  {
    const g = spr.getContext("2d"),
      r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, "rgba(255,244,230,1)");
    r.addColorStop(0.18, "rgba(255,236,214,.85)");
    r.addColorStop(0.45, "rgba(255,226,196,.18)");
    r.addColorStop(1, "rgba(255,226,196,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 32, 32);
  }

  function size() {
    const r = sec.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    px = W * 0.12;
    py = -H * 0.35;
    cap = Math.round((W < 700 ? 40 : 85) * (o.capK || 1));
    svgs.forEach((v) => {
      const sr = sec.getBoundingClientRect(),
        z = v.style.transform;
      v.style.transform = "none";
      const b = v.getBoundingClientRect();
      v.style.transform = z;
      v.style.transformOrigin = px - (b.left - sr.left) + "px " + (py - (b.top - sr.top)) + "px";
    });
  }

  // stars live in sky coordinates (polar around the pole); a new one is placed where the screen is now
  function born(at, x, y) {
    if (x == null) {
      x = Math.random() * W;
      y = Math.random() * H * 0.92;
    }
    const dx = x - px,
      dy = y - py,
      m = Math.random();
    stars.push({
      r: Math.hypot(dx, dy),
      a: Math.atan2(dy, dx) - ang,
      at,
      s:
        m > 0.93
          ? 1.5 + Math.random() * 0.6
          : m > 0.7
            ? 1.05 + Math.random() * 0.35
            : 0.6 + Math.random() * 0.4,
      tw: 1.2 + Math.random() * 2.2,
      ph: Math.random() * 6.3,
      cool: Math.random() < 0.22,
    });
  }

  function meteor() {
    const dir = Math.random() < 0.65 ? 1 : -1,
      a = ((18 + Math.random() * 30) * Math.PI) / 180,
      len = Math.min(W * 0.45, 200 + Math.random() * 260);
    const x0 = dir > 0 ? Math.random() * W * 0.6 : W * 0.4 + Math.random() * W * 0.6,
      y0 = Math.random() * H * 0.45;
    meteors.push({
      x: x0,
      y: y0,
      c: Math.cos(a) * dir,
      s: Math.sin(a),
      len,
      at: t,
      dur: 1.1 + Math.random() * 0.7,
    });
  }

  function pos(st) {
    const a = st.a + ang;
    return [px + Math.cos(a) * st.r, py + Math.sin(a) * st.r];
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const day = document.documentElement.dataset.theme !== "dark",
      k = day ? 0.85 : 1;
    let vis = 0;
    for (let i = stars.length - 1; i >= 0; i--) {
      const st = stars[i],
        [x, y] = pos(st);
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) {
        if (t - st.at > 5) stars.splice(i, 1);
        continue;
      }
      vis++;
      const age = t - st.at;
      if (age < 0) continue;
      // birth: swells in with a short flare, then settles into a gentle twinkle
      const b = Math.min(1, age / 1.6),
        ease = 1 - Math.pow(1 - b, 3),
        flare = age < 2.2 ? Math.sin(Math.min(1, age / 2.2) * Math.PI) * 0.9 : 0;
      const tw = 0.72 + 0.28 * Math.sin(t * st.tw + st.ph);
      const al = Math.min(1, (ease * tw + flare * 0.6) * k),
        d = st.s * (ease + flare * 0.8) * 8;
      ctx.globalAlpha = al * (st.cool ? 0.85 : 1);
      ctx.drawImage(spr, x - d / 2, y - d / 2, d, d);
      if (flare > 0.05) {
        const L = st.s * (4 + 10 * flare);
        ctx.globalAlpha = flare * 0.55 * k;
        ctx.strokeStyle = "rgba(255,240,222,1)";
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x - L, y);
        ctx.lineTo(x + L, y);
        ctx.moveTo(x, y - L);
        ctx.lineTo(x, y + L);
        ctx.stroke();
      }
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i],
        p = (t - m.at) / m.dur;
      if (p >= 1) {
        meteors.splice(i, 1);
        continue;
      }
      // same look as the hero meteors: 110 px fading streak, quick to full, burns out along the way
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
        head = e * m.len,
        tail = 110 * (0.4 + 0.6 * e);
      const hx = m.x + m.c * head,
        hy = m.y + m.s * head,
        tx = hx - m.c * tail,
        ty = hy - m.s * tail;
      const g = ctx.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, "rgba(255,240,222,0)");
      g.addColorStop(1, "rgba(255,240,222,.5)");
      ctx.globalAlpha = (p < 0.12 ? p / 0.12 : 1 - (p - 0.12) / 0.88) * 0.75 * k;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    svgs.forEach((v) => (v.style.transform = "rotate(" + ang + "rad)"));
    return vis;
  }

  function frame(now) {
    raf = 0;
    if (!onScreen || document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    t += dt;
    ang += RATE * dt;
    const vis = draw();
    if (t >= nextStar) {
      if (vis < cap) born(t);
      nextStar = t + (vis < 12 ? 1.3 : 2) + Math.random() * 2;
    }
    if (o.meteors && t >= nextMeteor) {
      meteor();
      nextMeteor = t + 5 + Math.random() * 9;
    }
    raf = requestAnimationFrame(frame);
  }
  function go() {
    if (!raf && onScreen && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  size();
  if (still) {
    // a still sky: a calm, fixed set of stars that are already there
    const seed = [
      [0.08, 0.22],
      [0.31, 0.12],
      [0.55, 0.3],
      [0.72, 0.16],
      [0.9, 0.4],
      [0.18, 0.62],
      [0.44, 0.78],
      [0.83, 0.72],
      [0.64, 0.55],
      [0.26, 0.42],
      [0.95, 0.1],
      [0.05, 0.85],
    ];
    const paint = () => {
      stars = [];
      seed.forEach(([x, y]) => born(-9, x * W, y * H));
      t = 0;
      draw();
    };
    paint();
    addEventListener("resize", () => {
      size();
      paint();
    });
    return;
  }

  // three stars to begin with, then more appear over time
  o.first.forEach(([x, y], i) => born(0.3 + i * 1.1, x * W, y * H));
  nextStar = 4;
  nextMeteor = 2.5;
  addEventListener("resize", () => {
    const w = W,
      h = H;
    size();
    if (Math.abs(w - W) > 2 || Math.abs(h - H) > 2) draw();
  });
  // the hero waits until its intro film has landed on the page
  const start = () => {
    new IntersectionObserver(
      (es) => {
        onScreen = es[0].isIntersecting;
        go();
      },
      { rootMargin: "80px" },
    ).observe(sec);
    document.addEventListener("visibilitychange", go);
  };
  const R = document.documentElement;
  if (o.afterIntro && R.classList.contains("hero-intro")) {
    const mo = new MutationObserver(() => {
      if (!R.classList.contains("hero-intro")) {
        mo.disconnect();
        size();
        start();
      }
    });
    mo.observe(R, { attributes: true, attributeFilter: ["class"] });
  } else start();
}
sky(document.querySelector(".hero"), {
  svgs: ".hero-stars,.hero-crux",
  after: ".hero-espresso",
  first: [
    [0.62, 0.16],
    [0.9, 0.5],
    [0.4, 0.07],
  ],
  afterIntro: true,
  capK: 0.8,
});
sky(document.querySelector("section.contact"), {
  svgs: ".contact-stars",
  meteors: true,
  first: [
    [0.2, 0.24],
    [0.58, 0.14],
    [0.86, 0.46],
  ],
});
