/* A small, self-contained orthographic terrain renderer. */
(() => {
  "use strict";

  const peaks = [
    [-0.75, 0.05, 1.12, 0.92, 0.79, 0.9],
    [-0.51, -0.55, 1.03, 0.86, 0.70, 3.2],
    [0.22, -0.25, 1.62, 1.08, 0.89, 2.4],
    [0.61, -0.52, 1.02, 0.65, 0.64, 5.6],
    [0.95, 0.11, 0.80, 0.71, 0.66, 3.6],
    [-0.12, 0.38, 0.54, 0.77, 0.65, 0.5]
  ];
  const route = [
    [-1.33, 0.34], [-1.18, 0.38], [-0.99, 0.34], [-0.93, 0.20],
    [-0.78, 0.16], [-0.64, 0.22], [-0.55, 0.17], [-0.50, 0.02],
    [-0.32, 0.02], [-0.23, 0.13], [-0.10, 0.10], [-0.02, 0.01],
    [0.08, -0.04], [0.13, -0.15], [0.22, -0.23], [0.36, -0.12],
    [0.39, -0.03], [0.57, -0.01], [0.69, 0.09], [0.76, 0.22],
    [0.88, 0.19], [1.00, 0.29], [1.12, 0.25], [1.27, 0.36]
  ];
  const stops = [route[4], route[14], route[20]];
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const smooth = (n) => n * n * (3 - 2 * n);
  const interpolate = (a, b, t) => a + (b - a) * t;
  const defaultYaw = -0.28;
  const defaultPitch = 0.42;
  const tourViews = [
    { stop: 1, yaw: -0.58, pitch: 0.37, zoom: 1.03, focus: 0.50 },
    { stop: 4, yaw: -0.28, pitch: 0.47, zoom: 1.36, focus: 0.78 },
    { stop: 7, yaw: 0.10, pitch: 0.60, zoom: 1.43, focus: 0.82 },
    { stop: 10, yaw: 0.36, pitch: 0.48, zoom: 1.25, focus: 0.71 },
    { stop: 14, yaw: 0.04, pitch: 0.35, zoom: 1.38, focus: 0.81 },
    { stop: 18, yaw: -0.35, pitch: 0.55, zoom: 1.34, focus: 0.82 },
    { stop: 22, yaw: -0.63, pitch: 0.45, zoom: 1.09, focus: 0.55 }
  ];

  function noise(x, z) {
    function sample(a, b) {
      const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
      return n - Math.floor(n);
    }
    const a = Math.floor(x), b = Math.floor(z);
    const fx = smooth(x - a), fz = smooth(z - b);
    return interpolate(
      interpolate(sample(a, b), sample(a + 1, b), fx),
      interpolate(sample(a, b + 1), sample(a + 1, b + 1), fx), fz
    );
  }

  function heightAt(x, z) {
    let highest = 0, total = 0;
    for (const [px, pz, altitude, rx, rz, seed] of peaks) {
      const dx = (x - px) / rx, dz = (z - pz) / rz;
      const angle = Math.atan2(dz, dx);
      const ridge = 1 + 0.17 * Math.sin(3 * angle + seed)
        + 0.11 * Math.cos(5 * angle - seed) + 0.075 * Math.sin(8 * angle + seed);
      const distance = Math.sqrt(dx * dx + dz * dz) / ridge;
      const mountain = altitude * Math.pow(Math.max(0, 1 - distance / 1.37), 1.6);
      highest = Math.max(highest, mountain);
      total += mountain;
    }
    const slope = 0.85 * highest + 0.15 * total;
    const relief = (noise(6 * x, 6 * z) - 0.5) * 0.13
      + (noise(17 * x + 1, 17 * z) - 0.5) * 0.047;
    const fade = smooth(clamp((1.68 - Math.abs(x)) / 0.22, 0, 1))
      * smooth(clamp((1.07 - Math.abs(z)) / 0.18, 0, 1));
    return Math.max(0, (slope + relief * Math.min(1, slope * 7)) * fade);
  }

  function rgb(r, g, b) {
    return "rgb(" + Math.round(r) + "," + Math.round(g) + "," + Math.round(b) + ")";
  }

  function makeMesh(compact) {
    const columns = compact ? 73 : 95, rows = compact ? 49 : 65;
    const vertices = [], cells = [];
    function vertex(x, z, h) { return { x, z, h, sx: 0, sy: 0 }; }
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const x = -1.68 + 3.36 * i / columns, z = -1.07 + 2.14 * j / rows;
        vertices.push(vertex(x, z, heightAt(x, z)));
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const index = j * (columns + 1) + i;
        const a = vertices[index], b = vertices[index + 1];
        const d = vertices[index + columns + 1], c = vertices[index + columns + 2];
        const h = (a.h + b.h + c.h + d.h) / 4;
        if (h < 0.012) continue;
        const gx = (b.h + c.h - a.h - d.h) / (2 * (b.x - a.x));
        const gz = (d.h + c.h - a.h - b.h) / (2 * (d.z - a.z));
        const norm = Math.sqrt(1 + gx * gx + gz * gz);
        const light = clamp((0.65 * gx - 0.43 * gz + 0.48) / norm, 0, 1);
        const lift = clamp(h / 1.52, 0, 1);
        const ink = Math.min(1, h * 6);
        const wire = (0.27 + 0.71 * light) * (0.50 + 0.5 * lift) * ink;
        const corners = [a, b, c, d];
        const contourSegments = [];
        const min = Math.min(a.h, b.h, c.h, d.h), max = Math.max(a.h, b.h, c.h, d.h);
        const interval = 0.065;
        for (let elevation = Math.max(1, Math.ceil(min / interval)) * interval; elevation < max; elevation += interval) {
          const endPoints = [];
          for (let k = 0; k < 4; k++) {
            const from = corners[k], to = corners[(k + 1) % 4];
            if ((from.h < elevation) === (to.h < elevation)) continue;
            const t = (elevation - from.h) / (to.h - from.h);
            endPoints.push(vertex(interpolate(from.x, to.x, t), interpolate(from.z, to.z, t), elevation));
          }
          for (let k = 1; k < endPoints.length; k += 2) contourSegments.push([endPoints[k - 1], endPoints[k]]);
        }
        // Slopes catch cool light. Low elevations dissolve into the survey grid.
        cells.push({
          a, b, c, d, x: (a.x + c.x) / 2, z: (a.z + c.z) / 2,
          color: rgb(8 + ink * (2 + light * 12 + lift * 10),
            15 + ink * (3 + light * 19 + lift * 16),
            25 + ink * (10 + light * 64 + lift * 62)),
          wireColor: rgb(16 + 132 * wire, 31 + 151 * wire, Math.min(255, 57 + 248 * wire)),
          contourColor: rgb(17 + 104 * wire, 34 + 135 * wire, Math.min(255, 66 + 207 * wire)),
          contourSegments
        });
      }
    }
    return { vertices, cells };
  }

  function makeTrail() {
    const path = [];
    for (let i = 0; i < route.length - 1; i++) {
      const p0 = route[Math.max(i - 1, 0)], p1 = route[i];
      const p2 = route[i + 1], p3 = route[Math.min(i + 2, route.length - 1)];
      for (let j = 0; j < 12; j++) {
        const t = j / 12, t2 = t * t, t3 = t2 * t;
        const point = [0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
          + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
          + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
        path.push({ x: point[0], z: point[1], h: heightAt(...point) + 0.012 });
      }
    }
    const last = route[route.length - 1];
    path.push({ x: last[0], z: last[1], h: heightAt(...last) + 0.012 });
    return path;
  }

  function initialize(canvas) {
    if (canvas.dataset.terrainReady) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { vertices, cells } = makeMesh((canvas.clientWidth || window.innerWidth) < 480);
    const trail = makeTrail();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const tour = canvas.hasAttribute("data-terrain-tour");
    const waypoints = (tour ? tourViews.map(view => route[view.stop]) : stops)
      .map(([x, z]) => ({ x, z, h: heightAt(x, z) + 0.015 }));
    let activeIndex = clamp(Math.trunc(Number(canvas.dataset.terrainIndex) || 0), 0, tourViews.length - 1);
    function tourCamera(index) {
      const { yaw, pitch, zoom, focus } = tourViews[index];
      const point = waypoints[index];
      return { yaw, pitch, zoom, x: point.x * focus, z: point.z * focus, h: interpolate(0.59, point.h, focus) };
    }
    let camera = tour ? tourCamera(activeIndex) : null;
    let transition = null;
    let width = 0, height = 0, yaw = defaultYaw, pitch = defaultPitch;
    let visible = true, paused = false, queued = 0, scrollPosition = 0, pointer;
    canvas.dataset.terrainReady = "true";

    function render(now) {
      queued = 0;
      if (!width || !height || !visible) return;
      if (transition) {
        const progress = clamp((now - transition.start) / 400, 0, 1);
        const eased = smooth(progress);
        for (const key of Object.keys(camera)) camera[key] = interpolate(transition.from[key], transition.to[key], eased);
        if (progress === 1) transition = null;
      }
      const angle = tour ? camera.yaw : yaw + scrollPosition * 0.24;
      const elevation = tour ? camera.pitch : pitch + scrollPosition * 0.055;
      const ca = Math.cos(angle), sa = Math.sin(angle), ce = Math.cos(elevation), se = Math.sin(elevation);
      const scale = Math.min(width / 3.84, height / 2.58) * (tour ? camera.zoom : 1);
      const centerX = tour ? camera.x * ca + camera.z * sa : 0;
      const centerY = tour ? (-camera.x * sa + camera.z * ca) * se - camera.h * ce : -0.59;
      const originX = width * 0.50 - scale * centerX, originY = height * 0.50 - scale * centerY;
      function project(point) {
        const depth = -point.x * sa + point.z * ca;
        point.sx = originX + scale * (point.x * ca + point.z * sa);
        point.sy = originY + scale * (depth * se - point.h * ce);
        return point;
      }
      function at(x, z, h = 0) { return project({ x, z, h }); }
      ctx.clearRect(0, 0, width, height);
      ctx.lineJoin = "round";
      // The floor extends past the irregular mesh edge and fades at its perimeter.
      function floorLine(x1, z1, x2, z2, opacity) {
        const a = at(x1, z1), b = at(x2, z2);
        const gradient = ctx.createLinearGradient(a.sx, a.sy, b.sx, b.sy);
        gradient.addColorStop(0, "transparent");
        gradient.addColorStop(0.19, "rgba(94,121,182," + opacity + ")");
        gradient.addColorStop(0.81, "rgba(94,121,182," + opacity + ")");
        gradient.addColorStop(1, "transparent");
        ctx.strokeStyle = gradient;
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
      }
      ctx.lineWidth = 0.75;
      for (let i = -13; i <= 13; i++) {
        const x = i * 0.14;
        floorLine(x, -1.52, x, 1.52, 0.43 * (1 - (i / 14) ** 2));
      }
      for (let j = -9; j <= 9; j++) {
        const z = j * 0.14;
        floorLine(-2.04, z, 2.04, z, 0.43 * (1 - (j / 10) ** 2));
      }
      vertices.forEach(project);
      // Each projected surface is painted behind its nearer neighbors.
      cells.sort((a, b) => (a.z - b.z) * ca - (a.x - b.x) * sa);
      const meshStroke = clamp(scale * 0.0045, 0.45, 0.86);
      for (const cell of cells) {
        const { a, b, c, d } = cell;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy); ctx.closePath();
        ctx.fillStyle = cell.color; ctx.fill();
        ctx.lineWidth = meshStroke; ctx.strokeStyle = cell.wireColor;
        ctx.beginPath();
        ctx.moveTo(b.sx, b.sy); ctx.lineTo(a.sx, a.sy); ctx.lineTo(d.sx, d.sy); ctx.stroke();
        if (cell.contourSegments.length) {
          ctx.strokeStyle = cell.contourColor; ctx.lineWidth = meshStroke * 0.70;
          ctx.beginPath();
          for (const [from, to] of cell.contourSegments) {
            project(from); project(to);
            ctx.moveTo(from.sx, from.sy); ctx.lineTo(to.sx, to.sy);
          }
          ctx.stroke();
        }
      }
      const stroke = clamp(scale * 0.011, 1.1, 2.4);
      ctx.lineCap = "round"; ctx.beginPath();
      trail.forEach((p, i) => { project(p); if (i) ctx.lineTo(p.sx, p.sy); else ctx.moveTo(p.sx, p.sy); });
      ctx.lineWidth = stroke * 4; ctx.strokeStyle = "rgba(255,116,50,0.12)"; ctx.stroke();
      ctx.lineWidth = stroke; ctx.strokeStyle = "#ff9c59"; ctx.stroke();
      const markers = waypoints.map((point, i) => {
        const foot = project(point);
        const highlighted = tour ? i === activeIndex : i === 1;
        const top = { x: foot.sx, y: foot.sy - clamp(scale * (highlighted ? 0.096 : 0.067), 9, 26) };
        if (tour) {
          const color = highlighted ? "#ffaa65" : "#b7becf";
          ctx.beginPath(); ctx.moveTo(foot.sx, foot.sy); ctx.lineTo(top.x, top.y);
          ctx.lineWidth = highlighted ? 1.6 : 1; ctx.strokeStyle = color; ctx.stroke();
          ctx.beginPath(); ctx.arc(top.x, top.y, highlighted ? 6.5 : 3, 0, 2 * Math.PI);
          ctx.fillStyle = "#101825"; ctx.fill(); ctx.lineWidth = highlighted ? 2.6 : 1.15; ctx.stroke();
          if (highlighted) {
            ctx.beginPath(); ctx.arc(top.x, top.y, 11, 0, 2 * Math.PI);
            ctx.strokeStyle = "rgba(255,160,86,0.58)"; ctx.lineWidth = 0.9; ctx.stroke();
          }
          return top;
        }
        const radius = clamp(scale * 0.018, 2.0, 4.0);
        ctx.beginPath(); ctx.moveTo(foot.sx, foot.sy); ctx.lineTo(top.x, top.y);
        ctx.lineWidth = 1.2; ctx.strokeStyle = "#ffbc85"; ctx.stroke();
        ctx.fillStyle = "#ffc28a"; ctx.beginPath(); ctx.arc(foot.sx, foot.sy, 1.9, 0, 2 * Math.PI); ctx.fill();
        ctx.beginPath(); ctx.arc(top.x, top.y, radius + 4.7, 0, 2 * Math.PI);
        ctx.fillStyle = "rgba(255,135,63,0.14)"; ctx.fill();
        ctx.lineWidth = 0.8; ctx.strokeStyle = "rgba(255,164,95,0.70)"; ctx.stroke();
        ctx.beginPath(); ctx.arc(top.x, top.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = "#ffad70"; ctx.fill();
        return top;
      });
      canvas.dispatchEvent(new CustomEvent("terrain:frame", { detail: { markers, activeIndex: tour ? activeIndex : null } }));
      if (transition) invalidate();
    }

    function invalidate() {
      if (visible && !queued) queued = requestAnimationFrame(render);
    }
    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = rect.width; height = rect.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      invalidate();
    }
    function scrollCamera() {
      if (tour || paused || reduced.matches || !visible) return;
      scrollPosition = clamp(-canvas.getBoundingClientRect().top / Math.max(window.innerHeight, 1), 0, 1);
      invalidate();
    }
    function action(name) {
      if (name === "left" || name === "right") yaw += name === "left" ? -0.16 : 0.16;
      else if (name === "reset") { yaw = defaultYaw; pitch = defaultPitch; scrollPosition = 0; }
      else if (name === "pause") {
        paused = !paused;
        document.querySelectorAll("[data-terrain-action=pause]").forEach(control => control.setAttribute("aria-pressed", String(paused)));
        if (!paused) scrollCamera();
      } else return;
      invalidate();
    }
    if (tour) {
      canvas.addEventListener("terrain:focus", event => {
        const index = event.detail?.index;
        if (!Number.isInteger(index) || index < 0 || index >= tourViews.length || index === activeIndex) return;
        activeIndex = index;
        canvas.dataset.terrainIndex = String(index);
        const target = tourCamera(index);
        if (reduced.matches || !visible) {
          camera = target;
          transition = null;
        } else {
          transition = { from: { ...camera }, to: target, start: performance.now() };
        }
        invalidate();
      });
    } else {
      document.querySelectorAll("[data-terrain-action]").forEach(control => {
        control.addEventListener("click", () => action(control.dataset.terrainAction));
      });
      canvas.addEventListener("keydown", event => {
        const key = { ArrowLeft: "left", ArrowRight: "right", Home: "reset" }[event.key];
        if (key) { event.preventDefault(); action(key); }
      });
      canvas.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button !== 0) return;
        pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch };
        canvas.setPointerCapture(event.pointerId);
        canvas.dataset.dragging = "true";
      });
      canvas.addEventListener("pointermove", event => {
        if (!pointer || pointer.id !== event.pointerId) return;
        yaw = pointer.yaw + (event.clientX - pointer.x) / Math.max(width, 1) * 2.9;
        pitch = clamp(pointer.pitch + (event.clientY - pointer.y) / Math.max(height, 1) * 0.48, 0.22, 0.75);
        invalidate();
      });
      canvas.addEventListener("lostpointercapture", () => { pointer = null; delete canvas.dataset.dragging; });
      window.addEventListener("scroll", scrollCamera, { passive: true });
    }
    reduced.addEventListener("change", () => {
      if (transition && reduced.matches) { camera = transition.to; transition = null; }
      scrollPosition = 0; scrollCamera(); invalidate();
    });
    new ResizeObserver(resize).observe(canvas);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) { scrollCamera(); invalidate(); }
      }).observe(canvas);
    }
    resize();
  }
  function start() { document.querySelectorAll("canvas[data-terrain], canvas[data-terrain-tour]").forEach(initialize); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
