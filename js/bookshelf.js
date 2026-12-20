/* Skills easter egg. When Skills scrolls into view, books are thrown in from the left and right
   and pile up behind the frosted skill cards. "See the books" knocks the cards off the table,
   so the piles can be browsed; pointing at a spine shows the cover. */
(() => {
  const roles = document.querySelector("#skills .sk-roles"),
    btn = document.querySelector("#skills .bk-btn");
  if (!roles || !btn || !("animate" in Element.prototype)) return;
  // the button stays hidden until the first book lands
  btn.classList.add("bk-wait");
  let booted = false;
  function boot(openNow) {
    if (booted) return;
    booted = true;
    const badge = btn.querySelector("b"),
      cards = [...roles.querySelectorAll(".sk-role")];
    const mq = matchMedia("(prefers-reduced-motion: reduce)");

    /* Sizes: T textbook, H hardcover, P paperback, O O'Reilly. c spine colour, ink text, a band colour
     (taken from the covers in assets/covers where there is one). cv: cover file. sp: spine text.
     pt: the edition read, when it was a Portuguese one. */
    const piles = [
      {
        label: "Math & physics",
        type: "stack",
        sway: 11,
        books: [
          {
            t: "Calculus, Volume 1",
            sp: "Calculus I",
            a: "James Stewart",
            z: "T",
            c: "#1d3461",
            k: "#e0a526",
            cv: "calc1",
          },
          {
            t: "Calculus, Volume 2",
            sp: "Calculus II",
            a: "James Stewart",
            z: "T",
            c: "#3b2a5e",
            k: "#e0a526",
            cv: "calc2",
          },
          {
            t: "Fundamentals of Physics 1",
            sp: "Physics I",
            a: "Halliday, Resnick & Walker",
            s: "Halliday",
            z: "T",
            c: "#b8322a",
            k: "#f4efe6",
            cv: "physics1",
          },
          {
            t: "Fundamentals of Physics 2",
            sp: "Physics II",
            a: "Halliday, Resnick & Walker",
            s: "Halliday",
            z: "T",
            c: "#12707a",
            k: "#f4efe6",
            cv: "physics2",
          },
          {
            t: "Fundamentals of Physics 3",
            sp: "Physics III",
            a: "Halliday, Resnick & Walker",
            s: "Halliday",
            z: "T",
            c: "#4b2c7a",
            k: "#f4efe6",
            cv: "physics3",
          },
          {
            t: "Chemistry: The Central Science",
            sp: "Chemistry",
            a: "Brown, LeMay & Bursten",
            s: "Brown",
            z: "T",
            c: "#c2410c",
            k: "#1b1b1b",
            cv: "chemistry",
          },
        ],
      },
      {
        label: "Earth sciences",
        type: "stack",
        sway: 13,
        books: [
          {
            t: "Understanding Earth",
            a: "Grotzinger & Jordan",
            z: "T",
            c: "#2f5f8a",
            k: "#d9a441",
            cv: "understandingearth",
          },
          {
            t: "Earth: Portrait of a Planet",
            sp: "Portrait of a Planet",
            a: "Stephen Marshak",
            z: "T",
            c: "#1b3550",
            k: "#7fb3d5",
            cv: "portraitplanet",
          },
          {
            t: "Earth Science",
            a: "Tarbuck & Lutgens",
            z: "T",
            c: "#b4532a",
            k: "#f4e3c1",
            cv: "earthscience",
          },
          {
            t: "Manual of Mineral Science",
            sp: "Mineral Science",
            a: "Klein & Dutrow",
            z: "T",
            c: "#3d6b4f",
            k: "#e8d9a8",
            cv: "mineralscience",
          },
          {
            t: "Principles of Sedimentology and Stratigraphy",
            sp: "Sedimentology",
            a: "Sam Boggs Jr.",
            s: "Boggs",
            z: "T",
            c: "#c9a46a",
            k: "#3b2f22",
            cv: "sedimentology",
          },
          {
            t: "Structural Geology",
            a: "Haakon Fossen",
            z: "T",
            c: "#3b4a5a",
            k: "#e07a2f",
            cv: "structuralgeology",
          },
          {
            t: "Principles of Igneous and Metamorphic Petrology",
            sp: "Petrology",
            a: "John D. Winter",
            z: "T",
            c: "#262626",
            k: "#c0392b",
            cv: "petrology",
          },
          {
            t: "Sedimentary Rocks in the Field",
            sp: "Sedimentary Rocks",
            a: "Maurice E. Tucker",
            z: "P",
            c: "#d08a3a",
            k: "#2b1d10",
            cv: "sedimentaryrocks",
          },
          {
            t: "Geographic Information Science & Systems",
            sp: "GIS & Science",
            a: "Longley et al.",
            s: "Longley",
            z: "T",
            c: "#2a6fb0",
            k: "#ffffff",
            cv: "gisscience",
          },
          {
            t: "Bachelor’s thesis in Geology (2016)",
            sp: "Bachelor’s thesis",
            a: "Mateus Machado Morgado",
            s: "Morgado",
            z: "H",
            c: "#1b2433",
            ink: "#d8b45a",
            k: "#d8b45a",
            cv: "thesis",
            own: 1,
          },
        ],
      },
      {
        label: "Code, cloud & testing",
        type: "row",
        books: [
          {
            t: "Claude Code: Up and Running",
            sp: "Claude Code",
            a: "Ken Kousen",
            z: "O",
            c: "#f7f7f4",
            ink: "#111111",
            k: "#c8102e",
            cv: "claudecode",
          },
          {
            t: "AWS Cookbook",
            a: "John Culkin, Mike Zazon & James Ferguson",
            s: "Culkin",
            z: "O",
            c: "#f7f7f4",
            ink: "#111111",
            k: "#c8102e",
            cv: "aws",
          },
          {
            t: "AWS for Solutions Architects",
            sp: "AWS Solutions Architects",
            a: "Saurabh Shrivastava et al.",
            s: "Shrivastava",
            z: "O",
            c: "#1f2a36",
            ink: "#ffffff",
            k: "#ff9900",
            cv: "awssa",
          },
          {
            t: "AZ-900 Microsoft Azure Fundamentals Study Guide",
            sp: "AZ-900 Study Guide",
            a: "Exam study guide, 6th edition (2024)",
            s: "AZ-900",
            z: "O",
            c: "#b3121b",
            ink: "#ffffff",
            k: "#ffffff",
            cv: "az900",
          },
          {
            t: "Software Testing: An ISTQB-BCS Certified Tester Foundation Guide",
            sp: "Software Testing",
            a: "Brian Hambling et al.",
            s: "Hambling",
            z: "O",
            c: "#4a2a72",
            ink: "#ffffff",
            k: "#e6c34a",
            cv: "istqbbcs",
          },
          {
            t: "ISTQB Certified Tester Foundation Level: A Self-Study Guide",
            sp: "ISTQB Foundation",
            a: "Lucjan Stapp, Adam Roman & Michaël Pilaeten",
            s: "Stapp",
            z: "O",
            c: "#1e5aa8",
            ink: "#ffffff",
            k: "#ffffff",
            cv: "istqbself",
          },
          {
            t: "Introduction to Software Testing",
            sp: "Intro to Testing",
            a: "Panagiotis Leloudas",
            s: "Leloudas",
            z: "O",
            c: "#f2c300",
            ink: "#111111",
            k: "#111111",
            cv: "introtesting",
          },
          {
            t: "EU AI Act (KI-Verordnung)",
            sp: "EU AI Act",
            a: "Regulation (EU) 2024/1689",
            s: "EU",
            z: "H",
            c: "#003399",
            ink: "#ffffff",
            k: "#ffcc00",
            cv: "euaiact",
            lie: 1,
          },
        ],
      },
      {
        label: "Conversation starters & training",
        type: "heap",
        books: [
          {
            t: "Starting Strength",
            a: "Mark Rippetoe",
            z: "T",
            c: "#00a3e4",
            ink: "#ffffff",
            k: "#d0312d",
            cat: "Training",
            cv: "startingstrength",
          },
          {
            t: "The Muscle Ladder",
            sp: "Muscle Ladder",
            a: "Jeff Nippard",
            z: "P",
            c: "#121013",
            ink: "#f4f1ec",
            k: "#f2c230",
            cat: "Training",
            cv: "muscleladder",
          },
          {
            t: "Science and Development of Muscle Hypertrophy",
            sp: "Muscle Hypertrophy",
            a: "Brad Schoenfeld",
            z: "T",
            c: "#9e1b1b",
            ink: "#ffffff",
            k: "#111111",
            cat: "Training",
            cv: "hypertrophy",
          },
          {
            t: "The Courage to Be Disliked",
            a: "Ichiro Kishimi & Fumitake Koga",
            s: "Kishimi",
            z: "P",
            c: "#f4f3ee",
            ink: "#1d2a52",
            k: "#4c7a4c",
            cv: "courage",
          },
          {
            t: "Determined",
            a: "Robert M. Sapolsky",
            z: "H",
            c: "#0d1614",
            ink: "#f1e9dc",
            k: "#c0442c",
            cv: "determined",
          },
          {
            t: "Antifragile",
            pt: "Antifrágil",
            a: "Nassim Nicholas Taleb",
            z: "P",
            c: "#f6f4ef",
            ink: "#a8322d",
            k: "#a8322d",
            cv: "antifragile",
          },
          {
            t: "The Creative Act",
            pt: "O Ato Criativo",
            a: "Rick Rubin",
            z: "H",
            c: "#aeb5bd",
            ink: "#111111",
            k: "#111111",
            cv: "creativeact",
          },
          {
            t: "Homo Deus",
            a: "Yuval Noah Harari",
            z: "H",
            c: "#f3efe6",
            ink: "#111111",
            k: "#d2402b",
            cv: "homodeus",
          },
          {
            t: "21 Lessons for the 21st Century",
            a: "Yuval Noah Harari",
            z: "H",
            c: "#d2d1d7",
            ink: "#111111",
            k: "#c8102e",
            cv: "21",
          },
          {
            t: "Building a Second Brain",
            a: "Tiago Forte",
            z: "H",
            c: "#fcfaf0",
            ink: "#222222",
            k: "#e0533c",
            cv: "brain2",
          },
          {
            t: "Talking to Strangers",
            a: "Malcolm Gladwell",
            z: "H",
            c: "#f0a174",
            ink: "#2a1a12",
            k: "#34231c",
            cv: "strangers",
          },
          {
            t: "Born a Crime",
            a: "Trevor Noah",
            z: "P",
            c: "#84a3c8",
            ink: "#10223a",
            k: "#f3c13a",
            cv: "noah",
          },
          {
            t: "The Book of Eels",
            a: "Patrik Svensson",
            z: "P",
            c: "#e8f1ef",
            ink: "#1d3b44",
            k: "#2a5a6a",
            cv: "eels",
          },
          {
            t: "Everything Is Tuberculosis",
            a: "John Green",
            z: "H",
            c: "#eedf7f",
            ink: "#3a2a12",
            k: "#ad825e",
            cv: "tb",
          },
          {
            t: "Breath",
            a: "James Nestor",
            z: "P",
            c: "#f2e45c",
            ink: "#1d1b10",
            k: "#7fb3a0",
            cv: "breath",
          },
          {
            t: "Protocols",
            a: "Andrew D. Huberman",
            z: "H",
            c: "#fbf6f0",
            ink: "#1aa6e6",
            k: "#f05a28",
            cv: "protocols",
          },
          {
            t: "The Economics of Inequality",
            pt: "A economia da desigualdade",
            a: "Thomas Piketty",
            z: "P",
            c: "#fefef7",
            ink: "#1f4f63",
            k: "#1f4f63",
            cv: "piketty",
          },
          {
            t: "Salt, Fat, Acid, Heat",
            a: "Samin Nosrat",
            z: "H",
            c: "#ffffff",
            ink: "#e0533c",
            k: "#2f8f6b",
            cv: "saltfat",
          },
          {
            t: "Letters to a Young Poet",
            a: "Rainer Maria Rilke",
            z: "P",
            c: "#ded9d5",
            ink: "#1f8fc6",
            k: "#1f8fc6",
            cv: "rilke",
          },
          {
            t: "Rising Strong",
            a: "Brené Brown",
            z: "P",
            c: "#fbfaf5",
            ink: "#1b1916",
            k: "#d9822b",
            cv: "rising",
          },
          {
            t: "Deutsche Grammatik kompakt",
            sp: "Grammatik kompakt",
            a: "German grammar reference",
            s: "Deutsch",
            z: "P",
            c: "#f3d03e",
            ink: "#111111",
            k: "#c8102e",
            cv: "grammatik",
          },
          {
            t: "A Life in Lyrics: The Official Creative Legacy of Freddie Mercury",
            sp: "A Life in Lyrics",
            a: "Freddie Mercury & Mary Austin",
            s: "Mercury",
            z: "H",
            c: "#141414",
            ink: "#e8c76a",
            k: "#e8c76a",
            cv: "freddie",
          },
        ],
      },
      {
        label: "Novels",
        type: "row",
        books: [
          {
            t: "The Posthumous Memoirs of Brás Cubas",
            pt: "Memórias Póstumas de Brás Cubas",
            sp: "Brás Cubas",
            a: "Machado de Assis",
            s: "Machado",
            z: "P",
            c: "#2a0a06",
            ink: "#e9d9b8",
            k: "#3e6b3a",
            cv: "brascubas",
          },
          {
            t: "Convenience Store Woman",
            pt: "Querida Konbini",
            a: "Sayaka Murata",
            z: "P",
            c: "#b8162c",
            ink: "#ffffff",
            k: "#3a5fd0",
            cv: "konbini",
          },
          {
            t: "A Little Life",
            pt: "Uma Vida Pequena",
            a: "Hanya Yanagihara",
            z: "H",
            c: "#5c6979",
            ink: "#ffffff",
            k: "#c9b88a",
            cv: "littlelife",
            thick: 1,
          },
          {
            t: "Americanah",
            pt: "Americanah",
            a: "Chimamanda Ngozi Adichie",
            s: "Adichie",
            z: "P",
            c: "#123f78",
            ink: "#ffffff",
            k: "#c8102e",
            cv: "americanah",
          },
          {
            t: "Normal People",
            a: "Sally Rooney",
            z: "P",
            c: "#a9a52e",
            ink: "#ffffff",
            k: "#f2efc4",
            cv: "normalpeople",
          },
          {
            t: "Slow Horses",
            a: "Mick Herron",
            z: "P",
            c: "#1a8a5f",
            ink: "#ffffff",
            k: "#f3e600",
            cv: "slowhorses",
          },
          {
            t: "Who They Was",
            a: "Gabriel Krauze",
            z: "P",
            c: "#f4f4f2",
            ink: "#111111",
            k: "#111111",
            cv: "whotheywas",
            lie: 1,
          },
          {
            t: "Who Killed My Father",
            a: "Édouard Louis",
            z: "P",
            c: "#212433",
            ink: "#e9e4dc",
            k: "#8a8790",
            cv: "whokilled",
            lie: 1,
          },
          {
            t: "Jantar Secreto",
            pt: "Jantar Secreto",
            a: "Raphael Montes",
            z: "P",
            c: "#f7f5f2",
            ink: "#b3141c",
            k: "#b3141c",
            cv: "jantar",
            lie: 1,
          },
          {
            t: "The Alchemist",
            a: "Paulo Coelho",
            z: "P",
            c: "#e8a33d",
            ink: "#3a1f0b",
            k: "#8a3b12",
            cv: "alchemist",
          },
        ],
      },
    ];

    const rnd = (s, n = 0) => {
      let h = 2166136261 ^ n;
      for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
      h ^= h >>> 13;
      h = Math.imul(h, 2246822507);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const lum = (hex) => {
      const v = [1, 3, 5].map((i) => {
        const c = parseInt(hex.substr(i, 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
    };
    const esc = (s) =>
      s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const short = (a) =>
      a
        .split(/,|&| et al/)[0]
        .trim()
        .split(" ")
        .filter((w) => !/^(Jr\.?|Dr)$/.test(w))
        .pop();
    // spine length (book height) and thickness, in design pixels
    const DIM = {
      T: [196, 8, 33, 9],
      H: [168, 10, 27, 9],
      P: [146, 12, 22, 8],
      O: [166, 4, 30, 6],
    };

    const stage = document.createElement("div");
    stage.className = "bk-stage";
    stage.id = "bkStage";
    stage.setAttribute("aria-label", "Books I study and read");
    roles.prepend(stage);
    const all = [];
    piles.forEach((P, pi) => {
      const ul = document.createElement("ul");
      ul.className = "bk-pile";
      P.books.forEach((b) => {
        const r = (k) => rnd(b.t, k),
          d = DIM[b.z];
        b.len = d[0] + r(1) * d[1];
        b.th = Math.round(d[2] + r(2) * d[3]) + (b.thick ? 14 : 0);
        b.ink = b.ink || (lum(b.c) > 0.36 ? "#14151A" : "#FFFFFF");
      });
      let W = 0,
        H = 0;
      if (P.type === "heap") {
        /* a little mountain: the bigger books end up at the bottom, every later one lands wherever
         it is dropped, rests on whatever is under its two ends, and tilts to match */
        const list = [...P.books].sort(
          (a, b) => b.len * b.th + rnd(b.t, 5) * 1800 - (a.len * a.th + rnd(a.t, 5) * 1800),
        );
        const n = list.length;
        W = Math.round(
          Math.max(
            Math.sqrt(list.reduce((m, b) => m + b.len * b.th, 0)) * 1.65,
            Math.max(...list.map((b) => b.len)) * 1.9,
          ),
        );
        const hm = new Float32Array(W + 1),
          top = (a, z) => {
            let m = 0;
            for (let x = Math.max(0, Math.floor(a)); x <= Math.min(W, Math.ceil(z)); x++)
              m = Math.max(m, hm[x]);
            return m;
          };
        list.forEach((b, i) => {
          const r = (k) => rnd(b.t, k),
            w = b.len;
          // drop near a random spot, then let it slide to the steadiest of a few nearby resting places
          const spread = (W - w) * (1 - (0.55 * i) / n),
            aim = W / 2 + (r(3) - 0.5) * spread;
          let best = null;
          for (let k = 0; k < 7; k++) {
            const cx = Math.min(
              W - w / 2,
              Math.max(w / 2, aim + (k ? (rnd(b.t, 20 + k) - 0.5) * w * 0.9 : 0)),
            );
            const hl = top(cx - w / 2 + 2, cx),
              hr = top(cx, cx + w / 2 - 2),
              score = Math.abs(hl - hr) * 1.6 + Math.max(hl, hr) * 0.35 + Math.abs(cx - aim) * 0.15;
            if (!best || score < best.score) best = { cx, hl, hr, score };
          }
          const { cx, hl, hr } = best,
            x0 = cx - w / 2;
          let d = hl - hr;
          const max = Math.tan((11 * Math.PI) / 180) * w;
          if (Math.abs(d) > max) d = Math.sign(d) * max;
          const base = Math.max(hl, hr) - Math.abs(d) / 2; // the low end hangs down, but never below what it rests on
          const rot = (Math.atan2(d, w) * 180) / Math.PI + (r(4) - 0.5) * 3;
          Object.assign(b, {
            w,
            h: b.th,
            x: x0,
            y: base,
            rf: rot,
            ly: 0,
            fore: b.z !== "T" && r(6) < 0.22,
          });
          for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W, Math.ceil(x0 + w)); x++) {
            const f = (x - x0) / w;
            hm[x] = Math.max(hm[x], base + d / 2 - d * f + b.th);
          }
        });
        H = Math.max(...hm);
        P.H = H;
        P.books = list;
      } else if (P.type === "stack") {
        // wider books tend to end up lower, but not always: it is a pile, not a shelf
        const list = [...P.books].sort(
          (a, b) => b.len + rnd(b.t, 5) * 40 - (a.len + rnd(a.t, 5) * 40),
        );
        // the pile sways as it grows, like a real stack nobody straightened
        const sway = P.sway || 8,
          seed = rnd(P.label, 1) * 6;
        W = Math.max(...list.map((b) => b.len)) + 2 * sway + 44;
        list.forEach((b, i) => {
          const r = (k) => rnd(b.t, k),
            jut = r(9) > 0.72;
          Object.assign(b, {
            w: b.len,
            h: b.th,
            x: (W - b.len) / 2 + Math.sin(i * 0.55 + seed) * sway + (r(3) - 0.5) * (jut ? 64 : 28),
            y: H,
            rf: (r(4) - 0.5) * (jut ? 17 : 8.5),
            ly: 0,
            fore: b.z !== "T" && r(6) < 0.24,
          });
          H += b.th;
        });
        P.H = H;
        P.books = list;
      } else {
        let x = 6;
        const ups = P.books.filter((b) => !b.lie),
          lies = P.books.filter((b) => b.lie);
        P.books = ups.concat(lies);
        ups.forEach((b, i) => {
          const r = (k) => rnd(b.t, k),
            last = i === ups.length - 1 && ups.length > 3;
          const w = b.th,
            h = b.len * (b.z === "O" ? 1 : 0.96);
          if (last) {
            // the last one leans on its neighbour
            const q = ups[i - 1],
              th = (15 * Math.PI) / 180,
              cx = x + w / 2 / Math.cos(th) + q.h * 0.92 * Math.tan(th);
            Object.assign(b, {
              w,
              h,
              x: cx - w / 2,
              y: 0,
              rf: -15,
              ly: (w / 2) * Math.sin(th),
            });
            x = cx + (w / 2) * Math.cos(th) + 4;
          } else {
            Object.assign(b, { w, h, x, y: 0, rf: (r(4) - 0.5) * 3, ly: 0 });
            x += w + 1 + r(7) * 4;
          }
          H = Math.max(H, h);
        });
        W = x + 6;
        let prev = null;
        lies.forEach((b) => {
          const r = (k) => rnd(b.t, k);
          // lie across the books to the right of the tallest one, resting on the highest of them
          const ti = ups.indexOf(ups.reduce((m, u) => (u.h > m.h ? u : m)));
          let rest = ups.slice(ti + 1, -1);
          if (!rest.length) rest = ups.filter((u, j) => j !== ti && j < ups.length - 1);
          const bx = prev
            ? prev.x + (r(3) - 0.5) * 30
            : Math.min(rest[0].x + 2 + r(3) * 10, W - b.len - 6);
          const under = prev
            ? prev.y + prev.h
            : Math.max(
                0,
                ...rest.filter((u) => u.x < bx + b.len && u.x + u.w > bx).map((u) => u.h),
              );
          Object.assign(b, {
            w: b.len,
            h: b.th,
            x: bx,
            y: under,
            rf: (r(4) - 0.5) * 7,
            ly: 0,
          });
          prev = b;
          H = Math.max(H, b.y + b.h);
        });
        P.H = H;
      }
      ul.style.setProperty("--pw", W.toFixed(1));
      ul.style.setProperty("--ph", H.toFixed(1));
      P.books.forEach((b) => {
        const li = document.createElement("li"),
          up = P.type === "row" && !b.lie;
        li.className =
          "bk-b" + (up ? " up" : "") + " v" + Math.floor(rnd(b.t, 8) * 3) + (b.fore ? " fore" : "");
        const fs = up ? Math.min(b.w * 0.4, 13) : Math.min(b.h * 0.42, 14);
        li.style.cssText = `--x:${b.x.toFixed(1)};--y:${b.y};--w:${b.w.toFixed(1)};--h:${b.h.toFixed(1)};--r:${b.rf.toFixed(2)};--ly:${b.ly.toFixed(2)};--fs:${fs.toFixed(1)};--c:${b.c};--ink:${b.ink};--a:${b.k}`;
        li.innerHTML =
          `<span class="bk-t">${esc(b.sp || b.pt || b.t)}</span>` +
          ((up ? b.w >= 24 : b.h >= 24)
            ? `<span class="bk-a">${esc(b.s || short(b.a))}</span>`
            : "");
        li.setAttribute("aria-label", `${b.t} by ${b.a}`);
        Object.assign(b, {
          el: li,
          ul,
          pile: pi,
          group: b.cat || P.label || piles[pi - 1].label,
        });
        ul.append(li);
        all.push(b);
      });
      P.ul = ul;
      P.W = W;
      if (P.label) {
        const l = document.createElement("li");
        l.className = "bk-label";
        l.setAttribute("aria-hidden", "true");
        l.textContent = P.label;
        ul.append(l);
      }
      stage.append(ul);
    });
    const total = all.length;

    // fit the scene to the cards' area: one row on wide screens, wrapped rows on narrow ones
    const fit = () => {
      const w = stage.clientWidth,
        narrow = w < 900;
      stage.classList.toggle("narrow", narrow);
      const room = roles.clientHeight - 70,
        tall = Math.max(...piles.map((p) => p.H));
      const s = narrow
        ? Math.min(1, (w - 8) / 470)
        : Math.min(1.3, (w - 32) / (piles.reduce((n, p) => n + p.W, 0) + 70), room / tall);
      stage.style.setProperty("--s", s.toFixed(3));
    };
    fit();
    addEventListener("resize", fit, { passive: true });

    /* cover card */
    const pop = document.createElement("div");
    pop.className = "bk-pop";
    pop.setAttribute("aria-hidden", "true");
    stage.append(pop);
    let on = null;
    const show = (b) => {
      if (on) on.el.classList.remove("on");
      on = b;
      if (!b) {
        pop.classList.remove("show");
        return;
      }
      b.el.classList.add("on");
      const tag = b.own
        ? "My own, from my geology degree"
        : b.pt
          ? `Read in Portuguese${b.pt !== b.t ? ": " + esc(b.pt) : ""}`
          : esc(b.group);
      pop.style.setProperty("--c", b.c);
      pop.style.setProperty("--ink", b.ink);
      pop.style.setProperty("--a", b.k);
      pop.innerHTML = `<figure>${b.cv ? `<img src="assets/covers/${b.cv}.webp" alt="" decoding="async">` : `<div class="bk-fb"><b>${esc(b.t)}</b><span>${esc(b.a)}</span></div>`}</figure><p><b>${esc(b.t)}</b>${esc(b.a)}<small>${tag}</small></p>`;
      const sr = stage.getBoundingClientRect(),
        br = b.el.getBoundingClientRect(),
        half = pop.offsetWidth / 2 + 4;
      pop.style.left =
        Math.min(Math.max(br.left + br.width / 2 - sr.left, half), sr.width - half) + "px";
      pop.style.top = br.top - sr.top - 10 + "px";
      requestAnimationFrame(() => pop.classList.add("show"));
    };
    all.forEach((b) => {
      b.el.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") show(b);
      });
      b.el.addEventListener("click", (e) => {
        e.stopPropagation();
        show(on === b ? null : b);
      });
      b.el.addEventListener("focus", () => show(b));
    });
    stage.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") show(null);
    });
    stage.addEventListener("focusout", (e) => {
      if (!stage.contains(e.relatedTarget)) show(null);
    });
    document.addEventListener("click", () => {
      if (on) show(null);
    });

    /* the throw: each book flies in on a parabola from the nearer side, lands on its spot,
     bounces a little and wobbles back to rest */
    let landed = 0;
    const setCount = (n) => {
      badge.textContent = n;
      if (n) btn.classList.remove("bk-wait");
    };
    const dust = (b) => {
      [-1, 1].forEach((d) => {
        const s = document.createElement("span");
        s.className = "bk-dust";
        s.style.cssText = `left:calc((${b.x + b.w / 2} + ${d} * ${b.w / 2}) * var(--s) * 1px);bottom:calc(${b.y} * var(--s) * 1px)`;
        b.ul.append(s);
        s.animate(
          [
            { transform: "translateX(0) scale(.4)", opacity: 0.5 },
            { transform: `translate(${d * 26}px,-8px) scale(1.8)`, opacity: 0 },
          ],
          { duration: 560, easing: "cubic-bezier(.2,.7,.3,1)" },
        ).onfinish = () => s.remove();
      });
    };
    const active = new Set(),
      G = 2400;
    let raf = 0,
      last = 0;
    const pose = (b) =>
      `translate(${b.px.toFixed(1)}px,${(-b.py - b.ly * b.s).toFixed(1)}px) rotate(${b.rot.toFixed(2)}deg)`;
    const step = (now) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      for (const b of active) {
        const t = (now - b.t0) / 1000;
        if (t < 0) continue;
        if (b.el.classList.contains("wait")) b.el.classList.remove("wait");
        if (!b.hit) {
          if (t < b.T) {
            const f = 1 - t / b.T;
            b.px = b.sx + b.vx * t;
            b.py = b.sy + b.vy * t - (G * t * t) / 2;
            b.rot = b.rf + b.spin * f;
            b.el.style.transform = pose(b);
            continue;
          }
          // touchdown
          const v = G * b.T - b.vy;
          b.hit = 1;
          b.px = 0;
          b.py = 0;
          b.rot = b.rf;
          b.vr = (b.spin > 0 ? 1 : -1) * Math.min(v, 1400) * 0.016;
          b.pvx = b.vx * 0.1;
          b.pv = 0;
          b.el.classList.remove("fly");
          setCount(++landed);
          if (v > 500) dust(b);
          if (v > 300) {
            b.pv = v * 0.22;
          }
          const u = b.below;
          if (u && u.hit) {
            u.vr += (rnd(b.t, 9) - 0.5) * Math.min(v, 1400) * 0.011;
            active.add(u);
          }
        }
        // after touchdown: small vertical bounces, a short slide and a damped wobble
        if (b.pv || b.py > 0) {
          b.pv -= G * dt;
          b.py += b.pv * dt;
          if (b.py <= 0) {
            b.py = 0;
            b.pv = -b.pv > 260 ? -b.pv * 0.2 : 0;
          }
        }
        b.pvx += (-260 * b.px - 26 * b.pvx) * dt;
        b.px += b.pvx * dt;
        b.vr += (-210 * (b.rot - b.rf) - 16 * b.vr) * dt;
        b.rot += b.vr * dt;
        if (
          !b.pv &&
          b.py === 0 &&
          Math.abs(b.px) < 0.05 &&
          Math.abs(b.pvx) < 0.5 &&
          Math.abs(b.rot - b.rf) < 0.03 &&
          Math.abs(b.vr) < 0.05
        ) {
          active.delete(b);
          b.el.style.transform = "";
          continue;
        }
        b.el.style.transform = pose(b);
      }
      raf = active.size ? requestAnimationFrame(step) : 0;
    };
    let thrown = false;
    const place = () => {
      all.forEach((b) => {
        b.el.classList.remove("wait", "fly");
        b.el.style.transform = "";
      });
      landed = total;
      setCount(total);
    };
    const throwBooks = () => {
      if (thrown) return;
      thrown = true;
      if (mq.matches) {
        place();
        return;
      }
      const sr = stage.getBoundingClientRect(),
        mid = sr.left + sr.width / 2,
        s = parseFloat(stage.style.getPropertyValue("--s")) || 1;
      // pile by pile, bottom first, alternating so that left and right piles grow together
      const order = [];
      const rows = piles.map((p) => p.books.slice());
      const seq = piles
        .map((p, i) => i)
        .sort(
          (a, b) =>
            Math.abs(piles[a].ul.getBoundingClientRect().left + (piles[a].W * s) / 2 - mid) -
            Math.abs(piles[b].ul.getBoundingClientRect().left + (piles[b].W * s) / 2 - mid),
        )
        .reverse();
      for (let k = 0; order.length < total; k++)
        seq.forEach((i) => {
          if (rows[i][k]) order.push(rows[i][k]);
        });
      piles.forEach((p) =>
        p.books.forEach((b, i) => {
          b.below = p.type !== "row" || b.lie ? p.books[i - 1] : null;
        }),
      );
      const now = performance.now(),
        vw = document.documentElement.clientWidth;
      let first = Infinity;
      const lastIn = new Map();
      order.forEach((b, i) => {
        const r = b.el.getBoundingClientRect(),
          cx = r.left + r.width / 2,
          q = (k) => rnd(b.t, k);
        const from = q(13) < 0.36 ? "top" : q(14) < 0.5 ? "left" : "right";
        let sx, sy, T, spin;
        if (from === "top") {
          // dropped from above, drifting a little sideways
          sx = (q(15) - 0.5) * Math.min(520, vw * 0.5);
          sy = Math.max(220, r.top - sr.top + r.height + 160 + q(16) * 260);
          T = Math.min(1.2, Math.sqrt((2 * sy) / G) * 1.05);
          spin = (q(12) < 0.5 ? -1 : 1) * (70 + q(17) * 230);
        } else {
          // thrown in from a side, starting anywhere between the top and the middle of the stage
          const side = from === "left" ? -1 : 1;
          sx = side < 0 ? -cx - r.width / 2 - 80 : vw - cx + r.width / 2 + 80;
          sy = Math.max(60, r.top - (sr.top - 120 + sr.height * q(11) * 0.6));
          T = Math.min(1.4, 0.75 + Math.abs(sx) / 2400 + q(18) * 0.2);
          spin = side * (180 + q(12) * 420);
        }
        // landing times loosely shuffled, but a book never lands before the one it rests on
        let land = i * 0.07 + q(19) * 0.35;
        const prev = lastIn.get(b.ul);
        if (prev !== undefined) land = Math.max(land, prev + 0.09);
        lastIn.set(b.ul, land);
        Object.assign(b, {
          s,
          sx,
          sy,
          T,
          vx: -sx / T,
          vy: ((G * T * T) / 2 - sy) / T,
          spin,
          hit: 0,
          pv: 0,
          px: sx,
          py: sy,
          rot: 0,
          vr: 0,
          pvx: 0,
          land,
        });
        first = Math.min(first, land - T);
      });
      order.forEach((b) => {
        b.t0 = now + (b.land - b.T - first) * 1000;
        b.el.classList.add("fly");
        active.add(b);
      });
      if (!raf) {
        last = now;
        raf = requestAnimationFrame(step);
      }
    };

    /* "See the books": the cards tip over and drop off the bottom of the section; clicking again brings them back */
    let open = false,
      anims = [];
    const setOpen = (v) => {
      open = v;
      btn.setAttribute("aria-pressed", v);
      roles.classList.toggle("bk-on", v);
      all.forEach((b) => (b.el.tabIndex = v ? 0 : -1));
      if (!v) show(null);
      anims.forEach((a) => a.cancel());
      anims = [];
      const sec = roles.closest("section").getBoundingClientRect();
      cards.forEach((c, i) => {
        const dir = i % 2 ? 1 : -1,
          dist = sec.bottom - c.getBoundingClientRect().top + 80,
          rot = dir * (16 + i * 5);
        if (v) {
          c.inert = true;
          const a = mq.matches
            ? c.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 250,
                fill: "forwards",
              })
            : c.animate(
                [
                  { transform: "none", opacity: 1 },
                  {
                    transform: `translateY(-14px) rotate(${-dir * 2.5}deg)`,
                    offset: 0.16,
                    easing: "cubic-bezier(.5,0,.95,.5)",
                  },
                  {
                    transform: `translateY(${dist * 0.8}px) rotate(${rot * 0.8}deg)`,
                    opacity: 1,
                    offset: 0.82,
                  },
                  {
                    transform: `translateY(${dist}px) rotate(${rot}deg)`,
                    opacity: 0,
                  },
                ],
                { duration: 1050 + i * 80, delay: i * 120, fill: "forwards" },
              );
          anims.push(a);
        } else {
          c.inert = false;
          anims.push(
            mq.matches
              ? c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 })
              : c.animate(
                  [
                    {
                      transform: `translateY(${dist}px) rotate(${rot}deg)`,
                      opacity: 0,
                    },
                    {
                      transform: `translateY(${dist * 0.5}px) rotate(${rot * 0.4}deg)`,
                      opacity: 1,
                      offset: 0.3,
                    },
                    { transform: "none", opacity: 1 },
                  ],
                  {
                    duration: 850,
                    delay: (cards.length - 1 - i) * 90,
                    easing: "cubic-bezier(.2,1.2,.35,1)",
                    fill: "backwards",
                  },
                ),
          );
        }
      });
    };
    btn.addEventListener("click", () => {
      if (!thrown) throwBooks();
      setOpen(!open);
    });
    document.addEventListener("bookshelf:open", () => {
      if (!thrown) throwBooks();
      if (!open) setOpen(true);
    });
    all.forEach((b) => {
      b.el.tabIndex = -1;
    });

    if (openNow) {
      throwBooks();
      setOpen(true);
      return;
    }
    if (!("IntersectionObserver" in window) || mq.matches) {
      place();
      return;
    }
    all.forEach((b) => b.el.classList.add("wait"));
    // Trigger only once the visitor has passed the top of Skills and 04 Languages (.lg-grid) is in view
    const langGrid =
      document.querySelector("#sprachen .lg-grid") || document.getElementById("sprachen") || roles;
    const check = () => {
      if (thrown) {
        removeEventListener("scroll", check);
        removeEventListener("resize", check);
        return;
      }
      const r = langGrid.getBoundingClientRect(),
        vh = innerHeight;
      const pastTop = roles.getBoundingClientRect().top < vh * 0.12;
      const langReady = innerWidth < 700 ? r.top < vh * 0.85 : r.bottom <= vh + 24;
      if (pastTop && langReady) {
        removeEventListener("scroll", check);
        removeEventListener("resize", check);
        throwBooks();
      }
    };
    addEventListener("scroll", check, { passive: true });
    addEventListener("resize", check, { passive: true });
    check();
  }
  const sec = document.getElementById("skills") || roles;
  btn.addEventListener(
    "click",
    () => {
      if (!booted) boot(true);
    },
    { once: true },
  );
  document.addEventListener(
    "bookshelf:open",
    () => {
      if (!booted) boot(true);
    },
    { once: true },
  );
  if ("IntersectionObserver" in window) {
    const pre = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          pre.disconnect();
          boot(false);
        }
      },
      { rootMargin: "500px" },
    );
    pre.observe(sec);
  } else boot(false);
})();
