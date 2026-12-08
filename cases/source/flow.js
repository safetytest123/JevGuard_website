// Flow engine: one persistent workspace, every visual a pure function of time t.
// A case page builds its DOM, then registers timeline entries with the helpers below and calls FLOW.start(duration).
// render.py calls window.render(t) frame by frame; opening the page in a browser plays it (space = pause, arrows = seek).
(function () {
  const Q = (s) => (typeof s === "string" ? Array.from(document.querySelectorAll(s)) : [s]);
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const tw = [];
  const caps = [];
  const F = {};

  // opacity in [a, z) with short fades
  F.show = (sel, a, z = 1e9, d = 0.45) => Q(sel).forEach((el) => {
    el.style.opacity = 0;
    tw.push((t) => {
      const o = ease((t - a) / d) * (1 - ease((t - z) / d));
      el.style.opacity = o;
      el.style.visibility = o > 0.001 ? "visible" : "hidden";
    });
  });
  // like show, but the element takes no space before a (for growing logs)
  F.line = (sel, a, z = 1e9, d = 0.35) => Q(sel).forEach((el) => {
    tw.push((t) => {
      const on = t >= a && t < z + d;
      el.style.display = on ? "" : "none";
      el.style.opacity = ease((t - a) / d) * (1 - ease((t - z) / d));
    });
  });
  // class toggled on inside [a, z)
  F.on = (sel, a, z = 1e9, cls = "on") => Q(sel).forEach((el) => {
    tw.push((t) => el.classList.toggle(cls, t >= a && t < z));
  });
  // typewriter (keeps the element's text as the source)
  F.type = (sel, a, cps = 38) => Q(sel).forEach((el) => {
    const full = el.textContent;
    tw.push((t) => {
      const n = Math.max(0, Math.min(full.length, Math.floor((t - a) * cps)));
      el.textContent = t < a ? "" : full.slice(0, n);
      el.classList.toggle("caret", t >= a && n < full.length);
    });
  });
  // bar fill + numeric readout; v in [0,1]
  F.bar = (sel, v, a, dur = 0.9, dec = 2) => Q(sel).forEach((row) => {
    const fill = row.querySelector(".fill");
    const num = row.querySelector(".num");
    tw.push((t) => {
      const p = ease((t - a) / dur);
      if (fill) fill.style.width = (100 * v * p).toFixed(2) + "%";
      if (num) num.textContent = t < a ? "" : (v * p).toFixed(dec);
    });
  });
  // number counting from -> to
  F.count = (sel, from, to, a, dur = 1, dec = 2, suffix = "") => Q(sel).forEach((el) => {
    tw.push((t) => {
      if (t < a) return; // earlier counters on the same element keep control
      el.textContent = (from + (to - from) * ease((t - a) / dur)).toFixed(dec) + suffix;
    });
  });
  // arbitrary per-frame function
  F.fn = (f) => tw.push(f);
  // a glowing packet travelling between two elements (stage coordinates)
  F.packet = (fromSel, toSel, a, dur = 0.8, cls = "") => {
    pending.push({ fromSel, toSel, a, dur, cls });
  };
  const pending = [];
  F.caption = (a, z, html) => caps.push([a, z, html]);
  // spotlight: inside [a, z) the listed blocks stay bright and glow, every other .blk dims
  const focs = [];
  F.focus = (a, z, sels) => focs.push({ a, z, sels: [].concat(sels) });
  function focusTween(t) {
    const blks = Array.from(document.querySelectorAll(".blk"));
    const weight = new Map(blks.map((el) => [el, 0]));
    let dimW = 0;
    focs.forEach((f) => {
      const w = ease((t - f.a) / 0.4) * (1 - ease((t - f.z) / 0.4));
      if (w <= 0) return;
      dimW = Math.max(dimW, w);
      f.sels.forEach((s) => Q(s).forEach((el) => weight.set(el, Math.max(weight.get(el) || 0, w))));
    });
    blks.forEach((el) => {
      const w = weight.get(el) || 0;
      el.style.opacity = (1 - 0.6 * dimW * (1 - w)).toFixed(3);
      el.style.filter = dimW * (1 - w) > 0.01 ? `saturate(${(1 - 0.5 * dimW * (1 - w)).toFixed(2)})` : "";
      el.style.boxShadow = w > 0.01 ? `0 0 0 ${2 * w}px rgba(127,240,200,${0.55 * w}), 0 0 ${46 * w}px rgba(31,181,138,${0.28 * w})` : "";
    });
  }
  // keep a log container scrolled to its last visible child
  const post = [];
  F.scroll = (sel) => Q(sel).forEach((box) => {
    post.push(() => {
      const inner = box.firstElementChild;
      const over = inner.scrollHeight - box.clientHeight;
      inner.style.transform = `translateY(${-Math.max(0, over)}px)`;
    });
  });

  function center(el) {
    const st = document.getElementById("stage").getBoundingClientRect();
    const k = st.width / 1920;
    const r = el.getBoundingClientRect();
    return [((r.left + r.right) / 2 - st.left) / k, ((r.top + r.bottom) / 2 - st.top) / k];
  }
  function buildPackets() {
    const svg = document.getElementById("wires");
    pending.forEach((p) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("class", "trail " + p.cls);
      svg.appendChild(path);
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      dot.setAttribute("r", 9);
      dot.setAttribute("class", "pkt " + p.cls);
      svg.appendChild(dot);
      const A0 = document.querySelector(p.fromSel), B0 = document.querySelector(p.toSel);
      tw.push((t) => {
        const k = (t - p.a) / p.dur;
        if (k < 0 || k > 1.25) { dot.style.opacity = 0; path.style.opacity = 0; return; }
        const A = center(A0), B = center(B0);
        const mx = (A[0] + B[0]) / 2;
        path.setAttribute("d", `M${A[0]},${A[1]} C${mx},${A[1]} ${mx},${B[1]} ${B[0]},${B[1]}`);
        const L = path.getTotalLength();
        path.style.strokeDasharray = L;
        path.style.strokeDashoffset = L * (1 - ease(k));
        path.style.opacity = 0.55 * (1 - clamp((k - 1) / 0.25));
        dot.style.opacity = k <= 1 ? 1 : 0;
        const pt = path.getPointAtLength(L * ease(k));
        dot.setAttribute("cx", pt.x);
        dot.setAttribute("cy", pt.y);
      });
    });
  }

  F.start = (duration) => {
    window.DURATION = duration;
    const plain = (h) => h.replace(/<[^>]+>/g, "");
    window.CAPTIONS = caps.map(([a, z, h]) => [a, z, plain(h)]);
    const box = document.getElementById("narr");
    caps.forEach(([a, z, h]) => {
      const d = document.createElement("div");
      d.innerHTML = h;
      box.appendChild(d);
      F.show(d, a, z, 0.4);
    });
    const ready = () => {
      buildPackets();
      window.render = (t) => { tw.forEach((f) => f(t)); if (focs.length) focusTween(t); post.forEach((f) => f(t)); };
      window.render(0);
      if (!window.__RENDER__) play();
    };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ready); else ready();
  };

  function play() {
    let t = 0, last = performance.now(), paused = false;
    const scale = () => {
      const k = Math.min(innerWidth / 1920, innerHeight / 1080);
      document.getElementById("stage").style.transform = `scale(${k})`;
    };
    scale(); addEventListener("resize", scale);
    addEventListener("keydown", (e) => {
      if (e.code === "Space") paused = !paused;
      if (e.code === "ArrowRight") t += 5;
      if (e.code === "ArrowLeft") t = Math.max(0, t - 5);
    });
    const tick = (now) => {
      if (!paused) t += (now - last) / 1000;
      last = now;
      if (t > window.DURATION) t = 0;
      window.render(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.FLOW = F;
})();
