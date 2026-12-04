/* Canvas plates are drawn in a 760 by 360 design space and centered at any crop. */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const registered = new WeakSet();

  function line(ctx, points, color, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function face(ctx, points, fill, edge, width = 1) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function dot(ctx, x, y, radius, color) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function atmosphere(ctx, dark, light, x, y, radius, bounds) {
    const [left, top, width, height] = bounds;
    ctx.fillStyle = dark;
    ctx.fillRect(left, top, width, height);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, dark);
    ctx.fillStyle = gradient;
    ctx.fillRect(left, top, width, height);
  }

  function raster(ctx, color, bounds, spacing = 16) {
    const [left, top, width, height] = bounds;
    ctx.fillStyle = color;
    for (let y = Math.floor(top / spacing) * spacing; y < top + height; y += spacing) {
      for (let x = Math.floor(left / spacing) * spacing; x < left + width; x += spacing) {
        ctx.fillRect(x, y, 1.2, 1.2);
      }
    }
  }

  function decoder(ctx, bounds) {
    atmosphere(ctx, "#0d0e20", "#242344", 390, 170, 390, bounds);
    raster(ctx, "#4b45634d", bounds, 13);
    const iso = (x, y, z = 0) => [381 + x * 1.1 - y * 0.95, 207 + x * 0.38 + y * 0.47 - z];
    const trace = (points, color, size) => line(ctx, points.map(p => iso(...p)), color, size);
    const quad = (x, y, w, h, z) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + h, z), iso(x, y + h, z)];
    const square = (x, y, w, h, z, fill, edge, weight) => face(ctx, quad(x, y, w, h, z), fill, edge, weight);
    function slab(x, y, w, h, z, height, top, sideX, sideY, edge) {
      const base = quad(x, y, w, h, z);
      const upper = quad(x, y, w, h, z + height);
      face(ctx, [base[1], base[2], upper[2], upper[1]], sideX, edge);
      face(ctx, [base[2], base[3], upper[3], upper[2]], sideY, edge);
      face(ctx, upper, top, edge);
    }

    // Staggered fanout tracks escape each edge of the package on a different route.
    for (let side = 0; side < 4; side++) {
      for (let n = 0; n < 21; n++) {
        const offset = (n - 10) * 8;
        const turn = 110 + (10 - Math.abs(n - 10)) * 5.4;
        const spread = (n - 10) * 6.5;
        const end = 224 + ((n * 47 + side * 31) % 160);
        const rotate = (x, y) => [[x, y], [-y, x], [-x, -y], [y, -x]][side];
        const route = [[85, offset], [turn, offset], [turn + Math.abs(spread), offset + spread], [end, offset + spread]].map(p => rotate(...p));
        const vivid = n % 5 === side;
        trace(route, vivid ? "#8379c1" : "#555487", vivid ? 1.5 : 0.85);
        const [vx, vy] = iso(...route[3]);
        dot(ctx, vx, vy, vivid ? 2.3 : 1.65, vivid ? "#aba0ec" : "#726b9a");
        dot(ctx, vx, vy, 0.8, "#14152a");
      }
    }
    for (const [x, y, w, h] of [[-155, -134, 20, 11], [-180, -134, 15, 11], [130, -100, 9, 21], [139, -67, 8, 18], [-70, 152, 22, 9], [-101, 152, 21, 9], [171, 77, 11, 23]]) {
      slab(x, y, w, h, 1, 4, "#4d4d68", "#1e2031", "#333349", "#6c6988");
      square(x, y, 3, h, 5, "#a69faf");
      square(x + w - 3, y, 3, h, 5, "#a69faf");
    }

    slab(-89, -89, 178, 178, 2, 5, "#282b46", "#202139", "#171a33", "#72799d");
    for (let n = -76; n <= 76; n += 7) {
      square(n, 82, 2.6, 11, 6, "#aca9cb");
      square(82, n, 11, 2.6, 6, "#7b80a0");
      square(-92, n, 11, 2.6, 6, "#aaa4c1");
      square(n, -92, 2.6, 11, 6, "#c4b5cc");
    }
    slab(-78, -78, 156, 156, 7, 19, "#393951", "#25283e", "#1e2036", "#9a94b4");
    square(-73, -73, 146, 146, 26, "#303249", "#625e79");
    square(-58, -58, 116, 116, 26.2, "#444052", "#8b748b");
    for (const side of [-1, 1]) {
      for (let i = -51; i <= 51; i += 5) {
        trace([[i, side * 53, 27], [i, side * 45, 27]], "#ac8b8f", 1);
        trace([[side * 53, i, 27], [side * 45, i, 27]], "#998698", 1);
      }
    }
    slab(-44, -44, 88, 88, 27, 4, "#c98258", "#754f4d", "#956451", "#efaa73");
    square(-39, -39, 78, 78, 31.5, "#b37250", "#ffd09a");
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = -35 + col * 18, y = -35 + row * 18;
        square(x, y, 14, 14, 32, ["#b87856", "#d99866", "#c28760", "#d59b73"][(col + row * 3) % 4], "#f3b480", 0.8);
        for (let i = 2; i < 13; i += 3.2) trace([[x + i, y + 2, 32.5], [x + i, y + 12, 32.5]], "#754b41", 0.7);
      }
    }
    for (const [x, y] of [[-67, -67], [66, 66], [-67, 66], [66, -67]]) {
      const p = iso(x, y, 26.5);
      dot(ctx, ...p, 2, "#aea3b7");
    }
  }

  function hackathon(ctx, bounds) {
    atmosphere(ctx, "#1b1518", "#553327", 395, 215, 450, bounds);
    raster(ctx, "#97735e39", bounds, 16);
    // Parallel drawing of the station frontage, its corner dome and surrounding city blocks.
    const project = (x, depth, z = 0) => [367 + x - depth * 0.58, 231 + x * 0.13 - depth * 0.33 - z];
    const path = (points, color, width) => line(ctx, points.map(p => project(...p)), color, width);
    const plane = (points, fill, stroke, weight) => face(ctx, points.map(p => project(...p)), fill, stroke, weight);
    for (let p = -900; p < 900; p += 32) {
      path([[p, -440], [p, 500]], "#a36c4333", 0.85);
      path([[-850, p], [850, p]], "#a36c4333", 0.85);
    }
    for (const d of [-125, -133, -151, -192, 63, 75, 161, 166]) path([[-700, d], [700, d]], "#c28c544c", 1.15);
    for (const x of [-401, -391, -211, -205, 243, 250, 480]) path([[x, -350], [x, 450]], "#c28c544c", 1.1);

    function block(x, y, w, d, z, front, side, roof, edge) {
      plane([[x, y, 0], [x + w, y, 0], [x + w, y, z], [x, y, z]], front, edge);
      plane([[x + w, y, 0], [x + w, y + d, 0], [x + w, y + d, z], [x + w, y, z]], side, edge);
      plane([[x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]], roof, edge);
    }
    const skyline = [
      [-343, 143, 37, 39, 62], [-293, 167, 40, 34, 95], [-235, 160, 47, 33, 83],
      [-170, 164, 39, 31, 119], [-112, 160, 29, 29, 138], [-63, 148, 37, 33, 85],
      [8, 182, 38, 37, 117], [64, 190, 33, 31, 137], [115, 179, 45, 41, 105],
      [190, 160, 41, 37, 158], [245, 171, 39, 32, 108], [304, 139, 54, 42, 87], [385, 153, 51, 35, 59]
    ];
    for (const [x, y, w, d, z] of skyline) {
      block(x, y, w, d, z, "#372a28", "#272122", "#49362c", "#886144");
      for (let floor = 9; floor < z; floor += 8.5) path([[x + 2, y, floor], [x + w - 2, y, floor]], "#79604d", 0.6);
      for (let bay = 6; bay < w; bay += 8.5) path([[x + bay, y, 1], [x + bay, y, z - 2]], "#55453b", 0.7);
      if (z > 120) path([[x + w * 0.6, y + d * 0.4, z], [x + w * 0.6, y + d * 0.4, z + 14]], "#a47d59", 1.1);
    }

    const sand = "#d9a069", trim = "#edbe83", shadow = "#412b26";
    block(-174, 5, 335, 54, 56, "#67412f", "#423029", "#785137", sand);
    for (const z of [4, 9, 26, 31, 48, 53, 58]) path([[-175, 4, z], [161, 4, z]], z === 53 ? trim : "#cc9260", z === 53 ? 2.4 : 1);
    // Deeply recessed windows repeat along the heritage facade.
    for (let x = -163; x < 149; x += 15) {
      const arch = [[x,4,32],[x,4,41],[x+1,4,44],[x+4,4,46],[x+7,4,44],[x+8,4,41],[x+8,4,32]];
      plane(arch, shadow, "#dba574", 1.1);
      plane([[x,4,9],[x,4,23],[x+8,4,23],[x+8,4,9]], "#3f302a", "#a97650", 0.8);
      path([[x+11,4,7],[x+11,4,49]], "#d79e70", 1.1);
    }
    // Corner pavilion and copper dome, based on Flinders Street Station's silhouette.
    block(-160, -6, 76, 53, 68, "#77513b", "#4b332b", "#835c42", trim);
    path([[-162,-7,68],[-84,-7,68]], trim, 2.5);
    for (let x = -154; x <= -96; x += 14) {
      plane([[x,-6,9],[x,-6,28],[x+2,-6,33],[x+5,-6,35],[x+8,-6,32],[x+10,-6,28],[x+10,-6,9]], shadow, sand, 1.25);
      path([[x,-6,39],[x,-6,54],[x+8,-6,54],[x+8,-6,39],[x,-6,39]], trim, 1);
    }
    const [cx, cy] = project(-120, 20, 68);
    ctx.beginPath(); ctx.moveTo(cx - 43, cy);
    ctx.bezierCurveTo(cx - 39, cy - 22, cx - 21, cy - 43, cx - 7, cy - 49);
    ctx.lineTo(cx + 7, cy - 49);
    ctx.bezierCurveTo(cx + 24, cy - 40, cx + 40, cy - 20, cx + 43, cy);
    ctx.ellipse(cx, cy, 43, 7, 0, 0, Math.PI); ctx.closePath();
    ctx.fillStyle = "#805238"; ctx.fill(); ctx.strokeStyle = trim; ctx.lineWidth = 1.65; ctx.stroke();
    for (const fraction of [-0.78,-0.42,0,0.42,0.78]) {
      ctx.beginPath(); ctx.moveTo(cx + fraction * 5, cy - 49);
      ctx.bezierCurveTo(cx + fraction * 23, cy - 39, cx + fraction * 39, cy - 19, cx + fraction * 42, cy + 5);
      ctx.strokeStyle = "#e0a46c"; ctx.lineWidth = 1.1; ctx.stroke();
    }
    for (const [elevation, rx] of [[-3,42],[-16,38],[-30,29]]) {
      ctx.beginPath(); ctx.ellipse(cx, cy + elevation, rx, 5, 0, 0, Math.PI); ctx.strokeStyle = "#a16d49"; ctx.stroke();
    }
    face(ctx, [[cx-7,cy-49],[cx-5,cy-59],[cx+5,cy-59],[cx+7,cy-49]], "#75523b", trim);
    line(ctx, [[cx-7,cy-59],[cx,cy-66],[cx+7,cy-59]], trim, 1.55);
    line(ctx, [[cx,cy-66],[cx,cy-75]], trim, 1.2);
    // Clock tower at the far end of the original frontage.
    block(139, -2, 31, 27, 88, "#72523a", "#4a352a", "#78553c", sand);
    const [clockX,clockY] = project(154,-2,70);
    dot(ctx, clockX, clockY, 7.6, "#e4b57e"); dot(ctx,clockX,clockY,5.8,"#553c2c");
    line(ctx, [[clockX,clockY-4.4],[clockX,clockY],[clockX+3.5,clockY+1]], "#efc48f", 1.2);
    plane([[137,-3,88],[155,10,111],[171,-3,88]], "#78513a", trim, 1.2);
    plane([[171,-3,88],[155,10,111],[171,25,88]], "#49372c", sand, 1);
    path([[155,10,111],[155,10,118]], trim, 1);
    // Tram tracks, sleepers and overhead wire cross the frame at street level.
    for (const d of [-48,-56,-69,-77]) path([[-480,d,0],[530,d,0]], "#d7a771", d === -48 ? 1.5 : 0.95);
    for (let x = -430; x < 500; x += 13) path([[x,-46,0],[x,-78,0]], "#976c4c", 0.7);
    for (const x of [-245, -29, 192, 402]) {
      path([[x,-77,0],[x,-77,43],[x,-54,47]], "#ad7e57", 1.3);
    }
    path([[-550,-54,47],[530,-54,47]], "#bf916452", 1);
  }

  function moku(ctx, bounds) {
    atmosphere(ctx, "#071b20", "#103b3e", 373, 181, 415, bounds);
    const [left, top, width, height] = bounds;
    const right = left + width, bottom = top + height;
    // Angled graticule gives the pair of traces the depth of a tilted instrument display.
    const scope = (u, v) => [380 + u * 0.98 + v * 0.24, 181 + v * 0.88 - u * 0.10];
    const chord = (coords, color, weight) => line(ctx, coords.map(p => scope(...p)), color, weight);
    const span = Math.ceil(Math.max(width, height, 760));
    for (let x = -span; x <= span; x += 23) {
      const major = Math.abs(x + span) % 92 === 0;
      chord([[x, -span], [x, span]], major ? "#37756c99" : "#35746945", major ? 1.15 : 0.7);
    }
    for (let y = -span; y <= span; y += 23) {
      const major = Math.abs(y + span) % 92 === 0;
      chord([[-span, y], [span, y]], major ? "#37756c99" : "#35746945", major ? 1.15 : 0.7);
    }
    chord([[-span,0],[span,0]], "#89c4ab84", 1);
    for (let x = -span; x <= span; x += 10) chord([[x,-2],[x,2]], "#93ccac", 0.9);
    for (let y = -span; y <= span; y += 10) chord([[-2,y],[2,y]], "#93ccac80", 0.9);
    // A high-amplitude burst has a sharp attack and rings down into the noise floor.
    const envelope = x => {
      const t = x + 204;
      return t < 0 ? 0 : (1 - Math.exp(-t / 13)) * Math.exp(-t / 177);
    };
    const burst = x => -12 + Math.sin((x + 201) * 0.072) * (8 + 151 * envelope(x)) + Math.sin(x * 0.028) * 3;
    const response = x => 39 + (14 + 29 * Math.exp(-((x + 65) ** 2) / 29000)) * Math.sin(x * 0.041 + 0.52) + 8 * Math.sin(x * 0.084);
    const points = func => {
      const data = [];
      for (let x = -span; x <= span; x += 1.5) data.push(scope(x, func(x)));
      return data;
    };
    // Square-wave trigger in the lower channel.
    const trigger = [];
    for (let x = -span; x <= span; x += 86) {
      trigger.push([x,125], [x+16,125], [x+16,109], [x+52,109], [x+52,125], [x+86,125]);
    }
    chord(trigger, "#609e9878", 1.15);
    const echo = points(response), pulse = points(burst);
    line(ctx, echo, "#3cc9b61b", 7); line(ctx, echo, "#4baea5", 1.65);
    line(ctx, pulse, "#6bfbc519", 13); line(ctx, pulse, "#70fbc33a", 6);
    line(ctx, pulse, "#82f5ba", 2.75); line(ctx, pulse, "#d9ffd8", 0.85);

    const cursors = [-184, 143];
    ctx.setLineDash([4,5]);
    for (const u of cursors) chord([[u,-124],[u,135]], "#e0cf788a", 1.1);
    ctx.setLineDash([]);
    for (const u of cursors) {
      const [cx,cy] = scope(u,-125);
      face(ctx, [[cx-5,cy-4],[cx+5,cy-4],[cx,cy+3]], "#ddd08b");
    }
    const marker = scope(-184,burst(-184));
    dot(ctx, ...marker, 4.2, "#b4efb4"); dot(ctx, ...marker, 2.2, "#276658");
    // Edge falloff leaves the instrument readable even on very wide banners.
    const veil = ctx.createLinearGradient(left, 0, right, 0);
    veil.addColorStop(0, "#0617198a"); veil.addColorStop(0.18, "#06171900");
    veil.addColorStop(0.82, "#06171900"); veil.addColorStop(1, "#0617198a");
    ctx.fillStyle = veil; ctx.fillRect(left,top,width,bottom-top);
  }

  const plates = { decoder, hackathon, moku };
  function draw(canvas) {
    const render = plates[canvas.dataset.art];
    const rect = canvas.getBoundingClientRect();
    if (!render || !rect.width || !rect.height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * density);
    canvas.height = Math.round(rect.height * density);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = Math.min(canvas.width / 650, canvas.height / 325);
    const w = canvas.width / scale, h = canvas.height / scale;
    const left = 380 - w / 2, top = 180 - h / 2;
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    render(ctx, [left, top, w, h]);
    canvas.dataset.drawn = "true";
  }

  const observer = typeof ResizeObserver === "function"
    ? new ResizeObserver(entries => entries.forEach(entry => draw(entry.target)))
    : null;
  function register(canvas) {
    if (!registered.has(canvas)) {
      registered.add(canvas);
      observer?.observe(canvas);
    }
    draw(canvas);
  }
  function scan(root) {
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.matches?.("canvas[data-art]")) register(root);
    root.querySelectorAll("canvas[data-art]").forEach(register);
  }
  scan(document);
  new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === "attributes") register(change.target);
      else change.addedNodes.forEach(scan);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-art"] });
  if (!observer) window.addEventListener("resize", () => scan(document));
})();
