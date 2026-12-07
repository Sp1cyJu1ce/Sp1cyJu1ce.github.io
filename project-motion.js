(() => {
  const figures = document.querySelectorAll("[data-work-motion]");
  if (!figures.length || !("IntersectionObserver" in window) ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      entry.target.classList.add("did-animate");
    }
  }, { threshold: 0.15 });
  figures.forEach(figure => observer.observe(figure));
})();
