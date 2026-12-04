(() => {
  "use strict";

  const map = document.querySelector(".tour-map");
  const canvas = map.querySelector("[data-terrain-tour]");
  const stops = Array.from(document.querySelectorAll(".tour-stop"));
  const markers = Array.from(map.querySelectorAll(".tour-progress a"));
  const controls = Array.from(map.querySelectorAll("[data-step]"));
  const counter = map.querySelector("[data-count]");
  const locationName = map.querySelector("[data-location]");
  const header = document.querySelector(".site-header");
  const narrow = window.matchMedia("(max-width: 760px)");
  let active = -1;
  let frame = 0;

  function activate(index) {
    if (index === active) return;
    active = index;
    counter.textContent = `Stop ${index + 1} of ${stops.length}`;
    locationName.textContent = stops[index].querySelector("h2").textContent;
    for (const [i, marker] of markers.entries()) {
      if (i === index) marker.setAttribute("aria-current", "step");
      else marker.removeAttribute("aria-current");
      marker.classList.toggle("passed", i < index);
      stops[i].classList.toggle("is-current", i === index);
    }
    for (const button of controls) {
      const target = index + Number(button.dataset.step);
      button.setAttribute("aria-disabled", String(target < 0 || target >= stops.length));
    }
    canvas.dataset.terrainIndex = String(index);
    canvas.dispatchEvent(new CustomEvent("terrain:focus", { detail: { index } }));
  }

  function readPosition() {
    frame = 0;
    const headerBottom = header.getBoundingClientRect().bottom;
    const mapAboveStory = narrow.matches && getComputedStyle(map).position === "sticky";
    const readingTop = headerBottom + (mapAboveStory ? map.offsetHeight : 0);
    const readingLine = readingTop + (window.innerHeight - readingTop) * (narrow.matches ? 0.22 : 0.36);
    let index = 0;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i].getBoundingClientRect().top > readingLine) break;
      index = i;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      index = stops.length - 1;
    }
    activate(index);
  }

  function scheduleRead() {
    if (!frame) frame = requestAnimationFrame(readPosition);
  }

  function jump(index) {
    if (!stops[index]) return;
    const hash = "#" + stops[index].id;
    if (location.hash !== hash) history.pushState(null, "", hash);
    // Move directly to the next chapter. The terrain animates between its two viewpoints.
    stops[index].scrollIntoView({ block: "start", behavior: "instant" });
    activate(index);
  }

  for (const button of controls) {
    button.addEventListener("click", () => jump(active + Number(button.dataset.step)));
  }
  for (const [index, marker] of markers.entries()) {
    marker.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      jump(index);
    });
  }
  map.hidden = false;
  document.documentElement.classList.add("tour-ready");
  window.addEventListener("scroll", scheduleRead, { passive: true });
  window.addEventListener("resize", scheduleRead);
  window.addEventListener("pageshow", scheduleRead);
  window.addEventListener("hashchange", scheduleRead);
  if ("ResizeObserver" in window) {
    new ResizeObserver(scheduleRead).observe(document.querySelector(".tour-chapters"));
  }
  const initial = stops.findIndex(stop => "#" + stop.id === location.hash);
  if (initial >= 0) jump(initial);
  else readPosition();
})();
