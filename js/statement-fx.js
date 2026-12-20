/* Statement section ("Support. GIS. Cloud. Code. Design.") — always the dark night look, in both themes.
   The highlighted word cycles and the background becomes a small scene for it:
   Support = a WebGL field of ~62 000 points (phones ~23 000) with rolling waves and a "ping" ring, filmed by a moving
             camera (orbit + crane down + dolly in + roll, alternating direction every cycle, pointer parallax on desktop).
   GIS     = a contour map seen straight from above (it looks 2D) that tilts away while the contour lines rise to
             their real elevation: a 3D terrain of hypsometric contours, hidden lines removed with a depth-only mesh.
   Cloud   = from high above, a cumulus layer shows as nested outlines; the clouds inflate into 3D (stacked slices,
             warm tops, cool bases) and slowly change shape while the camera swings down past them to a ground view
             looking up, panning across the sky.
   Code    = an editor types the very code that builds the scene (and scrolls), while dot-lattice towers are "printed"
             floor by floor out of the street grid, seen from a bird's-eye camera.
   Design  = a design-tool film (the longest word): the pen draws a bézier on a dotted artboard, a second path joins,
             grainy colour blobs bloom, the curve is selected and a handle dragged (smart guides, gradient editor),
             and glass and clay shapes form on top. The word "Design." itself runs through four typefaces
             (Josefin Sans → Archivo Black → Instrument Serif italic → Space Mono) while its peach glow travels across it in an arc.
   Two canvases: WebGL for the 3D scenes (every frame, so camera moves are smooth) and 2D for Design, the editor and
   all labels (~30 fps). Without WebGL the old 2D versions are used. Starts only on screen, pauses off screen / in
   background tabs; prefers-reduced-motion draws one still frame and creates no WebGL context. */
