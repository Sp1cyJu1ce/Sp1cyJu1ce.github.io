(() => {
  const contents = document.querySelector(".contents details");
  if (!contents) return;

  const sections = Array.from(contents.querySelectorAll('a[href^="#"]'), link => {
    const target = document.getElementById(link.hash.slice(1));
    const heading = target?.matches("h2") ? target : target?.querySelector("h2");
    return { link, heading };
  }).filter(item => item.heading);

  const narrow = matchMedia("(max-width: 720px)");
  function setIndexLayout() {
    contents.open = !narrow.matches;
  }
  setIndexLayout();
  narrow.addEventListener("change", setIndexLayout);

  // Closing the phone index moves the article. Let the native hash navigation
  // scroll after the close, then put keyboard focus at the selected heading.
  contents.addEventListener("click", event => {
    const item = sections.find(({ link }) => link === event.target.closest("a"));
    if (!narrow.matches || !item || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    contents.open = false;
    item.heading.tabIndex = -1;
    requestAnimationFrame(() => item.heading.focus({ preventScroll: true }));
  });

  let active, frame;
  function markSection() {
    frame = null;
    const readingLine = Math.min(140, innerHeight * .22);
    let next;
    for (const { link, heading } of sections) {
      if (heading.getBoundingClientRect().top > readingLine) break;
      next = link;
    }
    if (sections.length && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) {
      next = sections[sections.length - 1].link;
    }
    if (active === next) return;
    active?.removeAttribute("aria-current");
    next?.setAttribute("aria-current", "location");
    active = next;
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(markSection);
  }

  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  addEventListener("pageshow", schedule);
  document.addEventListener("load", schedule, true);
  contents.addEventListener("toggle", schedule);
  document.fonts?.ready.then(schedule);
  schedule();
})();
