(() => {
  document.documentElement.classList.add("js");

  const nav = document.querySelector(".main-nav");
  const menu = document.querySelector(".menu-toggle");
  if (nav && menu) {
    function setMenu(open) {
      menu.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    }
    menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") === "false"));
    document.addEventListener("click", event => {
      if (!menu.contains(event.target)) setMenu(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menu.focus();
      }
    });
    const links = [...nav.querySelectorAll("a"), document.querySelector(".contact-nav")];
    const sections = links.map(link => document.querySelector(link.hash));
    let updateQueued = false;
    function selectSection() {
      const threshold = Math.min(220, window.innerHeight * 0.33);
      let active = 0;
      sections.forEach((section, index) => {
        if (section.getBoundingClientRect().top <= threshold) active = index;
      });
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3) {
        active = sections.length - 1;
      }
      links.forEach((link, index) => {
        if (index === active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      updateQueued = false;
    }
    function queueUpdate() {
      if (!updateQueued) {
        updateQueued = true;
        requestAnimationFrame(selectSection);
      }
    }
    window.addEventListener("scroll", queueUpdate, { passive: true });
    window.addEventListener("resize", queueUpdate);
    selectSection();
  }

  const filters = document.querySelector(".filters");
  if (filters) {
    const cards = [...document.querySelectorAll(".project-card")];
    const buttons = [...filters.querySelectorAll("button")];
    const result = document.getElementById("filter-result");
    filters.hidden = false;
    filters.addEventListener("click", event => {
      const selection = event.target.closest("button[data-filter]");
      if (!selection) return;
      const category = selection.dataset.filter;
      buttons.forEach(button => button.setAttribute("aria-pressed", String(button === selection)));
      cards.forEach(card => { card.hidden = category !== "all" && card.dataset.category !== category; });
      const count = cards.filter(card => !card.hidden).length;
      result.textContent = count + (count === 1 ? " project shown" : " projects shown");
    });
  }

  const terrain = document.querySelector("[data-terrain]");
  if (terrain) {
    const labels = [...document.querySelectorAll("[data-pin]")];
    terrain.addEventListener("terrain:frame", event => {
      labels.forEach((label, index) => {
        const point = event.detail.markers[index];
        label.style.left = point.x + "px";
        label.style.top = point.y + "px";
        label.style.visibility = "visible";
      });
    });
  }
})();