(function () {
  const sec = document.querySelector(".statement");
  if (!sec) return;
  const h2 = sec.querySelector("h2"),
    spans = [...h2.querySelectorAll("[data-w]")];
  if (spans.length !== 5) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = document.createElement("canvas");
  cv.className = "st-fx";
  cv.setAttribute("aria-hidden", "true");
  sec.prepend(cv);
  const ctx = cv.getContext("2d");
  const SPEED = 1.3; // the whole film runs this much faster than its time units (1 unit ≈ 0.77 s)
  /* how long each word stays (time units): Support, GIS, Cloud, Code, Design. A new word fades in over MORPH. */
  const DUR = [1.8, 2.6, 3.8, 3.4, 5],
    MORPH = 0.7,
    START = [0],
    TAU = Math.PI * 2;
  for (let i = 1; i < 5; i++) START[i] = START[i - 1] + DUR[i - 1];
  const CYC = START[4] + DUR[4];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const smooth = (a, b, x) => {
    x = clamp((x - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  function timing(t) {
    const c = ((t % CYC) + CYC) % CYC;
    let i = 4;
    while (c < START[i]) i--;
    return {
      i,
      prev: (i + 4) % 5,
      k: ease(clamp((c - START[i]) / MORPH)),
      c,
      t,
    };
  }
  const weight = (w, tm) => (tm.i === w ? tm.k : 0) + (tm.prev === w ? 1 - tm.k : 0); // how much of word w is on screen
  const local = (w, tm) => (((tm.c - START[w]) % CYC) + CYC) % CYC; // time since word w came in
  let C = {};
  const hex = (c) => {
    const n = parseInt(c.replace("#", "").slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgba = (c, a) => {
    if (!/^#?[\da-f]{6}$/i.test(c)) return c;
    const [r, g, b] = hex(c);
    return `rgba(${r},${g},${b},${a})`;
  };
  // the section carries its own (dark) tokens, so read them from the section, not from <html>
  function colors() {
    const cs = getComputedStyle(sec),
      g = (k) => cs.getPropertyValue("--" + k).trim();
    C = {
      text: g("text"),
      accent: g("accent"),
      warm: g("warm"),
      surface: g("surface"),
    };
  }

  /* gradient noise */
  const perm = new Uint8Array(512);
  {
    const p = [...Array(256).keys()];
    let s = 7;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const G = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  function noise(x, y) {
    const X = Math.floor(x),
      Y = Math.floor(y),
      xf = x - X,
      yf = y - Y,
      u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    const g = (i, j, dx, dy) => {
      const h = G[perm[(i & 255) + perm[j & 255]] & 7];
      return h[0] * dx + h[1] * dy;
    };
    const a = g(X, Y, xf, yf),
      b = g(X + 1, Y, xf - 1, yf),
      c = g(X, Y + 1, xf, yf - 1),
      d = g(X + 1, Y + 1, xf - 1, yf - 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y) =>
    noise(x, y) +
    0.5 * noise(x * 2.1 + 5.2, y * 2.1 + 1.3) +
    0.25 * noise(x * 4.3 + 9.1, y * 4.3 + 3.7);

  /* marching squares: 2D paths per level (screen) and plain segments (world grids) */
  function contours(g, cols, rows, cs, levels) {
    const W = cols + 1,
      P = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const a = g[y * W + x],
          b = g[y * W + x + 1],
          c = g[(y + 1) * W + x + 1],
          d = g[(y + 1) * W + x],
          mn = Math.min(a, b, c, d),
          mx = Math.max(a, b, c, d);
        for (let li = 0; li < levels.length; li++) {
          const L = levels[li];
          if (L < mn) continue;
          if (L > mx) break;
          const px = x * cs,
            py = y * cs,
            p = [],
            q = P[li] || (P[li] = new Path2D());
          if (a < L !== b < L) p.push(px + (cs * (L - a)) / (b - a), py);
          if (b < L !== c < L) p.push(px + cs, py + (cs * (L - b)) / (c - b));
          if (d < L !== c < L) p.push(px + (cs * (L - d)) / (c - d), py + cs);
          if (a < L !== d < L) p.push(px, py + (cs * (L - a)) / (d - a));
          if (p.length >= 4) {
            q.moveTo(p[0], p[1]);
            q.lineTo(p[2], p[3]);
          }
          if (p.length === 8) {
            q.moveTo(p[4], p[5]);
            q.lineTo(p[6], p[7]);
          }
        }
      }
    return P;
  }
  function iso(E, nx, nz, L, out) {
    const W = nx + 1; // calls out(i0,j0,i1,j1) in grid units for every crossing of level L
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = E[j * W + i],
          b = E[j * W + i + 1],
          c = E[(j + 1) * W + i + 1],
          d = E[(j + 1) * W + i];
        if (a < L === b < L && b < L === c < L && c < L === d < L) continue;
        const p = [];
        if (a < L !== b < L) p.push(i + (L - a) / (b - a), j);
        if (b < L !== c < L) p.push(i + 1, j + (L - b) / (c - b));
        if (d < L !== c < L) p.push(i + (L - d) / (c - d), j + 1);
        if (a < L !== d < L) p.push(i, j + (L - a) / (d - a));
        if (p.length >= 4) out(p[0], p[1], p[2], p[3]);
        if (p.length === 8) out(p[4], p[5], p[6], p[7]);
      }
  }
  const LEVELS = [];
  for (let L = -3; L < 4; L += 0.13) LEVELS.push(L);

  /* colours */
  const ramp = (stops, x) => {
    x = clamp(x) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x)),
      f = x - i,
      a = hex(stops[i]),
      b = hex(stops[i + 1]);
    return a.map((v, k) => Math.round(v + (b[k] - v) * f));
  };
  // hypsometric tints: deep water, shallow water | lowland green .. yellow .. orange .. brown .. rock / snow
  const HYP = [
    "#3070C8",
    "#6AAEEB",
    "#45B97A",
    "#A2D05A",
    "#EAD25E",
    "#F2A35A",
    "#DB7A5C",
    "#BF948A",
    "#F4F7FF",
  ];
  const SEA = 0.22,
    LO = -0.78,
    HI = 1.08,
    SEA_E = LO + (HI - LO) * SEA;
  function hypso(L) {
    const x = (L - LO) / (HI - LO);
    return x < SEA ? ramp(HYP.slice(0, 2), x / SEA) : ramp(HYP.slice(2), (x - SEA) / (1 - SEA));
  }
  const SKY = ["#5E6F96", "#9AA8C8", "#F2B48A", "#FBE3CF"]; // cloud base → sunlit top
  const DES = ["#FF8A7A", "#F2B48A", "#C9A7FF", "#7FA7FF", "#6EE7D8"];

  let W = 0,
    H = 0,
    dpr = 1,
    cs = 15,
    cols = 0,
    rows = 0,
    g = null,
    asp = 1,
    phone = false;
  function resize() {
    const r = sec.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = r.width;
    H = r.height;
    phone = W < 700;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cs = phone ? 9 : 11;
    cols = Math.ceil(W / cs);
    rows = Math.ceil(H / cs);
    g = new Float32Array((cols + 1) * (rows + 1));
    asp = W / H;
    bezier(0, DS(9));
    cloudShape();
    GLX.resize();
  }

  /* ───────────── Design: a short design-tool film ─────────────
     DS(e) turns the time since Design came in into the stages of the film (all 0..1). */
  const DS = (e) => ({
    e,
    draw: ease(clamp(e / 1.25)), // the pen draws the first curve
    reveal: ease(clamp((e - 1) / 1.6)), // offset lines ripple out from it
    c2: ease(clamp((e - 1.5) / 1.1)), // the second path joins (smooth union)
    move: ease(clamp((e - 1.3) / 0.9)), // the cursor travels from the end anchor to a handle
    drag: clamp((e - 2.3) / 2.4), // …and drags it
    ui: ease(clamp((e - 2.05) / 0.6)),
  }); // selection box, smart guides, gradient editor
  let bz = null,
    bzPts = null,
    bz2 = null,
    bzPts2 = null,
    dsNow = DS(9);
  const bez = (b, u) => {
    const v = 1 - u;
    return [0, 1].map(
      (k) =>
        v * v * v * b[0][k] +
        3 * v * v * u * b[1][k] +
        3 * v * u * u * b[2][k] +
        u * u * u * b[3][k],
    );
  };
  const sample = (b, to = 1, n = 40) => {
    const o = [];
    for (let i = 0; i <= n; i++) o.push(bez(b, (i / n) * to));
    return o;
  };
  function bezier(t, D) {
    const s = Math.sin,
      c = Math.cos,
      a = D.drag * Math.PI * 1.15,
      env = Math.sin(Math.PI * clamp(D.drag * 1.05));
    bz = [
      [asp * 0.07, 0.78 + 0.04 * s(t * 0.5)],
      [
        asp * (0.3 + 0.05 * c(t * 0.7)) + asp * 0.07 * s(a) * env,
        0.13 + 0.07 * s(t * 0.9) + 0.2 * s(a * 0.8) * env,
      ],
      [asp * (0.58 + 0.06 * s(t * 0.8)), 0.86 + 0.06 * c(t * 0.6)],
      [asp * 0.92, 0.24 + 0.04 * c(t * 0.4)],
    ];
    bz2 = [
      [asp * -0.02, 0.3],
      [asp * (0.36 + 0.04 * s(t * 0.6 + 1)), 1.15 + 0.1 * c(t * 0.5)],
      [asp * (0.68 + 0.05 * c(t * 0.7)), -0.15 + 0.1 * s(t * 0.8 + 2)],
      [asp * 1.02, 0.72],
    ];
    bzPts = sample(bz);
    bzPts2 = sample(bz2);
    dsNow = D;
  }
  /* 2D Cloud (fallback without WebGL): small fair-weather clouds drifting left to right */
  let CLOUDS = [];
  function cloudShape() {
    let s = 23;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647,
      o = [],
      n = Math.round(clamp(asp * 11, 9, 22));
    for (let c = 0; c < n; c++) {
      const sz = (0.4 + R() * 0.6) * (asp < 1.2 ? 0.8 : 1),
        y = 0.1 + ((c * 0.618) % 1) * 0.8,
        k = 3 + Math.floor(R() * 5),
        b = [];
      let x = 0;
      for (let i = 0; i < k; i++) {
        const mid = 1 - Math.abs(i / (k - 1 || 1) - 0.5) * 1.3,
          r = (0.02 + 0.026 * mid * (0.6 + 0.4 * R())) * sz * 1.6;
        b.push([x, -(0.004 + 0.6 * r * mid) + (R() - 0.5) * 0.008, r]);
        x += r * (1.05 + R() * 0.35);
      }
      for (const p of b) p[0] -= x / 2;
      if (R() > 0.4) {
        const p = b[Math.floor(k / 2)];
        b.push([p[0] + (R() - 0.5) * 0.03, p[1] - p[2] * 0.8, p[2] * 0.7]);
      }
      o.push({
        x0: R() * (asp + 0.6),
        y,
        v: 0.03 + 0.035 * sz,
        base: 0.02 * sz,
        w: x / 2 + 0.06,
        b,
      });
    }
    CLOUDS = o;
  }
  function field(w, x, y, t) {
    switch (w) {
      case 1:
        return fbm(x * 1.25 + t * 0.04, y * 1.25 + 0.7) * 1.9 + y * 0.4;
      case 2: {
        const wx = x + 0.01 * noise(x * 9, y * 9 + t * 0.3),
          wy = y + 0.01 * noise(x * 9 + 7.3, y * 9 - t * 0.35),
          span = asp + 0.6;
        let m = 9;
        for (let c = 0; c < CLOUDS.length; c++) {
          const C2 = CLOUDS[c],
            cx = ((((C2.x0 + t * C2.v) % span) + span) % span) - 0.3,
            ex = wx - cx,
            ey = wy - C2.y;
          if (Math.abs(ex) > C2.w + 0.08 || ey > C2.base + 0.06 || ey < -0.17) continue;
          for (let i = 0; i < C2.b.length; i++) {
            const p = C2.b[i],
              r = p[2] * (1 + 0.05 * Math.sin(t * 1.2 + i * 1.9 + c)),
              dx = (ex - p[0]) / r,
              dy = (ey - p[1]) / r;
            let d = Math.sqrt(dx * dx + dy * dy);
            d = Math.max(d, 1 + (ey - C2.base) / 0.025);
            if (d < m) m = d;
          }
        }
        return clamp(m, 0.97, 1.45) * 0.87;
      }
      case 3: {
        let m = 9;
        const cx = [0.2, 0.5, 0.8],
          cy = [0.35, 0.62, 0.4];
        for (let i = 0; i < 3; i++) {
          const d = Math.max(Math.abs(x - asp * cx[i]) * 0.9, Math.abs(y - cy[i]) * 1.25);
          if (d < m) m = d;
        }
        return m * 4.2 - t * 0.15;
      }
    }
  }

  /* ───────────── 3D: shared camera ─────────────
     World: x right, y up, z away. A camera is an eye plus an orthonormal basis (r, u, f) and focal lengths (fx, fy);
     the shaders project with exactly the same maths as project() below. */
  const newCam = () => ({
    eye: [0, 0, 0],
    r: [1, 0, 0],
    u: [0, 1, 0],
    f: [0, 0, 1],
    fx: 1,
    fy: 1,
  });
  function orient(cam, yaw, pitch, roll, fx) {
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const f = [sy * cp, -sp, cy * cp],
      r0 = [cy, 0, -sy],
      u0 = [f[1] * r0[2] - f[2] * r0[1], f[2] * r0[0] - f[0] * r0[2], f[0] * r0[1] - f[1] * r0[0]],
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    cam.f = f;
    cam.r = r0.map((v, i) => v * cr + u0[i] * sr);
    cam.u = u0.map((v, i) => v * cr - r0[i] * sr);
    cam.fx = fx;
    cam.fy = (fx * W) / H;
    return cam;
  }
  const lookFrom = (cam, target, dist) => {
    cam.eye = target.map((v, i) => v - cam.f[i] * dist);
    return cam;
  };
  const dirOf = (t) => (Math.floor(t / CYC) & 1 ? -1 : 1); // every other cycle the moves swing the other way

  /* Support: a field of points; height = rolling sines + a ring ("ping") spreading from where a ticket comes in */
  const XR = 13,
    Z0 = 0.4,
    ZR = 10,
    PING = [0.9, 3.1];
  const waveY = (x, d, t, s) => {
    let y =
      0.17 * Math.sin(x * 1.3 + t * 1.5 + d * 0.5) +
      0.11 * Math.sin(d * 1.8 - t * 1.15) +
      0.05 * Math.sin((x + d) * 3.1 + t * 2.2);
    const f = Math.hypot(x - PING[0], d - PING[1]) - s * 1.6;
    return y + 0.16 * Math.exp(-f * f * 6) * Math.cos(f * 9) * Math.exp(-s * 0.35);
  };
  // pointer parallax (desktop): eased toward the pointer, only nudges the cameras
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!still && matchMedia("(pointer:fine)").matches)
    sec.addEventListener(
      "pointermove",
      (e) => {
        const r = sec.getBoundingClientRect();
        par.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
        par.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      },
      { passive: true },
    );
  sec.addEventListener("pointerleave", () => {
    par.tx = par.ty = 0;
  });
  /* Support camera, over the ~1.9 s it is on screen: orbits round a pivot, cranes down, dollies in, rolls a little */
  const camS = Object.assign(newCam(), {
    yaw: 0,
    pitch: 0,
    roll: 0,
    h: 0,
    s: 0,
  });
  function cameraS(t, tm) {
    const s = local(0, tm),
      u = clamp(s / (DUR[0] + MORPH)),
      dir = dirOf(t);
    const m = u - (Math.sin(TAU * u) / TAU) * 0.75; // eased, but never comes to a full stop
    const fy = (0.9 * W) / H,
      base = Math.atan(0.78 / fy); // horizon ~11% from the top on any aspect
    const yaw = dir * (-0.26 + 0.46 * m) + par.x * 0.07,
      R = 3.9 - 0.9 * m,
      h = 1.65 - 0.55 * m,
      pitch = base + 0.07 * (1 - m) - 0.02 + par.y * 0.035,
      roll = dir * (0.055 - 0.09 * m);
    orient(camS, yaw, pitch, roll, 0.9);
    camS.eye = [-Math.sin(yaw) * R, h, 3.7 - Math.cos(yaw) * R];
    Object.assign(camS, { yaw, pitch, roll, h, s });
  }
  /* GIS camera: straight down at a flat map (reads as 2D), then it tilts away and orbits while the terrain rises */
  const camG = Object.assign(newCam(), { raise: 0 });
  function cameraG(t, tm) {
    const s = local(1, tm),
      u = clamp(s / (DUR[1] + MORPH)),
      dir = dirOf(t);
    const q = ease(clamp((s - 0.12) / 1.05)),
      raise = ease(clamp((s - 0.3) / 0.95));
    const pitch = Math.PI / 2 - 0.001 - (Math.PI / 2 - 0.74) * q + par.y * 0.03,
      yaw = dir * (-0.12 + 0.5 * u) * q + par.x * 0.06;
    orient(camG, yaw, pitch, 0, phone ? 1.05 : 1.25);
    lookFrom(camG, [0, 0.35 * raise, -0.4 * q], (phone ? 6.2 : 8.6) - 1.6 * q - 0.5 * u);
    camG.raise = raise;
  }
  /* Cloud camera: straight down at the cloud layer (nested outlines), then it glides down in one long, calm arc past
     the clouds and ends looking up at their flat bases, while drifting sideways across the sky. The move starts from
     rest, never brakes hard and is still gliding while the clouds dissolve into Code, so there is no sudden stop. */
  const camC = Object.assign(newCam(), { raise: 0, x: 0 });
  const glide = (u, v) => (3 - v) * u * u + (v - 2) * u * u * u; // 0→1, starts at rest, ends still moving at speed v
  function cameraC(t, tm) {
    const s = local(2, tm),
      dir = dirOf(t),
      cyc = Math.floor((t - START[2]) / CYC),
      u = clamp(s / (DUR[2] + MORPH));
    const q = glide(u, 0.5),
      raise = ease(clamp((s - 0.1) / 1.9)),
      x = ((cyc * 7.3) % 26) + dir * s * 0.7;
    const pitch = Math.PI / 2 - 0.001 - (Math.PI / 2 + 0.42) * q + par.y * 0.03,
      yaw = dir * 0.12 * q + par.x * 0.06; // from 90° down to ~24° up
    orient(camC, yaw, pitch, dir * 0.03 * Math.sin(Math.PI * q), phone ? 1 : 1.15);
    lookFrom(camC, [x, 0.45, 3 - 0.5 * q], (phone ? 7 : 9) - 1.6 * q);
    Object.assign(camC, { raise, x });
  }
  // Cloud fades in with the word, but leaves slowly: it starts to dissolve a little before Code arrives
  const cloudW = (tm) => {
    if (tm.i !== 2 && tm.prev !== 2) return 0;
    const s = local(2, tm);
    return (tm.i === 2 ? tm.k : 1) * (1 - smooth(DUR[2] - 0.7, DUR[2] + MORPH, s));
  };
  /* Code camera: a bird's-eye view of the city, slowly orbiting and descending; the picture sits right of the editor */
  const camK = Object.assign(newCam(), { s: 0 });
  function cameraK(t, tm) {
    const s = local(3, tm),
      u = clamp(s / (DUR[3] + MORPH)),
      dir = dirOf(t);
    orient(
      camK,
      dir * (-0.62 + 0.4 * u) + par.x * 0.05,
      1.02 - 0.16 * u + par.y * 0.03,
      0,
      phone ? 1.15 : 1.6,
    );
    lookFrom(camK, [0, 0.9, 0], (phone ? 11 : 12) - 1.8 * u);
    camK.off = phone ? [0, 0] : [0.34, -0.02];
    camK.s = s;
  }
  // the same projection in JS (used by the 2D point fallback)
  function project(cam, x, y, z) {
    const px = x - cam.eye[0],
      py = y - cam.eye[1],
      pz = z - cam.eye[2],
      { r, u, f } = cam,
      vz = px * f[0] + py * f[1] + pz * f[2];
    return vz < 0.3
      ? null
      : [
          (W / 2) * (1 + ((px * r[0] + py * r[1] + pz * r[2]) * cam.fx) / vz),
          (H / 2) * (1 - ((px * u[0] + py * u[1] + pz * u[2]) * cam.fy) / vz),
          vz,
        ];
  }

  /* ───────────── 3D geometry (built once, in world units) ───────────── */
  // GIS: a 14 × 10 map of fbm terrain; contour lines at their elevation (water flat at sea level), plus the mesh for depth
  const GX = 7,
    GZ = 5,
    GCELL = 0.125,
    GH = 1.35,
    gisY = (e) => Math.max(e - SEA_E, 0) * GH;
  function buildGis() {
    const nx = Math.round((2 * GX) / GCELL),
      nz = Math.round((2 * GZ) / GCELL),
      E = new Float32Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const x = -GX + i * GCELL,
          z = -GZ + j * GCELL;
        E[j * (nx + 1) + i] =
          fbm(x * 0.3 + 3.1, z * 0.3 + 0.7) * 1.9 + 0.12 * Math.exp(-(x * x + z * z) / 9);
      }
    const inst = [];
    let n = 0;
    for (let li = 0, L = LO; L < HI; L += 0.062, li++) {
      const ix = li % 5 === 0,
        water = L < SEA_E,
        c = hypso(L).map((v) => v / 255),
        y = gisY(L),
        w = ix ? 1.8 : 1.15,
        a = water ? 0.45 : ix ? 1 : 0.68;
      iso(E, nx, nz, L, (i0, j0, i1, j1) => {
        const ax = -GX + i0 * GCELL,
          az = -GZ + j0 * GCELL,
          bx = -GX + i1 * GCELL,
          bz = -GZ + j1 * GCELL,
          fade = 1 - smooth(0.6, 0.98, Math.hypot((ax + bx) / 2 / GX, (az + bz) / 2 / GZ));
        if (fade < 0.01) return;
        inst.push(ax, y, az, bx, y, bz, c[0], c[1], c[2], a * fade, 0, 0, 0, w);
        n++;
      });
    }
    const V = new Float32Array((nx + 1) * (nz + 1) * 3),
      I = new Uint16Array(nx * nz * 6);
    for (let j = 0, k = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        V[k++] = -GX + i * GCELL;
        V[k++] = gisY(E[j * (nx + 1) + i]);
        V[k++] = -GZ + j * GCELL;
      }
    for (let j = 0, k = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i,
          b = a + 1,
          c = a + nx + 2,
          d = a + nx + 1;
        I.set([a, b, c, a, c, d], k);
        k += 6;
      }
    return { inst: new Float32Array(inst), n, V, I };
  }
  // Clouds: cumulus = union of spheres cut flat at the base; drawn as horizontal slices (contours of the cross-sections)
  const SPAN = 26;
  function buildClouds() {
    let s = 41;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647,
      inst = [];
    let n = 0;
    for (let c = 0; c < 18; c++) {
      const cx = -SPAN / 2 + ((c + 0.2 + R() * 0.6) / 18) * SPAN,
        cz = -1.6 + R() * 9.2,
        base = (R() - 0.5) * 0.3,
        size = 0.75 + R() * 0.6,
        v = (0.05 + 0.07 * R()) * (R() > 0.5 ? 1 : 0.8),
        k = 4 + Math.floor(R() * 4),
        B = [];
      let x = 0;
      for (let i = 0; i < k; i++) {
        const mid = 1 - Math.abs(i / (k - 1) - 0.5) * 1.25,
          r = (0.3 + 0.32 * mid * (0.65 + 0.35 * R())) * size;
        B.push([x, base + r * (0.2 + 0.25 * R()), (R() - 0.5) * 0.35 * size, r]);
        x += r * (0.95 + R() * 0.3);
      }
      for (const b of B) {
        b[0] += cx - x / 2;
        b[2] += cz;
      }
      if (R() > 0.35) {
        const b = B[Math.floor(k / 2)];
        B.push([b[0] + (R() - 0.5) * 0.2, b[1] + b[3] * 0.55, b[2], b[3] * 0.72]);
      } // a dome on top
      const x0 = Math.min(...B.map((b) => b[0] - b[3])) - 0.08,
        x1 = Math.max(...B.map((b) => b[0] + b[3])) + 0.08,
        z0 = Math.min(...B.map((b) => b[2] - b[3])) - 0.08,
        z1 = Math.max(...B.map((b) => b[2] + b[3])) + 0.08,
        top = Math.max(...B.map((b) => b[1] + b[3])),
        cell = 0.08,
        nx = Math.ceil((x1 - x0) / cell),
        nz = Math.ceil((z1 - z0) / cell),
        F = new Float32Array((nx + 1) * (nz + 1));
      for (let y = base + 0.012, si = 0; y < top - 0.02; y += 0.085, si++) {
        const h = (y - base) / (top - base),
          col = ramp(SKY, h).map((v) => v / 255),
          first = y < base + 0.05;
        for (let j = 0; j <= nz; j++)
          for (let i = 0; i <= nx; i++) {
            const px = x0 + i * cell,
              pz = z0 + j * cell;
            let m = 9;
            for (const b of B) {
              const rr = b[3] * b[3] - (y - b[1]) ** 2;
              if (rr <= 0) continue;
              const d = Math.hypot(px - b[0], pz - b[2]) / Math.sqrt(rr);
              if (d < m) m = d;
            }
            F[j * (nx + 1) + i] = m;
          }
        for (const [L, a, w] of si % 2
          ? [[1, 0.58, 1.15]]
          : [
              [1, first ? 0.85 : 0.58, first ? 1.5 : 1.15],
              [0.8, 0.16, 1],
            ])
          iso(F, nx, nz, L, (i0, j0, i1, j1) => {
            inst.push(
              x0 + i0 * cell,
              y,
              z0 + j0 * cell,
              x0 + i1 * cell,
              y,
              z0 + j1 * cell,
              col[0],
              col[1],
              col[2],
              a,
              cx,
              v,
              base,
              w,
            );
            n++;
          });
      }
    }
    return { inst: new Float32Array(inst), n };
  }

  // Code: a small city of towers, each a dot lattice (floors × facade columns) plus a roof edge, on a dotted street grid
  function buildCity() {
    let s = 97;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647,
      P = [],
      delays = [];
    const ring = (x, z, w, d, step, put) => {
      const n = Math.round(w / step),
        m = Math.round(d / step);
      for (let i = 0; i < n; i++) {
        const u = -w / 2 + (w * i) / n;
        put(x + u, z - d / 2);
        put(x - u, z + d / 2);
      }
      for (let j = 0; j < m; j++) {
        const v = -d / 2 + (d * j) / m;
        put(x + w / 2, z + v);
        put(x - w / 2, z - v);
      }
    };
    for (let gx = -4; gx <= 4; gx++)
      for (let gz = -3; gz <= 3; gz++) {
        if (R() < 0.14) continue; // a plaza
        const x = gx * 1.05 + (R() - 0.5) * 0.12,
          z = gz * 1.05 + (R() - 0.5) * 0.12,
          w = 0.42 + R() * 0.4,
          d = 0.42 + R() * 0.4,
          c = Math.hypot(x * 0.85, z * 1.1);
        const h = 0.45 + 3.4 * Math.exp((-c * c) / 6) * (0.5 + 0.5 * R()) + (R() > 0.9 ? 1.1 : 0),
          delay = 0.55 + c * 0.36 + R() * 0.25;
        delays.push(delay);
        for (let y = 0; y <= h; y += 0.13)
          ring(x, z, w, d, 0.085, (px, pz) => P.push(px, y, pz, h, delay, R() < 0.05 ? 3 : 0)); // 3 = a lit window
        ring(x, z, w, d, 0.045, (px, pz) => P.push(px, 0, pz, h, delay, 1));
      } // 1 = roof edge
    for (let x = -5; x <= 5.001; x += 0.21)
      for (let z = -4; z <= 4.001; z += 0.21) P.push(x, 0, z, 0, 0, 2); // 2 = street grid
    return { data: new Float32Array(P), n: P.length / 6, delays };
  }

  /* ───────────── WebGL ───────────── */
  const PROJ = `uniform vec3 uEye,uR,uU,uF;uniform vec2 uFoc,uOff;
vec4 proj(vec3 w){vec3 p=w-uEye;float vz=dot(p,uF);return vec4(dot(p,uR)*uFoc.x+uOff.x*vz,dot(p,uU)*uFoc.y+uOff.y*vz,(2.*(vz-.1)/60.-1.)*vz,vz);}`;
  const HOLE = `uniform vec2 uHole;uniform float uHoleR;
float hole(){return 1.-.55*max(0.,1.-length(gl_FragCoord.xy-uHole)/uHoleR);}   // keep the words readable`;
  const PTS_VS = `attribute vec2 aP;${PROJ}
uniform float uT,uS,uPx;uniform vec2 uPing;
varying float vH,vA,vHi;
void main(){
  float x=aP.x*${XR.toFixed(1)},d=${Z0.toFixed(2)}+aP.y*${ZR.toFixed(1)};
  float y=.17*sin(x*1.3+uT*1.5+d*.5)+.11*sin(d*1.8-uT*1.15)+.05*sin((x+d)*3.1+uT*2.2);
  float f=distance(vec2(x,d),uPing)-uS*1.6;y+=.16*exp(-f*f*6.)*cos(f*9.)*exp(-uS*.35);
  vec4 p=proj(vec3(x,y,d));gl_Position=p;float vz=p.w;
  float hi=smoothstep(.07,.21,y),sz=uPx/max(vz,.05)*(1.+.45*hi);gl_PointSize=clamp(sz,1.,uPx*.9);   // crests a little bigger
  vA=clamp(sz,.3,1.)*(1.-smoothstep(4.,12.,vz))*smoothstep(.3,.9,vz)*(1.-smoothstep(.78,1.,abs(aP.x)))*(1.-smoothstep(.85,1.,aP.y));
  vH=y;vHi=hi;}`;
  const PTS_FS = `precision mediump float;${HOLE}
uniform vec3 uDot,uCrest,uDeep;uniform float uAlpha;
varying float vH,vA,vHi;
void main(){
  vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;
  float lo=smoothstep(-.06,-.26,vH);vec3 col=mix(mix(uDot,uDeep,lo),uCrest,vHi);
  float a=vA*mix(.62,1.,vHi)*(1.-.3*lo)*smoothstep(.25,.1,r)*hole()*uAlpha;gl_FragColor=vec4(col*a,a);}`;
  /* anti-aliased lines of any width: every segment is one instance, a quad widened in screen space */
  const LIN_VS = `attribute vec2 aC;attribute vec3 aA,aB;attribute vec4 aCol,aM;${PROJ}
uniform vec2 uRes,uFog;uniform float uRaise,uT,uDrift,uSpan,uCamX,uPx;
varying vec4 vCol;varying float vSide,vHw;
vec3 boil(vec3 p){float h=max(p.y-aM.z,0.);
  p.x+=.1*sin(p.z*1.7+uT*.5+p.y*2.4)*(.35+h);p.z+=.1*cos(p.x*1.4-uT*.45+p.y*2.)*(.35+h);p.y+=.07*sin(p.x*1.1+p.z*1.3+uT*.7)*h;return p;}
void main(){
  float dx=0.,fade=1.;
  if(uDrift>.5){float c=aM.x+aM.y*uT,w=uCamX+mod(c-uCamX+uSpan*.5,uSpan)-uSpan*.5;dx=w-aM.x;fade=1.-smoothstep(.34*uSpan,.5*uSpan,abs(w-uCamX));}
  vec3 A=aA,B=aB;A.y=aM.z+(A.y-aM.z)*uRaise;B.y=aM.z+(B.y-aM.z)*uRaise;A.x+=dx;B.x+=dx;if(uDrift>.5){A=boil(A);B=boil(B);}
  vec4 a=proj(A),b=proj(B);
  if(a.w<.15||b.w<.15){gl_Position=vec4(0.,0.,-2.,1.);vCol=vec4(0.);vSide=0.;vHw=0.;return;}
  vec2 d=b.xy/b.w*uRes-a.xy/a.w*uRes;float l=length(d);d=l>1e-4?d/l:vec2(1.,0.);
  float hw=aM.w*uPx*.5,ext=hw+1.;vHw=hw;vSide=aC.y*ext;
  vec4 p=mix(a,b,aC.x);p.xy+=vec2(-d.y,d.x)*aC.y*ext/uRes*p.w;gl_Position=p;
  vCol=aCol;vCol.a*=fade*(1.-smoothstep(uFog.x,uFog.y,p.w));}`;
  const LIN_FS = `precision mediump float;${HOLE}
uniform float uAlpha;varying vec4 vCol;varying float vSide,vHw;
void main(){float a=vCol.a*clamp(vHw+.5-abs(vSide),0.,1.)*hole()*uAlpha;gl_FragColor=vec4(vCol.rgb*a,a);}`;
  const CITY_VS = `attribute vec4 aQ;attribute vec2 aD;${PROJ}
uniform float uS,uPx;uniform vec3 uDot,uWarm,uRoof,uGround;
varying float vA;varying vec3 vCol;
void main(){
  float k=aD.y,r=clamp((uS-aD.x)/1.1,0.,1.);r=1.-(1.-r)*(1.-r)*(1.-r);
  float top=aQ.w*r;vec3 p=aQ.xyz;bool roof=k>.5&&k<1.5,ground=k>1.5&&k<2.5,lit=k>2.5;
  if(roof)p.y=top;
  vec4 q=proj(p);gl_Position=q;float sz=uPx/max(q.w,.1);gl_PointSize=clamp(sz,1.,6.);
  float on=ground?1.:step(p.y,top+.001)*step(.001,r),done=step(.999,r);
  float front=(1.-smoothstep(0.,.3,top-p.y))*(1.-done);            // the floor being printed glows
  vec3 c=ground?uGround:roof?uRoof:lit?mix(uDot,uWarm,done):uDot;if(!roof&&!ground)c=mix(c,uWarm,front);
  float a=ground?.3:roof?.95:lit?.6+.4*done:.58+.42*front;
  vA=on*a*clamp(sz,.35,1.)*(1.-smoothstep(12.,24.,q.w));vCol=c;}`;
  const CITY_FS = `precision mediump float;${HOLE}
uniform float uAlpha;varying float vA;varying vec3 vCol;
void main(){vec2 c=gl_PointCoord-.5;float r=dot(c,c);if(r>.25)discard;float a=vA*smoothstep(.25,.1,r)*hole()*uAlpha;gl_FragColor=vec4(vCol*a,a);}`;
  const MESH_VS = `attribute vec3 aV;${PROJ}uniform float uRaise;void main(){gl_Position=proj(vec3(aV.x,aV.y*uRaise,aV.z));}`;
  const MESH_FS = `precision mediump float;void main(){gl_FragColor=vec4(0.);}`;

  const GLX = {
    gl: null,
    cv: null,
    pts: false,
    lines: false,
    on: false,
    n: 0,
    gis: null,
    clouds: null,
    init() {
      if (this.cv || still) return;
      const c = document.createElement("canvas");
      c.className = "st-fx st-gl";
      c.setAttribute("aria-hidden", "true");
      cv.before(c);
      this.cv = c;
      const o = {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: true,
        stencil: false,
        powerPreference: "low-power",
      };
      const gl = c.getContext("webgl2", o) || c.getContext("webgl", o);
      if (!gl || !this.build(gl)) {
        c.remove();
        this.cv = null;
        return;
      }
      c.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        this.gl = null;
        this.pts = this.lines = false;
      });
      c.addEventListener("webglcontextrestored", () => {
        this.build(c.getContext("webgl2", o) || c.getContext("webgl", o));
        this.resize();
      });
      this.resize();
    },
    prog(gl, vs, fs, attrs) {
      const sh = (t, src) => {
        const s = gl.createShader(t);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      };
      const v = sh(gl.VERTEX_SHADER, vs),
        f = sh(gl.FRAGMENT_SHADER, fs);
      if (!v || !f) return null;
      const p = gl.createProgram();
      gl.attachShader(p, v);
      gl.attachShader(p, f);
      attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      const U = {},
        n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(p, i).name;
        U[u] = gl.getUniformLocation(p, u);
      }
      return { p, U };
    },
    build(gl) {
      if (!gl) return false;
      this.gl = gl;
      const v2 =
          typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext,
        x = v2 ? null : gl.getExtension("ANGLE_instanced_arrays");
      this.inst = v2
        ? {
            div: (i, d) => gl.vertexAttribDivisor(i, d),
            draw: (m, f, c, n) => gl.drawArraysInstanced(m, f, c, n),
          }
        : x
          ? {
              div: (i, d) => x.vertexAttribDivisorANGLE(i, d),
              draw: (m, f, c, n) => x.drawArraysInstancedANGLE(m, f, c, n),
            }
          : null;
      this.P = this.prog(gl, PTS_VS, PTS_FS, ["aP"]);
      this.pts = !!this.P;
      this.L = this.inst && this.prog(gl, LIN_VS, LIN_FS, ["aC", "aA", "aB", "aCol", "aM"]);
      this.M = this.inst && this.prog(gl, MESH_VS, MESH_FS, ["aC", "aV"]);
      this.lines = !!(this.L && this.M);
      this.K = this.prog(gl, CITY_VS, CITY_FS, ["aQ", "aD"]);
      this.city = null;
      this.ptBuf = gl.createBuffer();
      this.grid = 0;
      if (this.lines) {
        this.corner = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.corner);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW,
        );
        this.gis = this.upload(geo.gis || (geo.gis = buildGis()));
        this.gisMesh = {
          v: gl.createBuffer(),
          i: gl.createBuffer(),
          n: geo.gis.I.length,
        };
        gl.bindBuffer(gl.ARRAY_BUFFER, this.gisMesh.v);
        gl.bufferData(gl.ARRAY_BUFFER, geo.gis.V, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gisMesh.i);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.gis.I, gl.STATIC_DRAW);
        this.clouds = geo.clouds ? this.upload(geo.clouds) : null;
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
      gl.depthFunc(gl.LEQUAL);
      return this.pts;
    },
    upload(d) {
      const gl = this.gl,
        b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, d.inst, gl.STATIC_DRAW);
      return { b, n: d.n };
    },
    attribs(list) {
      const gl = this.gl;
      for (let i = 0; i < 5; i++) {
        gl.disableVertexAttribArray(i);
        this.inst && this.inst.div(i, 0);
      }
      for (const [loc, buf, size, stride, off, div] of list) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
        if (div) this.inst.div(loc, 1);
      }
    },
    resize() {
      const gl = this.gl;
      if (!gl) return;
      this.dpr = Math.min(devicePixelRatio || 1, 1.75);
      this.cv.width = Math.round(W * this.dpr);
      this.cv.height = Math.round(H * this.dpr);
      gl.viewport(0, 0, this.cv.width, this.cv.height);
      const nx = phone ? 260 : 480,
        nz = phone ? 90 : 130;
      if (this.grid !== nx * nz) {
        const a = new Float32Array(nx * nz * 2);
        let k = 0;
        for (let j = nz - 1; j >= 0; j--)
          for (let i = 0; i < nx; i++) {
            a[k++] = (i / (nx - 1)) * 2 - 1;
            a[k++] = j / (nz - 1);
          } // far → near, so blending layers back to front
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ptBuf);
        gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
        this.grid = this.n = nx * nz;
      }
    },
    common(S, cam, o) {
      const gl = this.gl,
        U = S.U,
        d = this.dpr;
      gl.useProgram(S.p);
      gl.uniform3fv(U.uEye, cam.eye);
      gl.uniform3fv(U.uR, cam.r);
      gl.uniform3fv(U.uU, cam.u);
      gl.uniform3fv(U.uF, cam.f);
      gl.uniform2f(U.uFoc, cam.fx, cam.fy);
      U.uOff && gl.uniform2fv(U.uOff, cam.off || [0, 0]);
      if (U.uHole) {
        gl.uniform2f(U.uHole, (W / 2) * d, H * 0.58 * d);
        gl.uniform1f(U.uHoleR, W * 0.5 * d);
        gl.uniform1f(U.uAlpha, o);
      }
    },
    lineDraw(set, cam, o, raise, drift, t) {
      const gl = this.gl,
        U = this.L.U,
        d = this.dpr;
      this.common(this.L, cam, o);
      gl.uniform2f(U.uRes, (W * d) / 2, (H * d) / 2);
      gl.uniform1f(U.uPx, d);
      gl.uniform1f(U.uRaise, raise);
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uDrift, drift ? 1 : 0);
      gl.uniform1f(U.uSpan, SPAN);
      gl.uniform1f(U.uCamX, cam.x || 0);
      gl.uniform2f(U.uFog, drift ? 8 : 11, drift ? 18 : 22);
      this.attribs([
        [0, this.corner, 2, 0, 0, 0],
        [1, set.b, 3, 56, 0, 1],
        [2, set.b, 3, 56, 12, 1],
        [3, set.b, 4, 56, 24, 1],
        [4, set.b, 4, 56, 40, 1],
      ]);
      this.inst.draw(gl.TRIANGLE_STRIP, 0, 4, set.n);
    },
    draw(t, tm, wS, wG, wC, wK) {
      const gl = this.gl;
      if (!gl || !this.cv) return;
      if (!this.lines) wG = wC = 0;
      if (!this.K) wK = 0;
      if (wS + wG + wC + wK <= 0) {
        if (this.on) {
          gl.clear(gl.COLOR_BUFFER_BIT);
          this.cv.style.visibility = "hidden";
          this.on = false;
        }
        return;
      }
      if (!this.on) {
        this.cv.style.visibility = "";
        this.on = true;
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (wC > 0) {
        if (!this.clouds) this.clouds = this.upload(geo.clouds || (geo.clouds = buildClouds()));
        gl.disable(gl.DEPTH_TEST);
        this.lineDraw(this.clouds, camC, wC, camC.raise, true, t);
      }
      if (wG > 0) {
        // hidden lines: the terrain mesh writes depth only (pushed back a little), then the contours test against it
        this.common(this.M, camG, 1);
        gl.uniform1f(this.M.U.uRaise, camG.raise);
        this.attribs([[1, this.gisMesh.v, 3, 0, 0, 0]]);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gisMesh.i);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.colorMask(false, false, false, false);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(2, 6);
        gl.drawElements(gl.TRIANGLES, this.gisMesh.n, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.colorMask(true, true, true, true);
        gl.depthMask(false);
        this.lineDraw(this.gis, camG, wG, camG.raise, false, t);
        gl.depthMask(true);
        gl.disable(gl.DEPTH_TEST);
      }
      const c3 = (c) => hex(c).map((v) => v / 255);
      if (wK > 0) {
        if (!this.city) {
          const d = geo.city || (geo.city = buildCity()),
            b = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, b);
          gl.bufferData(gl.ARRAY_BUFFER, d.data, gl.STATIC_DRAW);
          this.city = { b, n: d.n };
        }
        const U = this.K.U;
        this.common(this.K, camK, wK);
        gl.uniform1f(U.uS, camK.s);
        gl.uniform1f(U.uPx, (phone ? 13 : 16) * this.dpr);
        gl.uniform3fv(U.uDot, c3(C.text));
        gl.uniform3fv(U.uWarm, c3(C.warm));
        gl.uniform3fv(U.uRoof, c3("#F4F7FF"));
        gl.uniform3fv(U.uGround, c3("#6C86C9"));
        this.attribs([
          [0, this.city.b, 4, 24, 0, 0],
          [1, this.city.b, 2, 24, 16, 0],
        ]);
        gl.drawArrays(gl.POINTS, 0, this.city.n);
      }
      if (wS > 0) {
        const U = this.P.U;
        this.common(this.P, camS, wS);
        gl.uniform1f(U.uT, t);
        gl.uniform1f(U.uS, camS.s);
        gl.uniform1f(U.uPx, (phone ? 3.6 : 4.2) * this.dpr);
        gl.uniform2fv(U.uPing, PING);
        gl.uniform3fv(U.uDot, c3(C.text));
        gl.uniform3fv(U.uCrest, c3(C.warm));
        gl.uniform3fv(U.uDeep, c3("#6C86C9"));
        this.attribs([[0, this.ptBuf, 2, 0, 0, 0]]);
        gl.drawArrays(gl.POINTS, 0, this.n);
      }
    },
  };
  const geo = { gis: null, clouds: null, city: null };

  // Support drawn on the 2D canvas, for browsers without WebGL
  function wave2d(t, o) {
    const nx = phone ? 110 : 190,
      nz = phone ? 44 : 66,
      crest = rgba(C.warm, 1),
      dot = rgba(C.text, 1);
    wave2d.n = nx * nz;
    for (let j = nz - 1; j >= 0; j--) {
      const d = Z0 + (j / (nz - 1)) * ZR;
      for (let i = 0; i < nx; i++) {
        const x = ((i / (nx - 1)) * 2 - 1) * XR,
          y = waveY(x, d, t, camS.s),
          p = project(camS, x, y, d);
        if (!p || p[0] < -4 || p[0] > W + 4 || p[1] < -4 || p[1] > H + 4) continue;
        const fog = 1 - clamp((p[2] - 4) / 8),
          hi = y > 0.15,
          sz = clamp(4.2 / p[2], 1, 4) * (hi ? 1.3 : 1);
        ctx.fillStyle = hi ? crest : dot;
        ctx.globalAlpha = o * fog * (hi ? 1 : 0.62);
        ctx.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Design backdrop: soft grainy colour blobs (same colours as the Design lines) under a frosted glass sheet */
  let bgS = null,
    bgF = null,
    grain = null;
  const BLOOM = [0.12, 0.5, 0, 0.34, 0.2]; // when each colour blob starts to appear, after the offset lines begin
  function grad(x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
  }
  function designBg(t, o, e) {
    if (!grain) {
      const n = document.createElement("canvas");
      n.width = n.height = 128;
      const x = n.getContext("2d"),
        im = x.createImageData(128, 128);
      for (let i = 0; i < im.data.length; i += 4) {
        const v = Math.random() * 255;
        im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
        im.data[i + 3] = 255;
      }
      x.putImageData(im, 0, 0);
      grain = n;
    }
    bgS = bgS || document.createElement("canvas");
    bgF = bgF || document.createElement("canvas");
    const sw = Math.ceil(W / 12),
      sh = Math.ceil(H / 12);
    if (bgS.width !== sw || bgS.height !== sh) {
      bgS.width = sw;
      bgS.height = sh;
    }
    if (bgF.width !== cv.width || bgF.height !== cv.height) {
      bgF.width = cv.width;
      bgF.height = cv.height;
    }
    const b = bgS.getContext("2d");
    b.clearRect(0, 0, sw, sh);
    let pm = 0;
    // each colour comes alive on its own: staggered in time and place, growing out from a point
    DES.forEach((c, i) => {
      const p = ease(clamp((e - BLOOM[i]) / 0.55));
      pm = Math.max(pm, p);
      if (p <= 0) return;
      const a = i * 1.7 + t * 0.25,
        x = sw * (0.1 + 0.2 * i + 0.08 * Math.sin(a)),
        y = sh * (0.5 + 0.32 * Math.cos(a * 1.3 + i)),
        r = Math.max(sw, sh) * (0.38 + 0.06 * Math.sin(t * 0.4 + i)) * (0.15 + 0.85 * p);
      const g = b.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(c, 0.75 * p));
      g.addColorStop(1, rgba(c, 0));
      b.fillStyle = g;
      b.fillRect(0, 0, sw, sh);
    });
    const f = bgF.getContext("2d");
    f.setTransform(dpr, 0, 0, dpr, 0, 0);
    f.clearRect(0, 0, W, H);
    f.imageSmoothingEnabled = true;
    f.imageSmoothingQuality = "high";
    f.drawImage(bgS, 0, 0, W, H);
    if (pm <= 0) return;
    f.globalCompositeOperation = "overlay";
    f.globalAlpha = 0.22 * pm;
    f.fillStyle = f.createPattern(grain, "repeat");
    f.fillRect(0, 0, W, H); // grain
    f.globalCompositeOperation = "source-over";
    f.globalAlpha = 1;
    const gl = f.createLinearGradient(0, 0, 0, H);
    gl.addColorStop(0, rgba(C.surface, 0.42 * pm));
    gl.addColorStop(1, rgba(C.surface, 0.58 * pm));
    f.fillStyle = gl;
    f.fillRect(0, 0, W, H); // frosted glass
    f.fillStyle = f.createPattern(grain, "repeat");
    f.globalAlpha = 0.035;
    f.fillRect(0, 0, W, H);
    f.globalAlpha = 1;
    f.strokeStyle = "rgba(255,255,255,.08)";
    f.lineWidth = 1;
    f.beginPath();
    f.moveTo(0, 0.5);
    f.lineTo(W, 0.5);
    f.stroke();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    ctx.globalAlpha = o;
    ctx.drawImage(bgF, 0, 0);
    ctx.restore();
  }
  function stroke(w, P, lv, o, t) {
    if (o <= 0.002) return;
    if (w === 1) {
      for (let i = 0; i < P.length; i++) {
        if (!P[i]) continue;
        const ix = i % 5 === 0,
          c = hypso(lv[i]);
        ctx.globalAlpha = o * (ix ? 0.95 : 0.58);
        ctx.lineWidth = ix ? 1.6 : 1;
        ctx.strokeStyle = `rgb(${c})`;
        ctx.stroke(P[i]);
      }
    } else if (w === 2) {
      ctx.strokeStyle = grad(0, H * 0.12, 0, H * 0.85, [...SKY].reverse());
      for (let i = 0; i < P.length; i++) {
        if (!P[i]) continue;
        const ix = i % 5 === 0;
        ctx.globalAlpha = o * (ix ? 0.8 : 0.38);
        ctx.lineWidth = ix ? 1.5 : 1;
        ctx.stroke(P[i]);
      }
    } else {
      const thin = new Path2D(),
        bold = new Path2D();
      P.forEach((q, i) => q && (i % 5 === 0 ? bold : thin).addPath(q));
      ctx.globalAlpha = o;
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(C.text, 0.16);
      ctx.stroke(thin);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = rgba(C.accent, 0.3);
      ctx.stroke(bold);
    }
    ctx.globalAlpha = 1;
  }

  /* ───────────── labels and the design-tool layer (2D, on top) ───────────── */
  const MONO = '500 11px "JetBrains Mono",ui-monospace,monospace';
  const deg = (r) =>
    (r >= 0 ? "+" : "−") +
    Math.abs((r * 180) / Math.PI)
      .toFixed(1)
      .padStart(4, "0") +
    "°";
  function pill(x, y, text, bg, fg, align = "center") {
    ctx.font = MONO;
    const w = ctx.measureText(text).width + 12,
      x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x0, y - 9, w, 18, 4) : ctx.rect(x0, y - 9, w, 18);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = "left";
    ctx.fillText(text, x0 + 6, y + 4);
  }
  function cursor(x, y, pen) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    if (pen) {
      ctx.rotate(-0.6);
      ctx.moveTo(0, 0);
      ctx.lineTo(-4.5, 9);
      ctx.lineTo(-4.5, 17);
      ctx.lineTo(4.5, 17);
      ctx.lineTo(4.5, 9);
      ctx.closePath();
    } // pen nib
    else {
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 16);
      ctx.lineTo(4.5, 12);
      ctx.lineTo(8, 19);
      ctx.lineTo(10.5, 18);
      ctx.lineTo(7, 11);
      ctx.lineTo(12, 11);
      ctx.closePath();
    }
    ctx.fillStyle = "#F4F7FF";
    ctx.strokeStyle = "#101524";
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    if (pen) {
      ctx.beginPath();
      ctx.moveTo(0, 1.5);
      ctx.lineTo(0, 8);
      ctx.stroke();
    }
    ctx.restore();
  }
  function designLayer(t, o) {
    const D = dsNow,
      S = (p) => [p[0] * H, p[1] * H],
      b = bz.map(S),
      ac = "#C9A7FF",
      sel = "#7FA7FF",
      guide = "#FF5FA2";
    const gA = o * (1 - 0.75 * D.reveal);
    if (gA > 0.01) {
      ctx.fillStyle = rgba(C.text, 0.16 * gA);
      for (let y = 12; y < H; y += 24)
        for (let x = 12; x < W; x += 24) ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
    ctx.globalAlpha = o;
    ctx.lineCap = "round";
    // the paths themselves, bold, in the gradient (the first one as far as the pen has drawn it)
    const drawn = [];
    for (let i = 0; i <= 60; i++) drawn.push(S(bez(bz, 1 - (i / 60) * D.draw)));
    ctx.strokeStyle = grad(0, 0, W, 0, DES);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    drawn.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.stroke();
    if (D.c2 > 0) {
      ctx.globalAlpha = o * D.c2 * 0.9;
      ctx.lineWidth = 1.8;
      const p2 = sample(bz2, D.c2, 60).map(S);
      ctx.beginPath();
      p2.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
      ctx.stroke();
      ctx.globalAlpha = o;
    }
    // selection box with size label, once the drawing is done
    if (D.ui > 0) {
      const xs = bzPts.map((p) => p[0] * H),
        ys = bzPts.map((p) => p[1] * H),
        x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      ctx.globalAlpha = o * D.ui;
      ctx.strokeStyle = sel;
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.round(x0) + 0.5,
        Math.round(y0) + 0.5,
        Math.round(x1 - x0),
        Math.round(y1 - y0),
      );
      ctx.fillStyle = "#F4F7FF";
      for (const [x, y] of [
        [x0, y0],
        [(x0 + x1) / 2, y0],
        [x1, y0],
        [x1, (y0 + y1) / 2],
        [x1, y1],
        [(x0 + x1) / 2, y1],
        [x0, y1],
        [x0, (y0 + y1) / 2],
      ]) {
        ctx.fillRect(x - 3, y - 3, 6, 6);
        ctx.strokeRect(x - 3, y - 3, 6, 6);
      }
      if (!phone)
        pill(
          x0,
          Math.max(y0 - 16, 12),
          `${Math.round(x1 - x0)} × ${Math.round(y1 - y0)}`,
          sel,
          "#0B0E16",
          "left",
        );
      ctx.globalAlpha = o;
    }
    // handles and anchors
    if (D.draw > 0) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(ac, 0.85);
      ctx.beginPath();
      ctx.moveTo(...b[3]);
      ctx.lineTo(...b[2]);
      if (D.draw > 0.97) {
        ctx.moveTo(...b[0]);
        ctx.lineTo(...b[1]);
      }
      ctx.stroke();
      ctx.fillStyle = C.surface;
      const sq = (p) => {
          ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8);
          ctx.strokeRect(p[0] - 4, p[1] - 4, 8, 8);
        },
        ci = (p) => {
          ctx.beginPath();
          ctx.arc(p[0], p[1], 4, 0, TAU);
          ctx.fill();
          ctx.stroke();
        };
      sq(b[3]);
      ci(b[2]);
      if (D.draw > 0.97) {
        sq(b[0]);
        ci(b[1]);
        if (D.drag > 0) {
          ctx.fillStyle = ac;
          ctx.beginPath();
          ctx.arc(b[1][0], b[1][1], 4, 0, TAU);
          ctx.fill();
        }
      }
    }
    // smart guides while the handle is dragged: lines to the anchor and a live x / y readout
    const gd = Math.sin(Math.PI * clamp(D.drag * 1.05)) * D.ui;
    if (gd > 0.01) {
      ctx.globalAlpha = o * gd;
      ctx.strokeStyle = guide;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(b[1][0], b[1][1]);
      ctx.lineTo(b[0][0], b[1][1]);
      ctx.lineTo(b[0][0], b[0][1]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = guide;
      ctx.beginPath();
      ctx.arc(b[0][0], b[1][1], 2.5, 0, TAU);
      ctx.fill();
      pill(
        b[1][0] + 16,
        b[1][1] - 16,
        `x ${Math.round(b[1][0])}  y ${Math.round(b[1][1])}`,
        guide,
        "#0B0E16",
        "left",
      );
      ctx.globalAlpha = o;
    }
    shapes(t, o, D.e);
    ctx.globalAlpha = o;
    // the cursor: a pen while drawing, then an arrow that goes to the handle and holds it
    if (D.draw < 1) cursor(...drawn[drawn.length - 1], true);
    else {
      const p = [b[0][0] + (b[1][0] - b[0][0]) * D.move, b[0][1] + (b[1][1] - b[0][1]) * D.move];
      cursor(p[0] + 3, p[1] + 3, false);
    }
    // gradient editor (desktop)
    if (!phone && D.ui > 0) {
      const w = 176,
        x0 = W * 0.94 - w,
        y0 = H - 50;
      ctx.globalAlpha = o * D.ui;
      ctx.fillStyle = grad(x0, 0, x0 + w, 0, DES);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x0, y0, w, 8, 4) : ctx.rect(x0, y0, w, 8);
      ctx.fill();
      DES.forEach((c, i) => {
        const x = x0 + (i / (DES.length - 1)) * w,
          big = i === 2;
        ctx.beginPath();
        ctx.arc(x, y0 + 18, big ? 6 : 4.5, 0, TAU);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.lineWidth = big ? 2 : 1.5;
        ctx.strokeStyle = "#F4F7FF";
        ctx.stroke();
      });
      ctx.font = MONO;
      ctx.fillStyle = rgba(C.text, 0.5);
      ctx.textAlign = "left";
      ctx.fillText("Linear  90°", x0, y0 - 8);
      ctx.textAlign = "right";
      ctx.fillText(`${DES.length} stops`, x0 + w, y0 - 8);
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "butt";
  }
  function overlay(t, tm) {
    const al = (w) => weight(w, tm);
    ctx.font = MONO;
    ctx.textAlign = "left";
    // Support: a camera viewfinder (corner marks) with a live readout of the move
    let o = al(0);
    if (o > 0) {
      const m = Math.min(28, W * 0.04),
        L = 16,
        x0 = m,
        y0 = m,
        x1 = W - m,
        y1 = H - m;
      ctx.strokeStyle = rgba(C.text, 0.32 * o);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [x, y, sx, sy] of [
        [x0, y0, 1, 1],
        [x1, y0, -1, 1],
        [x0, y1, 1, -1],
        [x1, y1, -1, -1],
      ]) {
        ctx.moveTo(x + sx * L, y + 0.5 * sy);
        ctx.lineTo(x, y + 0.5 * sy);
        ctx.lineTo(x, y + sy * L);
      }
      ctx.stroke();
      ctx.fillStyle = rgba(C.warm, 0.9 * o);
      ctx.beginPath();
      ctx.arc(W * 0.06 + 3, H - 30, 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(C.text, 0.55 * o);
      ctx.fillText(
        phone
          ? `yaw ${deg(camS.yaw)}`
          : `yaw ${deg(camS.yaw)}   tilt ${deg(-camS.pitch)}   roll ${deg(camS.roll)}   h ${camS.h.toFixed(2)} m`,
        W * 0.06 + 12,
        H - 26,
      );
      if (!phone) {
        ctx.textAlign = "right";
        ctx.fillText(
          `${(GLX.pts ? GLX.n : wave2d.n || 0).toLocaleString("de-DE")} pts · ${GLX.pts ? "WebGL" : "2D"}`,
          W * 0.94,
          H - 26,
        );
        ctx.textAlign = "left";
      }
    }
    // GIS: coordinates, scale, elevation legend, and a 2D | 3D switch that follows the terrain rising
    o = al(1);
    if (o > 0) {
      ctx.fillStyle = rgba(C.text, 0.55 * o);
      ctx.fillText("52.5200° N  13.4050° E", W * 0.06, H - 26);
      ctx.textAlign = "right";
      ctx.fillText("1 : 25 000", W * 0.94, H - 26);
      const lw = Math.min(140, Math.max(112, W * 0.22)),
        x0 = W * 0.94 - lw,
        y0 = H - 48;
      ctx.globalAlpha = o * 0.9;
      for (let i = 0; i < lw; i++) {
        const c = hypso(LO + ((HI - LO) * i) / lw);
        ctx.fillStyle = `rgb(${c})`;
        ctx.fillRect(x0 + i, y0, 1.2, 5);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = rgba(C.text, 0.45 * o);
      ctx.fillText("2 400 m", W * 0.94, y0 - 6);
      ctx.textAlign = "left";
      ctx.fillText("0 m", x0 + lw * SEA - 10, y0 - 6);
      if (GLX.lines) {
        const r = camG.raise,
          x = W * 0.06,
          y = H - 58;
        ctx.globalAlpha = o;
        ctx.strokeStyle = rgba(C.text, 0.25);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, 64, 18);
        ctx.fillStyle = rgba(C.text, 0.14);
        ctx.fillRect(x + 2 + r * 30, y + 2, 31, 15);
        ctx.fillStyle = rgba(C.text, 0.4 + 0.45 * (1 - r));
        ctx.fillText("2D", x + 10, y + 13);
        ctx.fillStyle = rgba(C.text, 0.4 + 0.45 * r);
        ctx.fillText("3D", x + 41, y + 13);
        ctx.globalAlpha = 1;
      }
    }
    o = al(2);
    if (o > 0 && GLX.lines) {
      ctx.fillStyle = rgba(C.text, 0.5 * o);
      ctx.fillText(
        phone ? "Cu · 270° 12 kn" : "Cumulus humilis · base 1 400 m · wind 270° 12 kn",
        W * 0.06,
        H - 26,
      );
    }
    o = al(4);
    if (o > 0) {
      ctx.fillStyle = rgba(C.text, 0.5 * o);
      ctx.fillText(
        dsNow.draw < 1 ? "Pen  P" : `Select  V   ·   2 paths${phone ? "" : "   ·   100 %"}`,
        W * 0.06,
        H - 26,
      );
    }
  }

  /* ───────────── Code: the editor that "writes" the city ───────────── */
  const CODE = `// city.js · towers printed as dot lattices
import { gl, uRise, rand } from './stage.js';

const FLOOR = 0.13, STEP = 0.085;
const points = [];

function ring(x, z, w, d, step, put) {
  const n = Math.round(w / step);
  const m = Math.round(d / step);
  for (let i = 0; i < n; i++) {
    const u = -w / 2 + (w * i) / n;
    put(x + u, z - d / 2);
    put(x - u, z + d / 2);
  }
  for (let j = 0; j < m; j++) {
    const v = -d / 2 + (d * j) / m;
    put(x + w / 2, z + v);
    put(x - w / 2, z - v);
  }
}

for (let gx = -4; gx <= 4; gx++)
  for (let gz = -3; gz <= 3; gz++) {
    if (rand() < 0.14) continue; // a plaza
    const x = gx * 1.05, z = gz * 1.05;
    const w = 0.42 + rand() * 0.4;
    const d = 0.42 + rand() * 0.4;
    const c = Math.hypot(x * 0.85, z * 1.1);
    const h = 0.45 + 3.4 * Math.exp(-c * c / 6);
    const delay = 0.55 + c * 0.36;
    for (let y = 0; y <= h; y += FLOOR)
      ring(x, z, w, d, STEP, (px, pz) =>
        points.push(px, y, pz, h, delay));
  }

gl.bufferData(gl.ARRAY_BUFFER,
  new Float32Array(points), gl.STATIC_DRAW);

function frame(t) {
  gl.uniform1f(uRise, t); // floors appear once t > delay
  gl.drawArrays(gl.POINTS, 0, points.length / 5);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);`.split("\n");
  // tiny highlighter: comments, strings, numbers, keywords, calls
  const TOK =
    /(\/\/.*$)|('[^']*')|(\b\d*\.?\d+\b)|(\b(?:const|let|for|if|continue|function|import|from|new|return)\b)|([A-Za-z_]\w*(?=\s*\())/g;
  const HL = CODE.map((l) => {
    const o = [];
    let i = 0,
      m;
    TOK.lastIndex = 0;
    while ((m = TOK.exec(l))) {
      if (m.index > i) o.push([l.slice(i, m.index), 0]);
      o.push([m[0], m[1] ? 1 : m[2] || m[3] ? 2 : m[4] ? 3 : 4]);
      i = m.index + m[0].length;
    }
    if (i < l.length) o.push([l.slice(i), 0]);
    return o;
  });
  const SYN = ["#D5DBE8", "#6B7489", "#F2B48A", "#C9A7FF", "#7FA7FF"];
  function codeLayer(t, o, e) {
    const ph = phone,
      x0 = ph ? W * 0.05 : Math.max(W * 0.045, 24),
      pw = ph ? W * 0.9 : Math.min(W * 0.31, 430),
      y0 = ph ? 6 : H * 0.09,
      phh = ph ? H - 12 : H * 0.82,
      fs = ph ? 9.5 : 11.5,
      LH = ph ? 13.5 : 17,
      top = 30,
      gut = ph ? 22 : 30,
      rows = Math.floor((phh - top - 30) / LH);
    const typed = Math.max(0, e - 0.15) * 14.5,
      cur = Math.min(CODE.length - 1, Math.floor(typed)),
      frac = typed - Math.floor(typed),
      done = typed >= CODE.length;
    const scroll = Math.max(0, Math.min(typed, CODE.length) - rows + 3) * LH;
    // on phones there is no room for a window: the code runs faintly behind the whole scene instead
    ctx.save();
    ctx.globalAlpha = o * (ph ? 0.42 : 1);
    ctx.font = `500 ${fs}px "JetBrains Mono",ui-monospace,monospace`;
    if (!ph) {
      ctx.fillStyle = "rgba(9,12,20,.72)";
      ctx.strokeStyle = "rgba(255,255,255,.09)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x0, y0, pw, phh, 12) : ctx.rect(x0, y0, pw, phh);
      ctx.fill();
      ctx.stroke();
      ["#FF5F57", "#FEBC2E", "#28C840"].forEach((c, i) => {
        ctx.fillStyle = rgba(c, 0.75);
        ctx.beginPath();
        ctx.arc(x0 + 16 + i * 13, y0 + 15, 4, 0, TAU);
        ctx.fill();
      });
      ctx.font = `500 ${fs}px "JetBrains Mono",ui-monospace,monospace`;
      ctx.fillStyle = rgba(C.text, 0.55);
      ctx.textAlign = "left";
      ctx.fillText("city.js", x0 + 62, y0 + 19);
      ctx.textAlign = "right";
      ctx.fillStyle = done ? "#4FD18B" : rgba(C.warm, 0.9);
      ctx.fillText(done ? "● running" : "● compiling", x0 + pw - 14, y0 + 19);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "rgba(255,255,255,.06)";
    ctx.fillRect(x0, y0 + top, pw, 1);
    // compile progress along the top edge
    ctx.fillStyle = rgba(C.warm, 0.8);
    ctx.fillRect(x0, y0 + top, pw * clamp(typed / CODE.length), 1.5);
    ctx.beginPath();
    ctx.rect(x0, y0 + top + 2, pw, phh - top - 30);
    ctx.clip();
    const by = y0 + top + 8 - scroll;
    for (let i = 0; i <= cur; i++) {
      const y = by + i * LH;
      if (y < y0 + top - LH || y > y0 + phh) continue;
      if (i === cur && !done) {
        ctx.fillStyle = "rgba(127,167,255,.10)";
        ctx.fillRect(x0, y - 1, pw, LH);
      } // the line being compiled
      ctx.fillStyle = rgba(C.text, i === cur ? 0.6 : 0.28);
      ctx.textAlign = "right";
      ctx.fillText(String(i + 1), x0 + gut, y + fs);
      ctx.textAlign = "left";
      let x = x0 + gut + 10,
        left = i < cur || done ? 1e9 : Math.floor(CODE[i].length * frac);
      for (const [txt, k] of HL[i]) {
        if (left <= 0) break;
        const part = txt.slice(0, left);
        left -= txt.length;
        ctx.fillStyle = SYN[k];
        ctx.fillText(part, x, y + fs);
        x += ctx.measureText(part).width;
      }
      if (i === cur && !done && (t * 3) % 1 < 0.6) {
        ctx.fillStyle = C.warm;
        ctx.fillRect(x + 1, y + 1, ph ? 5 : 6, fs + 2);
      }
    } // caret
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = o;
    // status line: what the scene is doing right now
    const d = geo.city,
      built = d ? d.delays.filter((v) => camK.s > v + 1.1).length : 0,
      tot = d ? d.delays.length : 0;
    ctx.font = `500 ${ph ? 9 : 10.5}px "JetBrains Mono",ui-monospace,monospace`;
    ctx.fillStyle = rgba(C.text, 0.5);
    ctx.fillText(
      `▶ node city.js   ${built}/${tot} towers${ph ? "" : `   ${(d ? d.n : 0).toLocaleString("de-DE")} pts`}`,
      x0 + 14,
      y0 + phh - 11,
    );
    ctx.restore();
  }

  /* ───────────── Design: glass and clay shapes forming on top ───────────── */
  // x, y = centre (fractions of the section), w, h = size (fractions of a unit), r = corner (1 = fully round), at = start
  const SHAPES = [
    { k: "g", x: 0.12, y: 0.22, w: 0.3, h: 0.2, r: 0.06, at: 1.15 },
    { k: "c", x: 0.08, y: 0.66, w: 0.13, h: 0.13, r: 1, at: 1.5, c: "#F2B48A" },
    { k: "g", x: 0.9, y: 0.3, w: 0.17, h: 0.17, r: 1, at: 1.8 },
    { k: "c", x: 0.86, y: 0.73, w: 0.26, h: 0.11, r: 1, at: 2.1, c: "#C9A7FF" },
    { k: "g", x: 0.72, y: 0.11, w: 0.1, h: 0.1, r: 0.025, at: 2.4 },
    {
      k: "c",
      x: 0.23,
      y: 0.87,
      w: 0.09,
      h: 0.09,
      r: 0.3,
      at: 2.7,
      c: "#7FA7FF",
    },
    { k: "g", x: 0.62, y: 0.87, w: 0.22, h: 0.12, r: 0.045, at: 3 },
    { k: "c", x: 0.95, y: 0.07, w: 0.07, h: 0.07, r: 1, at: 3.3, c: "#6EE7D8" },
  ];
  const backOut = (x) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
  };
  function shapePath(x, y, w, h, r) {
    ctx.beginPath();
    w = Math.max(w, 0);
    h = Math.max(h, 0);
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, r);
    else ctx.rect(x - w / 2, y - h / 2, w, h);
  }
  function shapes(t, o, e) {
    const U = Math.min(W * 0.6, H);
    SHAPES.forEach((S, i) => {
      if (phone && i % 2) return;
      const p = clamp((e - S.at) / 0.75);
      if (p <= 0) return;
      const sc = Math.max(0, backOut(p)),
        w = S.w * U * sc,
        h = S.h * U * sc,
        x = S.x * W,
        y = S.y * H + Math.sin(t * 1.3 + i * 1.7) * 4 * p,
        round = ease(clamp((p - 0.2) / 0.6)),
        r = (S.r >= 1 ? Math.min(w, h) / 2 : S.r * U) * round; // starts as a sharp box, then rounds off
      ctx.save();
      ctx.globalAlpha = o * clamp(p * 3);
      if (S.k === "c") {
        // clay: soft drop shadow, matte fill, light from the top left, a darker underside, a rim light
        ctx.shadowColor = "rgba(0,0,0,.45)";
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 14;
        ctx.fillStyle = S.c;
        shapePath(x, y, w, h, r);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.clip();
        let g = ctx.createRadialGradient(
          x - w * 0.28,
          y - h * 0.32,
          0,
          x - w * 0.28,
          y - h * 0.32,
          Math.max(w, h) * 0.85,
        );
        g.addColorStop(0, "rgba(255,255,255,.55)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - w, y - h, w * 2, h * 2);
        g = ctx.createRadialGradient(
          x + w * 0.35,
          y + h * 0.45,
          0,
          x + w * 0.35,
          y + h * 0.45,
          Math.max(w, h) * 0.8,
        );
        g.addColorStop(0, "rgba(30,18,50,.35)");
        g.addColorStop(1, "rgba(30,18,50,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - w, y - h, w * 2, h * 2);
        ctx.strokeStyle = "rgba(255,255,255,.35)";
        ctx.lineWidth = 2;
        shapePath(x, y, w - 2, h - 2, Math.max(0, r - 1));
        ctx.stroke();
      } else {
        // glass: the colours behind, magnified and blurred, a frost, a sheen and a thin bright edge
        ctx.shadowColor = "rgba(0,0,0,.4)";
        ctx.shadowBlur = 30;
        ctx.shadowOffsetY = 12;
        ctx.fillStyle = "rgba(255,255,255,.07)";
        shapePath(x, y, w, h, r);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.save();
        ctx.clip();
        if (bgS) {
          const m = 1.25;
          ctx.globalAlpha *= 0.95;
          ctx.drawImage(bgS, x - x * m, y - y * m, W * m, H * m);
        }
        ctx.restore();
        ctx.save();
        shapePath(x, y, w, h, r);
        ctx.clip();
        ctx.fillStyle = "rgba(255,255,255,.09)";
        ctx.fillRect(x - w, y - h, w * 2, h * 2);
        const g = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 3, y + h / 2);
        g.addColorStop(0, "rgba(255,255,255,.28)");
        g.addColorStop(0.45, "rgba(255,255,255,.04)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - w, y - h, w * 2, h * 2);
        ctx.restore();
        ctx.strokeStyle = "rgba(255,255,255,.42)";
        ctx.lineWidth = 1;
        shapePath(x, y, w, h, r);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  /* "Design." itself: four typefaces in turn (Bauhaus-era geometric → Swiss grotesk → italic serif → brutalist mono),
     while its peach glow travels from the right, over the top, to the left. The word's box is locked to its normal
     size and each typeface is scaled down to fit inside it, so nothing else in the heading ever moves. */
  const DW = spans[4],
    FONT_AT = [0.9, 1.7, 2.5, 3.3],
    PR = document.createElement("i");
  PR.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  PR.setAttribute("aria-hidden", "true");
  let dwF = 0,
    dwOn = false,
    box = null;
  const PROPS = ["--gx", "--gy", "font-size", "width", "height", "padding-top", "box-sizing"];
  // Lock the word's box at its Satoshi size so nothing else on the line moves; each display font is then
  // sized to fit inside it (font-size, so background-clip:text still covers every glyph) and nudged so its
  // baseline sits on the heading's baseline.
  function lockBox() {
    DW.contains(PR) || DW.appendChild(PR);
    const r = DW.getBoundingClientRect();
    box = {
      w: r.width,
      h: r.height,
      b: PR.getBoundingClientRect().top - r.top,
    };
    Object.assign(DW.style, {
      boxSizing: "border-box",
      width: r.width + "px",
      height: r.height + "px",
    });
  }
  function fitWord() {
    if (!box) return;
    DW.style.fontSize = "";
    DW.style.paddingTop = "0px";
    const r = document.createRange();
    r.selectNodeContents(DW);
    const w = r.getBoundingClientRect().width,
      k = w > 0 ? Math.min(1, (box.w * 0.97) / w) : 1;
    DW.style.fontSize = k.toFixed(3) + "em";
    const top = DW.getBoundingClientRect().top;
    DW.style.paddingTop =
      Math.max(0, box.b - (PR.getBoundingClientRect().top - top)).toFixed(1) + "px";
  }
  function unlock() {
    DW.classList.remove("dz");
    DW.removeAttribute("data-f");
    PROPS.forEach((k) => DW.style.removeProperty(k));
    PR.remove();
    box = null;
  }
  function designWord(tm) {
    const on = tm.i === 4;
    if (!on) {
      if (dwOn) {
        unlock();
        dwOn = false;
        dwF = 0;
      }
      return;
    }
    const e = local(4, tm);
    if (!dwOn) {
      lockBox();
      DW.classList.add("dz");
      dwOn = true;
    }
    const f = FONT_AT.filter((a) => e >= a).length;
    if (f !== dwF) {
      dwF = f;
      f ? DW.setAttribute("data-f", f) : DW.removeAttribute("data-f");
      fitWord();
      DW.animate &&
        DW.animate(
          [
            {
              transform: "skewX(-6deg) scaleY(.88)",
              filter: "blur(3px)",
              opacity: 0.6,
            },
            { transform: "none", filter: "none", opacity: 1 },
          ],
          { duration: 260, easing: "cubic-bezier(.22,1,.36,1)" },
        );
    }
    const a = Math.PI * ease(clamp((e - 0.3) / 3.9));
    DW.style.setProperty("--gx", (50 + 62 * Math.cos(a)).toFixed(1) + "%");
    DW.style.setProperty("--gy", (50 - 95 * Math.sin(a)).toFixed(1) + "%");
  }
  if (!still && document.fonts)
    [
      '700 1em "St Bauhaus"',
      '400 1em "St Swiss"',
      'italic 400 1em "St Serif"',
      '700 1em "St Brutal"',
    ].forEach((f) => document.fonts.load(f, "Design.").catch(() => {}));
  addEventListener("resize", () => {
    if (dwOn) {
      const f = DW.getAttribute("data-f"),
        gx = DW.style.getPropertyValue("--gx"),
        gy = DW.style.getPropertyValue("--gy");
      unlock();
      lockBox();
      DW.classList.add("dz");
      DW.style.setProperty("--gx", gx);
      DW.style.setProperty("--gy", gy);
      f && DW.setAttribute("data-f", f);
      fitWord();
    }
  });

  // The beige light hops along the heading like a cursor: Support, GIS, Cloud and Code each left→right,
  // then Design (above) takes it from the right over the top back to the left, where Support picks it up.
  const GLOW_DIR = [1, 1, 1, 1];
  function glowWord(tm) {
    const i = tm.i;
    if (i > 3) return;
    const s = spans[i];
    s.classList.contains("gw") || s.classList.add("gw");
    const p = ease(clamp(local(i, tm) / (DUR[i] * 0.92))),
      d = GLOW_DIR[i],
      x = d > 0 ? -8 + 116 * p : 108 - 116 * p;
    s.style.setProperty("--gx", x.toFixed(1) + "%");
    s.style.setProperty("--gy", (50 - 22 * Math.sin(Math.PI * p)).toFixed(1) + "%");
  }
  let shown = -1;
  function words(i) {
    if (i === shown) return;
    shown = i;
    spans.forEach((s, j) => {
      s.className = j === i ? "a" : j === 3 ? "" : "o";
      if (j !== i && j < 4) {
        s.style.removeProperty("--gx");
        s.style.removeProperty("--gy");
      }
    });
  }

  const flat = (w) => (w === 3 && !GLX.pts) || ((w === 1 || w === 2) && !GLX.lines); // 2D contour versions, only without WebGL
  // the 2D layer: contour words, the 2D point fallback, labels, design layer
  function draw2d(t, tm) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const wS = weight(0, tm),
      wD = weight(4, tm);
    if (wD > 0) bezier(t, DS(local(4, tm)));
    const a = tm.prev,
      b = tm.i,
      k = tm.k,
      fa = k < 1 && flat(a),
      fb = flat(b);
    if (fa || fb) {
      const Wc = cols + 1;
      for (let j = 0; j <= rows; j++) {
        const y = (j * cs) / H;
        for (let i = 0; i <= cols; i++) {
          const x = (i * cs) / H;
          g[j * Wc + i] =
            fa && fb
              ? field(a, x, y, t) * (1 - k) + field(b, x, y, t) * k
              : field(fb ? b : a, x, y, t);
        }
      }
      ctx.lineCap = "round";
      const P = contours(g, cols, rows, cs, LEVELS);
      if (fa) stroke(a, P, LEVELS, 1 - k, t);
      if (fb) stroke(b, P, LEVELS, k, t);
    }
    if (wS > 0 && !GLX.pts) wave2d(t, wS);
    if (wD > 0) designLayer(t, wD);
    overlay(t, tm);
    // keep the words readable: soften the middle
    ctx.globalCompositeOperation = "destination-out";
    const gr = ctx.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, W * 0.5);
    gr.addColorStop(0, "rgba(0,0,0,.55)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    if (wD > 0) designBg(t, wD, dsNow.e - 1);
    const wK = weight(3, tm);
    if (wK > 0) codeLayer(t, wK, local(3, tm));
    if (!still) {
      glowWord(tm);
      designWord(tm);
    }
  }
  function draw3d(t, tm) {
    const wS = weight(0, tm),
      wG = weight(1, tm),
      wC = cloudW(tm),
      wK = weight(3, tm);
    if (wS > 0) cameraS(t, tm);
    if (wG > 0) cameraG(t, tm);
    if (wC > 0) cameraC(t, tm);
    if (wK > 0) cameraK(t, tm);
    GLX.draw(t, tm, wS, wG, wC, wK);
  }

  let raf = 0,
    visible = false,
    last = 0,
    last2d = 0,
    t = 0,
    ready = false,
    frozen = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    t += dt * SPEED;
    par.x += (par.tx - par.x) * 0.06;
    par.y += (par.ty - par.y) * 0.06;
    const tm = timing(t);
    words(tm.i);
    draw3d(t, tm); // 3D scenes every frame (smooth camera moves)…
    const busy =
      flat(tm.i) ||
      (tm.k < 1 && flat(tm.prev)) ||
      !GLX.pts ||
      tm.i === 4 ||
      (tm.prev === 4 && tm.k < 1); // …2D contours at ~30 fps, labels alone every frame
    if (!busy || now - last2d >= 32) {
      last2d = now;
      draw2d(t, tm);
    }
  }
  const start = () => {
    if (raf || still || frozen) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const stillFrame = () => draw2d(START[3] + MORPH, timing(START[3] + MORPH)); // Code: a calm 2D frame
  function init() {
    ready = true;
    colors();
    if (!still) GLX.init();
    resize();
    if (still) {
      stillFrame();
      return;
    }
    const tm = timing(t);
    words(tm.i);
    draw3d(t, tm);
    draw2d(t, tm);
    // build the cloud geometry while the browser is idle, before Cloud first comes in
    if (GLX.lines && !geo.clouds)
      (window.requestIdleCallback || setTimeout)(() => {
        if (!geo.clouds) geo.clouds = buildClouds();
      });
  }
  new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !ready) init();
      visible && !document.hidden ? start() : stop();
    },
    { rootMargin: "120px" },
  ).observe(sec);
  document.addEventListener("visibilitychange", () =>
    document.hidden || !visible ? stop() : start(),
  );
  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (!ready) return;
      resize();
      if (still) stillFrame();
      else {
        const tm = timing(t);
        draw3d(t, tm);
        draw2d(t, tm);
      }
    }, 150);
  });
  // ?st-t=<time units> freezes the film for screenshots: window.__stDraw(t) draws one exact frame
  if (location.search.includes("st-t=")) {
    window.__stDraw = (x) => {
      frozen = true;
      if (!ready) init();
      stop();
      const tm = timing(x);
      words(tm.i);
      draw3d(x, tm);
      draw2d(x, tm);
    };
    window.__stInfo = () => ({
      gis: geo.gis && geo.gis.n,
      clouds: geo.clouds && geo.clouds.n,
      points: GLX.n,
    });
    still || (t = +new URLSearchParams(location.search).get("st-t"));
  }
})();
