/* The scroll anchor / dwell mapping below is adapted from Sen Zheng's
 * sen-3d-resume, web/src/scene/Scene.tsx, under the MIT license.
 * The intro fade follows the source App.tsx. See licenses/ and README.md.
 */
(() => {
  const world = document.querySelector(".story-world");
  if (!world) return;
  document.documentElement.classList.add("scripted");
  const canvas = world.querySelector("[data-career-scene]");
  const scene = canvas.parentElement;
  const header = document.querySelector(".mast");
  const stops = [...world.querySelectorAll("[data-point]")];
  const rail = world.querySelector(".story-rail");
  const pinLinks = world.querySelector(".pin-links");
  const poster = scene.querySelector(".stand-in");
  function positionPins() {
    const bounds = scene.getBoundingClientRect();
    const art = poster.getBoundingClientRect();
    for (const link of pinLinks.children) {
      link.style.left = (art.x - bounds.x + art.width * Number(link.dataset.x)) + "px";
      link.style.top = (art.y - bounds.y + art.height * Number(link.dataset.y)) + "px";
      link.style.setProperty("--target", Math.max(37, Math.min(90, art.width * .10)) + "px");
    }
  }
  const buttons = [...rail.querySelectorAll("a")];
  const nav = [...header.querySelectorAll("nav a")];
  const work = document.getElementById("work");
  const about = document.getElementById("about");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 670px)");
  const colors = ["#c2b6f1","#c2c8f4","#ffbd9a","#b9dfc5"];
  const clamp = value => Math.max(0, Math.min(value, 1));
  let geometry, frame = 0, lastShot = -1;

  function measure() {
    positionPins();
    geometry = {
      tops: stops.map(el => el.getBoundingClientRect().top + scrollY + el.offsetHeight * 0.32),
      work: work.getBoundingClientRect().top + scrollY,
      about: about.getBoundingClientRect().top + scrollY,
      inner: world.querySelector(".studio-sticky").offsetHeight
    };
    schedule();
  }

  function dwell(t) {
    const pause = 0.14;
    if (t <= pause) return 0;
    if (t >= 1 - pause) return 1;
    const p = (t - pause) / (1 - 2 * pause);
    return p * p * (3 - 2 * p);
  }

  function cameraPosition(y) {
    const tops = geometry.tops;
    const line = y + geometry.inner * 0.52;
    if (line <= tops[0]) return dwell(clamp(y / Math.max(1, tops[0] - geometry.inner * .52)));
    for (let i = 0; i < tops.length - 1; i++) {
      if (line <= tops[i + 1]) return i + 1 + dwell((line - tops[i]) / Math.max(1, tops[i + 1] - tops[i]));
    }
    return tops.length;
  }

  function render() {
    frame = 0;
    const y = Math.max(0, window.scrollY);
    const height = geometry.inner;
    if (y > height * .16 && world.classList.contains("orbiting")) {
      canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:"story"}}));
    }
    const raw = cameraPosition(y);
    const shot = reduce.matches ? Math.round(raw) : raw;
    const first = Math.floor(shot);
    const storyProgress = clamp(shot);
    const entering = clamp(y / Math.max(1,height * .44));
    world.style.setProperty("--studio-color", colors[first]);
    world.style.setProperty("--next-color", colors[Math.min(first + 1, colors.length - 1)]);
    world.style.setProperty("--tint", (shot - first).toFixed(3));
    const mix = shot - first;
    const nextColor = colors[Math.min(first + 1, colors.length - 1)];
    const channels = [1, 3, 5].map(offset => {
      const a = parseInt(colors[first].slice(offset, offset + 2), 16);
      const b = parseInt(nextColor.slice(offset, offset + 2), 16);
      return Math.round(a + (b - a) * mix);
    });
    world.style.setProperty("--wash-color", "rgb(" + channels.join(" ") + ")");
    world.style.setProperty("--wash-opacity", storyProgress.toFixed(3));
    world.style.setProperty("--mobile-top", ((innerHeight <= 710 ? 24 : 21) * (1 - storyProgress)) + "%");
    world.style.setProperty("--mobile-bottom", ((innerHeight <= 710 ? 16 : 13) * (1 - storyProgress)) + "%");
    world.style.setProperty("--art-opacity", (1 - entering).toFixed(3));
    world.style.setProperty("--poster-shift", (reduce.matches ? 0 : -42 * entering) + "px");
    world.style.setProperty("--caption-opacity", (1 - clamp(y / (height * .23))).toFixed(3));
    world.style.setProperty("--scene-shift", (narrow.matches ? 0 : -21 * storyProgress).toFixed(3) + "%");
    world.style.setProperty("--mobile-lift", (narrow.matches ? -10 * storyProgress : 0).toFixed(3) + "svh");
    if (lastShot !== shot) {
      canvas.dataset.studioPosition = String(shot);
      canvas.dispatchEvent(new CustomEvent("studio:progress", {detail:{position:shot}}));
      lastShot = shot;
    }
    if (scene.classList.contains("unavailable")) {
      const anchors = [[.50,.5],[.282,.525],[.688,.489],[.66,.618]];
      const next = anchors[Math.min(first + 1, anchors.length - 1)];
      const x = anchors[first][0] + (next[0] - anchors[first][0]) * mix;
      const yy = anchors[first][1] + (next[1] - anchors[first][1]) * mix;
      scene.style.setProperty("--fallback-scale", (1 + 1.9 * storyProgress).toFixed(3));
      scene.style.setProperty("--fallback-x", ((.5 - x) * 160) + "%");
      scene.style.setProperty("--fallback-y", ((.5 - yy) * 160) + "%");
    }
    const active = Math.round(shot);
    buttons.forEach((btn, index) => setCurrent(btn, index === active, "step"));
    pinLinks.hidden = y > height * .08 || world.classList.contains("orbiting");
    rail.hidden = y < height * .47 || y > geometry.work - height * .5;
    header.classList.toggle("pinned", y > 75);
    const section = y + height * .4 >= geometry.about ? 2 : y + height * .4 >= geometry.work ? 1 : y > height * .45 ? 0 : -1;
    nav.forEach((item, index) => setCurrent(item, section === index, "location"));
  }

  function setCurrent(node, active, value) {
    if (active) node.setAttribute("aria-current", value);
    else node.removeAttribute("aria-current");
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(render); }

  const orbit = document.querySelector(".orbit-toggle");
  if (orbit) {
    let mode = "story";
    orbit.addEventListener("click", () => {
      canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:mode === "story" ? "orbit" : "story"}}));
    });
    canvas.addEventListener("studio:modechange", event => {
      mode = event.detail.mode;
      orbit.setAttribute("aria-pressed", String(mode === "orbit"));
      orbit.querySelector("span").textContent = mode === "orbit" ? "Back to portrait" : "Turn the sculpt";
      world.classList.toggle("orbiting", mode === "orbit");
      schedule();
      canvas.tabIndex = mode === "orbit" ? 0 : -1;
      if (mode === "orbit") canvas.focus({preventScroll:true});
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && mode === "orbit") {
        canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:"story"}}));
        orbit.focus({preventScroll:true});
      }
    });
  }
  function ready() {
    scene.classList.remove("unavailable");
    scene.classList.add("scene-ready");
    if (orbit) orbit.hidden = false;
    lastShot = -1;
    schedule();
  }
  canvas.addEventListener("studio:ready", ready);
  function showPoster() {
    scene.classList.add("unavailable");
    scene.classList.remove("scene-ready");
    if (orbit) orbit.hidden = true;
    schedule();
  }
  canvas.addEventListener("studio:error", showPoster);
  canvas.addEventListener("webglcontextlost", showPoster);
  function openDeepLink() {
    const raw = location.hash.slice(1);
    const match = raw && document.getElementById(raw);
    if (match instanceof HTMLDetailsElement) match.open = true;
  }
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",measure);
  window.addEventListener("pageshow",measure);
  window.addEventListener("hashchange",openDeepLink);
  reduce.addEventListener("change",schedule);
  poster.addEventListener("load", measure);
  document.fonts?.ready.then(measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(world);
  openDeepLink();
  measure();
})();
