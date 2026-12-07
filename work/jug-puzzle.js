(() => {
  const study = document.querySelector(".pour-study");
  if (!study) return;

  // Recorded moves from Mohit's January 2025 notebook. T is the tap and S the sink.
  const moves = "TC CA TC CA AS CA TC CA TC AB CA TC CA AS CA TC CA AS CA TC CA TC CA AS CA TC CA TC CA AS CA TC CA AS CA TC CA TC CA".split(" ");
  const names = "ABC";
  const capacities = [Math.sqrt(5), Math.sqrt(3), Math.sqrt(2)];
  const states = [[0, 0, 0]];
  for (const [from, to] of moves) {
    const volumes = [...states[states.length - 1]];
    const source = names.indexOf(from);
    const destination = names.indexOf(to);
    if (from === "T") volumes[destination] = capacities[destination];
    else if (to === "S") volumes[source] = 0;
    else {
      const poured = Math.min(volumes[source], capacities[destination] - volumes[destination]);
      volumes[source] -= poured;
      volumes[destination] += poured;
    }
    states.push(volumes);
  }

  const vessels = Array.from(study.querySelectorAll(".glass-column"));
  const controls = study.querySelector(".pour-controls");
  const slider = controls.querySelector("input");
  const previous = controls.querySelector("[data-previous]");
  const next = controls.querySelector("[data-next]");
  const count = study.querySelector(".pour-count");
  const action = study.querySelector(".pour-action");
  const status = study.querySelector('[role="status"]');

  function describe(step) {
    if (step === 0) return "Start with three empty jugs";
    const [from, to] = moves[step - 1];
    if (from === "T") return "Fill " + to + " from the tap";
    if (to === "S") return "Empty " + from + " into the sink";
    return "Pour " + from + " into " + to;
  }

  function show(step, announce) {
    const readings = states[step].map(volume => volume ? volume.toFixed(5) : "0");
    vessels.forEach((vessel, i) => {
      vessel.style.setProperty("--level", states[step][i] / capacities[i]);
      vessel.querySelector(".jug-reading").textContent = readings[i];
    });
    const move = "Move " + step + " of " + moves.length;
    const label = describe(step);
    count.textContent = move;
    action.textContent = step === moves.length ? label + " · target reached" : label;
    slider.value = step;
    const description = move + ". " + action.textContent + ". A " + readings[0] + ", B " + readings[1] + ", C " + readings[2] + ".";
    slider.setAttribute("aria-valuetext", description);
    if (announce) status.textContent = description;
    previous.setAttribute("aria-disabled", String(step === 0));
    next.setAttribute("aria-disabled", String(step === moves.length));
  }

  slider.addEventListener("input", () => show(slider.valueAsNumber, false));
  previous.addEventListener("click", () => { if (slider.valueAsNumber > 0) show(slider.valueAsNumber - 1, true); });
  next.addEventListener("click", () => { if (slider.valueAsNumber < moves.length) show(slider.valueAsNumber + 1, true); });
  show(slider.valueAsNumber, false);
  controls.hidden = false;
})();
