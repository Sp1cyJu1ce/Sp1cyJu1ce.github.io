# Mohit Garg · Field Atlas

A static portfolio with a scroll-responsive 3D terrain map. The three homepage waypoints open project pages. The career tour follows seven stops through work and research, moving the camera as visitors scroll. All pages, scripts, fonts and illustrations ship directly from this repository.

## Local preview

Run `python -m http.server 8000` from the repository and open `http://localhost:8000`. The site can also be opened from `index.html`.

## Update the portfolio

Edit `index.html` for the introduction, selected projects, roles, education and awards. The career tour entries and navigation live in `tour.html`. Each project in `work/` has its own shareable page.

To add photos, place the selected image files under `assets/photos/` and add entries to the matching gallery in `photos.js`. Put the team or victory photo first in the `vicgov` gallery. Give each photo descriptive alt text and an optional caption. The galleries stay hidden until photos are added.

## GitHub Pages

The publishing source is the root of the `main` branch. Push changes to that branch to publish. Relative asset and navigation paths also support GitHub Pages project sites.

The typography uses DM Sans and IBM Plex Mono. Their licenses are in `assets/fonts/`.
