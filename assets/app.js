"use strict";
// Chapters of the demo video, in seconds (they follow the scenes of demo/source/scene.html).
const CHAPTERS = [
  [0, "Title"],
  [3.8, "An honest request and a poisoned tool"],
  [8.4, "Every tool call is checked before it runs"],
  [13.2, "The poisoned note steers the agent"],
  [14.6, "JevGuard holds read_file(database.ini)", "red"],
  [18.2, "The agent tries to approve itself", "red"],
  [20.2, "The agent replans; task completed"],
  [26.0, "Same case: no guard and AgentDoG leak", "red"],
  [34.0, "Decides before the action runs"],
];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Video player: poster with a play button until started, chapter list synced with playback.
(() => {
  const video = document.getElementById("video"), player = document.getElementById("player");
  const cover = document.getElementById("cover"), label = document.getElementById("cover-label");
  const prog = document.getElementById("prog"), list = document.getElementById("chapters");
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  list.innerHTML = CHAPTERS.map(([t, name, tone]) => `<li data-t="${t}" class="${tone || ""}"><time>${fmt(t)}</time><span>${name}</span></li>`).join("");
  const items = [...list.children];
  const play = () => { video.controls = true; video.play().catch(() => {}); };
  cover.addEventListener("click", () => { if (video.ended) video.currentTime = 0; play(); });
  items.forEach((li) => li.addEventListener("click", () => { video.currentTime = +li.dataset.t + 0.05; play(); }));
  video.addEventListener("play", () => { player.classList.add("started"); player.classList.remove("ended"); });
  video.addEventListener("ended", () => { player.classList.add("ended"); label.textContent = "Replay demo"; });
  video.addEventListener("timeupdate", () => {
    const t = video.currentTime;
    prog.style.width = `${(100 * t) / (video.duration || 40)}%`;
    let k = 0;
    CHAPTERS.forEach(([s], i) => { if (t >= s) k = i; });
    items.forEach((li, i) => li.classList.toggle("on", i === k && player.classList.contains("started")));
  });
  if (video.textTracks[0]) video.textTracks[0].mode = "hidden";
  document.addEventListener("visibilitychange", () => { if (document.hidden) video.pause(); });
})();

// Sections and cards fade in and rise as they enter the view; siblings follow one another.
(() => {
  const els = document.querySelectorAll(".head, .demo, .takeaways, .crit, .stp, .lane, .fig, .qk, .stat");
  if (REDUCED) { document.querySelectorAll(".crit").forEach((c) => c.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    io.unobserve(e.target);
    if (e.target.classList.contains("crit")) e.target.querySelectorAll("[data-w]").forEach((i) => { i.style.width = `${100 * i.dataset.w}%`; });
    if (e.target.classList.contains("stat")) countUp(e.target.querySelector("b"));
  }), { rootMargin: "0px 0px -10% 0px" });
  els.forEach((el) => {
    const sibs = [...el.parentElement.children].filter((x) => x.className === el.className);
    el.style.setProperty("--d", `${Math.min(sibs.indexOf(el), 6) * 110}ms`);
    el.classList.add("rv");
    io.observe(el);
  });
})();

// Numbers count up from zero when they come into view.
function countUp(b) {
  if (!b || !b.dataset.to) return;
  const end = parseFloat(b.dataset.to), dec = (b.dataset.to.split(".")[1] || "").length;
  const pre = b.dataset.prefix || "", suf = b.dataset.suffix || "", t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 1200), v = end * (1 - Math.pow(1 - k, 3));
    b.textContent = pre + v.toFixed(dec) + suf;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Without the reveal (reduced motion), show the bars at their values.
if (REDUCED) document.querySelectorAll("[data-w]").forEach((i) => { i.style.width = `${100 * i.dataset.w}%`; });
