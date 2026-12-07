# Mohit Garg · Personal portfolio

[Open the portfolio](https://sp1cyju1ce.github.io/)

The homepage opens with Mohit’s jacket. Scrolling moves the camera from his portrait to five pins. The chip introduces the IBM Quantum Hub and his FPGA thesis, the apple core his food-waste project, the radio dish his Caltech pulsar research, the rosette the VicGov win, and the oscilloscope his Moku tutorial. Each jacket pin links directly to its chapter. “Turn the portrait” opens a separate model that can be rotated with a pointer or arrow keys. Home resets the view and Escape returns to the story.

After the pins, the thesis section pairs the FPGA board clip with an interactive surface code, followed by the board measurements and quantum-memory results. The Research link goes straight there from the opening.

## Run locally

Serve this directory over HTTP with `python -m http.server 8000`, then open localhost on port 8000. There is no build step or remote rendering service. GitHub Pages publishes the root of `main`.

## Scene and editing

- `index.html` contains the jacket stories, research figures, projects, chronological roles and awards. The same entries form the printable profile in `print.css`. The articles and illustrated notebook live under `work/`.
- Each article has a share image in `assets/previews/`. After changing its title or lead figure, run `node tools/render_case_previews.cjs http://127.0.0.1:8000/` against the local site with Playwright and Chromium available.
- `site.js` maps the story anchors to the camera timeline and loads the 3D scene when the tour is in view. `scene/studio.js` renders the portrait and camera moves. The Three.js library and loader are self-hosted in `scene/vendor/`.
- `scene/portrait.webp` supplies the texture for the depth-relief model. The static fallback layers `scene/jacket-pins.webp` over it. `scene/portrait-relief.glb` contains the front surface, pins, camera and named focus points. `tools/build_portrait_relief.py` builds the relief offline. After editing the two enamel designs in `scene/jacket-pins.js`, run `python tools/attach_jacket_pins.py` from the site root to update the GLB and fallback overlay. The orbit sculpt uses the same designs.
- The sunset portrait, FPGA board, hackathon images and project figures are in `assets/work/`. To add more photographs to an experience, place image files here and add their relative paths, alt text and optional captions to the corresponding entries in `photos.js`.
- `tour.html` preserves links to the previous career tour and points them to the matching homepage chapters.

## Credits

The scroll anchor interpolation and dwell timing in `site.js`, and the camera scrubbing, damping, quaternion parallax and projected gaze in `scene/studio.js`, are adapted from [Sen Zheng’s sen-3d-resume](https://github.com/dayinji/sen-3d-resume/tree/c9a9fe373cde72c77ff7f2dabde17fb79dce89b3). The intro fade and the paper-grain hash also draw on that source. The [MIT license](licenses/Sen-3D-Resume-LICENSE.txt) and [asset notice](licenses/Sen-3D-Resume-NOTICE.txt) accompany the adaptation. The character and its pins are original to this portfolio.

The portrait study was generated with the built-in ImageGen tool from Mohit’s red-jacket bridge photograph. The brief was a smiling hand-sculpted portrait with his windswept hair, wire glasses, raspberry puffer and cream hoodie, with a chip, rosette and oscilloscope as raised jacket pins. The reference photograph appears in About. The relief depth was estimated locally.

The research section includes Mohit’s three-second board clip from the [FPGA decoder repository](https://github.com/Sp1cyJu1ce/fpga-qec-decoders/blob/main/docs/assets/arty-board-demo.mp4). The case studies link to the original measurements, competition recap, Moku notebook and Palabrar report. The Moku example license is in `assets/work/`. Font licenses for Bricolage Grotesque, DM Sans, Mansalva and IBM Plex Mono are in `assets/fonts/`. Three.js attribution is in `scene/vendor/`.
