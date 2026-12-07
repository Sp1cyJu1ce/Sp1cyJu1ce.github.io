(() => {
  const side = 5;
  const count = side * side;
  const id = (row, column) => row * side + column;
  const position = q => [q % side * 100, Math.floor(q / side) * 100];
  const components = ["x", "z"];
  const pauli = (x, z) => x && z ? "Y" : x ? "X" : z ? "Z" : "";

  function makeChecks() {
    const checks = [];
    function add(type, qubits, center, outline) {
      checks.push({type, qubits, center, outline});
    }
    for (let row = 0; row < side - 1; row++) {
      for (let col = 0; col < side - 1; col++) {
        add((row + col) % 2 ? "z" : "x",
          [id(row, col), id(row, col + 1), id(row + 1, col), id(row + 1, col + 1)],
          [100 * col + 50, 100 * row + 50], `M${col * 100} ${row * 100}h100v100h-100Z`);
      }
    }
    const edge = (side - 1) * 100;
    for (let i = 0; i < side - 1; i++) {
      const a = i * 100, b = a + 100, mid = a + 50;
      if (i % 2) {
        add("x", [id(0, i), id(0, i + 1)], [mid, -22], `M${a} 0A50 50 0 0 1 ${b} 0Z`);
        add("z", [id(i, side - 1), id(i + 1, side - 1)], [edge + 22, mid], `M${edge} ${a}A50 50 0 0 1 ${edge} ${b}Z`);
      } else {
        add("x", [id(side - 1, i), id(side - 1, i + 1)], [mid, edge + 22], `M${a} ${edge}A50 50 0 0 0 ${b} ${edge}Z`);
        add("z", [id(i, 0), id(i + 1, 0)], [-22, mid], `M0 ${a}A50 50 0 0 0 0 ${b}Z`);
      }
    }
    return checks;
  }

  function makeMatcher(detectingChecks) {
    const boundary = detectingChecks.length;
    const edges = Array.from({length: boundary + 1}, () => []);
    for (let q = 0; q < count; q++) {
      const neighbors = [];
      detectingChecks.forEach((check, i) => { if (check.qubits.includes(q)) neighbors.push(i); });
      const [a, b = boundary] = neighbors;
      edges[a].push({next: b, q});
      edges[b].push({next: a, q});
    }
    // All single-qubit steps have equal cost. Paths may finish at a boundary
    // but must not cross it and reappear at the other side of the patch.
    const paths = detectingChecks.map((_, start) => {
      const distance = Array(boundary + 1).fill(Infinity);
      const previous = [];
      const queue = [start];
      distance[start] = 0;
      for (let i = 0; i < queue.length; i++) {
        const node = queue[i];
        if (node === boundary) continue;
        for (const {next, q} of edges[node]) {
          if (distance[next] !== Infinity) continue;
          distance[next] = distance[node] + 1;
          previous[next] = {node, q};
          queue.push(next);
        }
      }
      return {distance, previous};
    });

    return function match(defects) {
      // A check can match another defect or the nearest compatible edge.
      // With at most twelve defects, all pairings fit comfortably in a bitmask.
      const memo = new Map();
      function best(mask) {
        if (!mask) return {weight: 0};
        if (memo.has(mask)) return memo.get(mask);
        const i = 31 - Math.clz32(mask);
        const from = defects[i];
        const rest = mask & ~(1 << i);
        const distance = paths[from].distance;
        let choice = {weight: distance[boundary] + best(rest).weight, from, to: boundary, rest};
        for (let j = 0; j < i; j++) {
          if (!(rest & (1 << j))) continue;
          const remaining = rest & ~(1 << j);
          const weight = distance[defects[j]] + best(remaining).weight;
          if (weight < choice.weight) choice = {weight, from, to: defects[j], rest: remaining};
        }
        memo.set(mask, choice);
        return choice;
      }
      const fix = new Uint8Array(count);
      const routes = [];
      let mask = (1 << defects.length) - 1;
      while (mask) {
        const pair = best(mask);
        let node = pair.to;
        const route = [];
        while (node !== pair.from) {
          const step = paths[pair.from].previous[node];
          fix[step.q] ^= 1;
          route.unshift({check: detectingChecks[step.node], q: step.q});
          node = step.node;
        }
        routes.push({steps: route, end: detectingChecks[pair.to]});
        mask = pair.rest;
      }
      return {fix, routes};
    };
  }

  function makeComponentDecoder(checks, type) {
    const detectors = checks.filter(check => check.type !== type);
    const match = makeMatcher(detectors);
    return errors => {
      const defects = [];
      detectors.forEach((check, i) => {
        if (check.qubits.reduce((bit, q) => bit ^ errors[q], 0)) defects.push(i);
      });
      // Matching sees only the fired checks. The deliberately injected error
      // is known to the demonstration, so it can also evaluate the recovery.
      const {fix, routes} = match(defects);
      let logical = 0;
      for (let i = 0; i < side; i++) {
        const q = type === "x" ? id(0, i) : id(i, 0);
        logical ^= errors[q] ^ fix[q];
      }
      return {fix, routes, logical, lit: defects.map(i => detectors[i])};
    };
  }

  function svgElement(parent, name, attributes = {}) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    parent.append(element);
    return element;
  }

  function routePoints(route) {
    const points = [];
    for (const step of route.steps) points.push(step.check.center, position(step.q));
    if (route.end) points.push(route.end.center);
    else {
      const [cx, cy] = points[points.length - 2];
      const [qx, qy] = points[points.length - 1];
      const length = Math.hypot(qx - cx, qy - cy);
      points.push([qx + 35 * (qx - cx) / length, qy + 35 * (qy - cy) / length]);
    }
    return points.map(pair => pair.join(",")).join(" ");
  }

  function mount(root) {
    const svg = root.querySelector("#lat");
    const controls = root.querySelector("[data-lattice-controls]");
    const output = root.querySelector("#lat-out");
    const xButton = root.querySelector("#ex"), zButton = root.querySelector("#ez");
    const clearButton = root.querySelector("#clr"), randomButton = root.querySelector("#rnd");
    const exampleButton = root.querySelector("[data-lattice-example]");
    const exampleTitle = exampleButton?.textContent;
    if (!svg || !output || !xButton || !zButton || !clearButton || !randomButton) return;
    const checks = makeChecks();
    const decoder = {x: makeComponentDecoder(checks, "x"), z: makeComponentDecoder(checks, "z")};
    const errors = {x: new Uint8Array(count), z: new Uint8Array(count)};
    let mode = "x", active = id(2, 2), nextExample = 0;

    svg.replaceChildren();
    const tiles = svgElement(svg, "g", {"aria-hidden": true});
    const overlays = svgElement(svg, "g", {"aria-hidden": true, class: "recovery-layer"});
    const letters = svgElement(svg, "g", {"aria-hidden": true});
    for (const check of checks) {
      check.tile = svgElement(tiles, "path", {d: check.outline, class: "check-tile " + check.type});
      const [x, y] = check.center;
      check.letter = svgElement(letters, "text", {x, y, class: "check-letter " + check.type});
      check.letter.textContent = check.type.toUpperCase();
    }
    const cells = Array.from({length: count}, (_, q) => {
      const button = svgElement(svg, "g", {role: "button", tabindex: q === active ? 0 : -1,
        class: "data-qubit", transform: "translate(" + position(q).join(" ") + ")"});
      svgElement(button, "circle", {class: "touch-area", r: 44});
      svgElement(button, "circle", {class: "qubit-dot", r: 12});
      const letter = svgElement(button, "text", {class: "qubit-letter"});
      button.addEventListener("focus", () => select(q));
      function flip() {
        select(q);
        errors[mode][q] ^= 1;
        nextExample = 0;
        render();
      }
      button.addEventListener("click", flip);
      button.addEventListener("keydown", event => {
        const row = Math.floor(q / side), col = q % side;
        const neighbors = {
          ArrowLeft: id(row, Math.max(0, col - 1)), ArrowRight: id(row, Math.min(side - 1, col + 1)),
          ArrowUp: id(Math.max(0, row - 1), col), ArrowDown: id(Math.min(side - 1, row + 1), col),
          Home: id(row, 0), End: id(row, side - 1)
        };
        const next = neighbors[event.key];
        if (Number.isInteger(next)) {
          event.preventDefault();
          cells[next].button.focus({preventScroll: true});
        } else if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          if (!event.repeat) flip();
        }
      });
      return {button, letter};
    });

    function select(q) {
      cells[active].button.setAttribute("tabindex", "-1");
      active = q;
      cells[q].button.setAttribute("tabindex", "0");
    }
    function reset() { errors.x.fill(0); errors.z.fill(0); }
    function refreshLabels(results) {
      xButton.setAttribute("aria-pressed", String(mode === "x"));
      zButton.setAttribute("aria-pressed", String(mode === "z"));
      cells.forEach(({button, letter}, q) => {
        const symbol = pauli(errors.x[q], errors.z[q]);
        const correction = pauli(results.x.fix[q], results.z.fix[q]);
        letter.textContent = symbol;
        button.classList.toggle("has-error", Boolean(symbol));
        button.setAttribute("aria-pressed", String(Boolean(errors[mode][q])));
        const address = "Row " + (Math.floor(q / side) + 1) + ", column " + (q % side + 1);
        button.setAttribute("aria-label", address + (symbol ? ", " + symbol + " error" : ", no error") +
          (correction ? ", proposed " + correction + " correction" : "") + ". Toggle " + mode.toUpperCase());
      });
    }
    let results;
    function render(intro = "", animated = true) {
      if (exampleButton) exampleButton.textContent = exampleTitle;
      results = {x: decoder.x(errors.x), z: decoder.z(errors.z)};
      const lit = new Set([...results.x.lit, ...results.z.lit]);
      for (const check of checks) {
        check.tile.classList.toggle("fired", lit.has(check));
        check.letter.classList.toggle("fired", lit.has(check));
      }
      overlays.replaceChildren();
      for (const type of components) {
        for (const route of results[type].routes) {
          const points = routePoints(route);
          svgElement(overlays, "polyline", {points, class: "route-halo"});
          svgElement(overlays, "polyline", {points, class: "recovery-route " + type});
        }
      }
      for (const type of components) results[type].fix.forEach((correct, q) => {
        if (!correct) return;
        const [cx, cy] = position(q);
        svgElement(overlays, "circle", {cx, cy, r: type === "x" ? 24 : 32,
          class: "recovery-ring " + type + (animated ? " mark" : "")});
      });
      refreshLabels(results);
      const fired = components.map(type => {
        const n = (type === "x" ? results.z : results.x).lit.length;
        return n ? n + " " + type.toUpperCase() + (n === 1 ? " check" : " checks") : "";
      }).filter(Boolean);
      const tally = {X: 0, Z: 0, Y: 0};
      for (let q = 0; q < count; q++) {
        const correction = pauli(results.x.fix[q], results.z.fix[q]);
        if (correction) tally[correction]++;
      }
      const fixes = Object.entries(tally).filter(([, n]) => n > 0)
        .map(([type, n]) => type + " on " + n + (n === 1 ? " qubit" : " qubits"));
      const failure = pauli(results.x.logical, results.z.logical);
      let message = fired.length ? fired.join(" and ") + " fired." : "No checks fired.";
      if (fixes.length) message += " Matching suggests " + fixes.join(" and ") + ".";
      if (failure) message += " A logical " + failure + " remains.";
      else if (errors.x.some(Boolean) || errors.z.some(Boolean)) message += " The logical state is preserved.";
      else message += " Choose a dot to add an error.";
      output.textContent = intro + message;
    }
    for (const [button, type] of [[xButton, "x"], [zButton, "z"]]) {
      button.addEventListener("click", () => { mode = type; refreshLabels(results); });
    }
    clearButton.addEventListener("click", () => { reset(); nextExample = 0; render(); });
    randomButton.addEventListener("click", () => {
      reset();
      nextExample = 0;
      const remaining = Array.from({length: count}, (_, q) => q);
      for (let i = 0; i < 3; i++) {
        const [q] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
        const pauli = Math.floor(Math.random() * 3);
        errors.x[q] = Number(pauli !== 1);
        errors.z[q] = Number(pauli !== 0);
      }
      render();
    });
    exampleButton?.addEventListener("click", () => {
      reset();
      mode = "x";
      const rows = nextExample === 0 ? [0, 1] : [2, 3, 4];
      for (const row of rows) errors.x[id(row, 2)] = 1;
      render(nextExample === 0 ? "Two X errors in column three. " : "Three X errors give the same clues. ");
      exampleButton.textContent = nextExample === 0 ? "Try three errors with the same clues" : "Show the two-error pattern again";
      nextExample = 1 - nextExample;
    });
    errors.x[active] = 1;
    render("", false);
    svg.removeAttribute("hidden");
    if (controls) controls.hidden = false;
    const fallback = root.querySelector("[data-lattice-fallback]");
    if (fallback) fallback.hidden = true;
    root.dataset.latticeReady = "";
  }

  const root = document.querySelector("[data-surface-code]");
  if (root && !root.hasAttribute("data-lattice-ready")) mount(root);
})();
