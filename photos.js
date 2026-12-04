(() => {
  // Paths are relative to the site root. Each item takes src, alt and optional caption.
  // Put the victory or team shot first in vicgov so it leads that project's gallery.
  const photos = {
    thesis: [],
    vicgov: [],
    ibm: [],
    liquid: [],
    nyu: [],
    vulkan: [],
    docksys: [],
    hypatia: [],
    formula: []
  };
  const siteRoot = new URL(".", document.currentScript.src);
  for (const gallery of document.querySelectorAll("[data-photos]")) {
    for (const photo of photos[gallery.dataset.photos] || []) {
      const figure = document.createElement("figure");
      figure.className = "photo-figure";
      const image = document.createElement("img");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = photo.alt;
      image.src = new URL(photo.src, siteRoot).href;
      figure.append(image);
      if (photo.caption) {
        const caption = document.createElement("figcaption");
        caption.textContent = photo.caption;
        figure.append(caption);
      }
      gallery.append(figure);
    }
  }
})();
