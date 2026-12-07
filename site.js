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
  const deferredPhotos = scene.querySelector("#jacket-photos");
  const poster = scene.querySelector(".stand-in") || deferredPhotos.content.querySelector(".stand-in");
  const studio = world.querySelector(".studio-sticky");
  const printProfile = document.querySelector("[data-print-profile]");
  if (printProfile) {
    printProfile.hidden = false;
    printProfile.addEventListener("click", () => window.print());
  }
  const playBench = document.querySelector("[data-play-bench]");
  const benchVideo = playBench?.closest(".bench-screen")?.querySelector("video");
  if (benchVideo?.canPlayType("video/mp4")) {
    benchVideo.controls = false;
    playBench.hidden = false;
    playBench.addEventListener("click", () => {
      benchVideo.controls = true;
      playBench.hidden = true;
      benchVideo.tabIndex = 0;
      benchVideo.focus({preventScroll:true});
      // Native controls stay available if the browser rejects the play request.
      benchVideo.play().catch(() => {});
    }, {once:true});
  }
  // The two poster layers already contain all five jacket pins.
  scene.classList.add("unavailable");
  const chapterColors = {
    thesis: "#c2c8f4", "food-waste": "#dce7a7", "caltech-research": "#c8c2ed",
    vicgov: "#ffbd9a", liquid: "#b9dfc5"
  };
  // Keep the hot spots, fallback close-ups, and background colours in chapter order.
  const colors = ["#c2b6f1", ...stops.map(stop => stop.dataset.wash || chapterColors[stop.id])];
  const anchors = [[.5, .5], ...stops.map(stop => {
    const pin = [...pinLinks.children].find(link => link.hash === "#" + stop.id);
    return [Number(pin.dataset.x), Number(pin.dataset.y)];
  })];
  function positionPins() {
    // Use the portrait's layout box. Its bounding rectangle also includes
    // the previous chapter's zoom when returning to the top without WebGL.
    const width = poster.offsetWidth;
    const left = poster.offsetLeft - width / 2;
    for (const link of pinLinks.children) {
      link.style.left = (left + width * Number(link.dataset.x)) + "px";
      link.style.top = (poster.offsetTop + poster.offsetHeight * Number(link.dataset.y)) + "px";
      link.style.setProperty("--target", Math.max(37, Math.min(90, width * .10)) + "px");
    }
  }
  const buttons = [...rail.querySelectorAll("a")];
  const sectionLinks = [...header.querySelectorAll('nav a[href^="#"]')].map(link => ({
    link, section: document.getElementById(link.hash.slice(1))
  })).filter(item => item.section);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 559px), (max-width: 670px) and (min-height: 461px)");
  const clamp = value => Math.max(0, Math.min(value, 1));
  let geometry, frame = 0, lastShot = -1, waitingForStudio = false;
  let lastScroll = window.scrollY;

  function measure() {
    positionPins();
    const inner = studio.offsetHeight;
    if (!inner) return;
    const previous = geometry;
    const worldBox = world.getBoundingClientRect();
    const end = worldBox.bottom + scrollY;
    const starts = stops.map(stop => stop.getBoundingClientRect().top + scrollY);
    const mastHeight = header.offsetHeight;
    const rootStyle = document.documentElement.style;
    if (rootStyle.getPropertyValue("--mast-height") !== mastHeight + "px") {
      rootStyle.setProperty("--mast-height", mastHeight + "px");
    }
    geometry = {
      start: worldBox.top + scrollY,
      tops: starts.map((top, i) => top + stops[i].offsetHeight * .32),
      boundaries: [worldBox.top + scrollY, ...starts, end],
      width: innerWidth,
      end,
      sections: sectionLinks.map(item => ({
        link: item.link, top: item.section.getBoundingClientRect().top + scrollY
      })).sort((a,b) => a.top - b.top),
      inner,
      mobileFrames: [{lift:0, scale:1}, ...stops.map(stop => {
        const cardTop = inner - parseFloat(getComputedStyle(stop).paddingBottom) - stop.querySelector(".story-copy").offsetHeight;
        // Centre a pin in the space between the sticky mast and its chapter
        // card, pulling back when long copy leaves less than a pin's height.
        return {
          lift:(mastHeight + cardTop - inner) / 2,
          scale:Math.max(.55, Math.min(1, (cardTop - mastHeight - 20) / (inner * .42)))
        };
      })]
    };
    if (previous && (previous.width !== innerWidth || previous.inner !== inner) && lastScroll >= previous.start &&
        lastScroll < previous.end - previous.inner * .25) {
      // The same scroll offset can mean another pin after rotating a phone.
      // Keep the reader's place inside their current chapter.
      const next = previous.boundaries.findIndex(top => top > lastScroll);
      if (next > 0) {
        const start = previous.boundaries[next - 1];
        const fraction = (lastScroll - start) / Math.max(1, previous.boundaries[next] - start);
        const newStart = geometry.boundaries[next - 1];
        window.scrollTo({top:newStart + fraction * (geometry.boundaries[next] - newStart), behavior:"instant"});
      }
    }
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
    if (line <= tops[0]) return dwell(clamp((y - geometry.start) / Math.max(1, tops[0] - geometry.start - geometry.inner * .52)));
    for (let i = 0; i < tops.length - 1; i++) {
      if (line <= tops[i + 1]) return i + 1 + dwell((line - tops[i]) / Math.max(1, tops[i + 1] - tops[i]));
    }
    return tops.length;
  }

  function render() {
    frame = 0;
    if (!geometry) return;
    const y = Math.max(0, window.scrollY);
    const scrollingUp = y < lastScroll;
    lastScroll = y;
    const height = geometry.inner;
    const tourY = y - geometry.start;
    const tourVisible = y + height > geometry.start && y + height * .25 < geometry.end;
    const approachingFromBelow = scrollingUp && y >= geometry.end && y < geometry.end + height;
    if (deferredPhotos?.isConnected && (tourVisible || approachingFromBelow)) {
      deferredPhotos.replaceWith(deferredPhotos.content);
      positionPins();
    }
    if (canvas.dataset.studioVisible !== String(tourVisible)) {
      canvas.dataset.studioVisible = String(tourVisible);
      canvas.dispatchEvent(new CustomEvent("studio:visibility", {detail:{visible:tourVisible}}));
    }
    if (waitingForStudio && tourVisible) {
      waitingForStudio = false;
      enhancePortrait();
    }
    header.classList.toggle("pinned", y > 75);
    const activeSection = geometry.sections.filter(item => item.top <= y + height * .52).at(-1);
    for (const item of sectionLinks) setCurrent(item.link, item.link === activeSection?.link, "location");
    rail.hidden = tourY < height * .47 || y > geometry.end - height * .5;
    if (!tourVisible && (tourY < 0 || lastShot === stops.length)) return;
    if (tourY > height * .16 && (world.classList.contains("orbiting") || orbit?.hasAttribute("aria-busy"))) {
      canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:"story"}}));
    }
    const raw = cameraPosition(y);
    const shot = reduce.matches ? Math.round(raw) : raw;
    const first = Math.floor(shot);
    const storyProgress = clamp(shot);
    const entering = clamp(tourY / Math.max(1,height * .44));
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
    world.style.setProperty("--caption-opacity", (1 - clamp(tourY / (height * .23))).toFixed(3));
    world.style.setProperty("--scene-shift", (narrow.matches ? 0 : -21 * storyProgress).toFixed(3) + "%");
    const frameA=geometry.mobileFrames[first], frameB=geometry.mobileFrames[Math.min(first+1, stops.length)];
    const lift=narrow.matches ? frameA.lift + (frameB.lift-frameA.lift)*mix : 0;
    const scale=narrow.matches ? frameA.scale + (frameB.scale-frameA.scale)*mix : 1;
    world.style.setProperty("--mobile-lift", lift.toFixed(2) + "px");
    if (lastShot !== shot || canvas.dataset.studioFraming !== scale.toFixed(3)) {
      canvas.dataset.studioFraming = scale.toFixed(3);
      canvas.dataset.studioPosition = String(shot);
      canvas.dispatchEvent(new CustomEvent("studio:progress", {detail:{position:shot}}));
      lastShot = shot;
    }
    if (scene.classList.contains("unavailable")) {
      const next = anchors[Math.min(first + 1, anchors.length - 1)];
      const x = anchors[first][0] + (next[0] - anchors[first][0]) * mix;
      const yy = anchors[first][1] + (next[1] - anchors[first][1]) * mix;
      const magnification = (1 + 1.9 * storyProgress) * scale;
      scene.style.setProperty("--fallback-scale", magnification.toFixed(3));
      scene.style.setProperty("--fallback-x", ((.5 - x) * magnification * 100) + "%");
      scene.style.setProperty("--fallback-y", ((.5 - yy) * magnification * 100) + "%");
    }
    const active = Math.round(shot);
    buttons.forEach((btn, index) => setCurrent(btn, index === active, "step"));
    const hidePins = tourY > height * .08 || world.classList.contains("orbiting");
    if (!hidePins) positionPins();
    pinLinks.hidden = hidePins;
  }

  function setCurrent(node, active, value) {
    if (active) node.setAttribute("aria-current", value);
    else node.removeAttribute("aria-current");
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(render); }

  const orbit = document.querySelector(".orbit-toggle");
  if (orbit) {
    let mode = "story";
    const orbitLabel = orbit.querySelector("span");
    orbit.addEventListener("click", () => {
      const entering = mode === "story" && !orbit.hasAttribute("aria-busy");
      if (entering) {
        orbit.setAttribute("aria-busy", "true");
        orbitLabel.textContent = "Cancel opening";
      }
      canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:entering ? "orbit" : "story"}}));
    });
    canvas.addEventListener("studio:modeerror", () => {
      orbit.removeAttribute("aria-busy");
      orbitLabel.textContent = "Retry 3D portrait";
    });
    canvas.addEventListener("studio:modechange", event => {
      mode = event.detail.mode;
      orbit.removeAttribute("aria-busy");
      orbit.setAttribute("aria-pressed", String(mode === "orbit"));
      orbitLabel.textContent = mode === "orbit" ? "Back to story" : "Turn the portrait";
      world.classList.toggle("orbiting", mode === "orbit");
      schedule();
      canvas.tabIndex = mode === "orbit" ? 0 : -1;
      if (mode === "orbit") canvas.focus({preventScroll:true});
      else if (document.activeElement === canvas) canvas.blur();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && (mode === "orbit" || orbit.hasAttribute("aria-busy"))) {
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
    const hadFocus = document.activeElement === canvas || document.activeElement === orbit;
    if (world.classList.contains("orbiting") || orbit?.hasAttribute("aria-busy")) {
      canvas.dispatchEvent(new CustomEvent("studio:mode", {detail:{mode:"story"}}));
    }
    scene.classList.add("unavailable");
    scene.classList.remove("scene-ready");
    if (orbit) orbit.hidden = true;
    if (hadFocus) world.querySelector(".scroll-link").focus({preventScroll:true});
    schedule();
  }
  canvas.addEventListener("studio:error", showPoster);

  function enhancePortrait() {
    let context;
    try {
      context = canvas.getContext("webgl2", {alpha:true, antialias:true, powerPreference:"low-power"});
    } catch { return; }
    if (!context) return;
    import("./scene/studio.js").then(({mountStudio}) => {
      // A reader can skip ahead while the module downloads. In that case,
      // keep the heaviest request (the model) until they revisit the jacket.
      if (canvas.dataset.studioVisible === "true") mountStudio(canvas, context);
      else waitingForStudio = true;
    }).catch(showPoster);
  }
  function watchPortrait() {
    // Give the poster its first paint before enhancing the portion in view.
    requestAnimationFrame(() => { waitingForStudio = true; schedule(); });
  }
  if (document.readyState === "complete") watchPortrait();
  else window.addEventListener("load", watchPortrait, {once:true});
  function revealDetails(target) {
    let expanded = false;
    for (let item = target; item; item = item.parentElement) {
      if (item instanceof HTMLDetailsElement && !item.open) {
        item.open = true;
        expanded = true;
      }
    }
    return expanded;
  }
  function openDeepLink(align = false) {
    const match = document.getElementById(location.hash.slice(1));
    if (!match) return;
    const expanded = revealDetails(match);
    if (expanded || align) match.scrollIntoView({behavior:"instant", block:"start"});
  }
  // A fresh document on Back can lose open disclosures and keyboard focus
  // even when the browser restores the scroll position.
  const cases = [...document.querySelectorAll('a[href^="./work/"]')];
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest("a");
    const index = cases.indexOf(link);
    if (index >= 0 && !link.target) {
      history.replaceState({...history.state, caseReturn:{index, href:link.href, keyboard:event.detail === 0}}, "");
    }
  });
  window.addEventListener("pageshow", event => {
    if (!history.state?.caseReturn) return;
    const {caseReturn, ...rest} = history.state;
    history.replaceState(Object.keys(rest).length ? rest : null, "");
    if (event.persisted || performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
    const link = cases[caseReturn.index];
    if (link?.href === caseReturn.href) {
      revealDetails(link);
      if (caseReturn.keyboard) link.focus({preventScroll:true});
    }
  });
  window.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",measure);
  window.addEventListener("pageshow",measure);
  window.addEventListener("hashchange",() => openDeepLink());
  reduce.addEventListener("change",schedule);
  poster.addEventListener("load", measure);
  document.fonts?.ready.then(measure);
  if ("ResizeObserver" in window) {
    const layout = new ResizeObserver(measure);
    layout.observe(header);
    layout.observe(world);
    layout.observe(document.body);
    new ResizeObserver(positionPins).observe(poster);
  }
  document.addEventListener("toggle", measure, true);
  // A delayed script can start after the browser has followed a fragment
  // in the compact static layout. Re-align fresh arrivals in the tour layout.
  openDeepLink(performance.getEntriesByType("navigation")[0]?.type === "navigate");
  measure();
})();

(() => {
  const study = document.getElementById("surface-code");
  if (!study) return;
  function loadPatch() {
    // The illustrated example can still be read if the interactive module is unavailable.
    import("./lattice.js").catch(() => {});
  }
  if (!("IntersectionObserver" in window)) { loadPatch(); return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    loadPatch();
  }, { rootMargin: "0px 0px 260px" });
  observer.observe(study);
})();
