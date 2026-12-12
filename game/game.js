(function () {
  const canvas = document.getElementById("course");
  const ctx = canvas.getContext("2d");
  const resultEl = document.getElementById("result");
  const strokesEl = document.getElementById("strokes");
  const toPinEl = document.getElementById("toPin");
  const lieEl = document.getElementById("lie");
  const aimLabel = document.getElementById("aimLabel");
  const powerInput = document.getElementById("power");
  const powerLabel = document.getElementById("powerLabel");
  const clubsEl = document.getElementById("clubs");
  const swingBtn = document.getElementById("swing");

  const CLUBS = [
    { id: "driver", name: "Driver", carry: 230 },
    { id: "wood", name: "3-wood", carry: 205 },
    { id: "iron5", name: "5-iron", carry: 165 },
    { id: "iron7", name: "7-iron", carry: 145 },
    { id: "iron9", name: "9-iron", carry: 120 },
    { id: "pw", name: "PW", carry: 95 },
    { id: "sw", name: "SW", carry: 58 },
    { id: "putter", name: "Putter", carry: 28 },
  ];

  const hole = {
    par: 4,
    tee: { x: 0, y: 8 },
    pin: { x: 6, y: 348 },
  };

  let ball = { x: hole.tee.x, y: hole.tee.y };
  let lastSafe = { x: ball.x, y: ball.y };
  let strokes = 0;
  let aimOffset = 0;
  let clubId = "driver";
  let finished = false;
  let animating = false;
  let trail = [];

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function lieAt(x, y) {
    if (y < -8 || y > 390 || Math.abs(x) > 48) return "out";
    if (x > 14 && x < 34 && y > 150 && y < 188) return "water";
    if (Math.hypot(x + 10, y - 318) < 9) return "bunker";
    if (Math.hypot(x - 16, y - 332) < 8) return "bunker";
    if (Math.hypot((x - hole.pin.x) / 16, (y - hole.pin.y) / 18) < 1) return "green";
    if (y < 22 && Math.abs(x) < 10) return "tee";
    const fairwayCenter = Math.sin(y / 70) * 6;
    if (y > 18 && y < 328 && Math.abs(x - fairwayCenter) < 13) return "fairway";
    return "rough";
  }

  function lieName(lie) {
    switch (lie) {
      case "tee": return "Tee";
      case "fairway": return "Fairway";
      case "rough": return "Rough";
      case "bunker": return "Bunker";
      case "water": return "Water";
      case "green": return "Green";
      case "out": return "Out of bounds";
      case "holed": return "Holed";
      default: {
        const unreachable = lie;
        throw new Error("Unknown lie: " + unreachable);
      }
    }
  }

  function selectedClub() {
    return CLUBS.find((club) => club.id === clubId) || CLUBS[0];
  }

  function headingToPin() {
    return Math.atan2(hole.pin.x - ball.x, hole.pin.y - ball.y);
  }

  function aimRadians() {
    return headingToPin() + (aimOffset * Math.PI) / 180;
  }

  function renderClubs() {
    clubsEl.innerHTML = "";
    CLUBS.forEach((club) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = club.name;
      button.dataset.club = club.id;
      if (club.id === clubId) button.classList.add("selected");
      button.addEventListener("click", () => {
        clubId = club.id;
        renderClubs();
      });
      clubsEl.appendChild(button);
    });
  }

  function updateHud() {
    const lie = finished ? "holed" : lieAt(ball.x, ball.y);
    strokesEl.textContent = String(strokes);
    toPinEl.textContent = Math.round(dist(ball, hole.pin)) + " yd";
    lieEl.textContent = lieName(lie);
    const aimText = aimOffset === 0 ? "at the pin" : (aimOffset < 0 ? Math.abs(aimOffset) + "° left" : aimOffset + "° right");
    aimLabel.textContent = "Aim: " + aimText;
    powerLabel.textContent = powerInput.value + "%";
    swingBtn.disabled = animating || finished;
  }

  function worldToScreen(x, y) {
    const padX = 36;
    const padY = 28;
    const sx = padX + ((x + 50) / 100) * (canvas.width - padX * 2);
    const sy = canvas.height - padY - ((y + 6) / 400) * (canvas.height - padY * 2);
    return { x: sx, y: sy };
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#245c34";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#1b4a2b";
    for (let i = 0; i < 18; i++) {
      const p = worldToScreen(-42 + (i % 5) * 4, 30 + i * 18);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      const q = worldToScreen(40 - (i % 4) * 3, 40 + i * 17);
      ctx.beginPath();
      ctx.arc(q.x, q.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    for (let y = 16; y <= 330; y += 4) {
      const c = Math.sin(y / 70) * 6;
      const left = worldToScreen(c - 13, y);
      if (y === 16) ctx.moveTo(left.x, left.y);
      else ctx.lineTo(left.x, left.y);
    }
    for (let y = 330; y >= 16; y -= 4) {
      const c = Math.sin(y / 70) * 6;
      const right = worldToScreen(c + 13, y);
      ctx.lineTo(right.x, right.y);
    }
    ctx.closePath();
    ctx.fillStyle = "#3f8f4e";
    ctx.fill();

    const tee = worldToScreen(0, 12);
    ctx.fillStyle = "#2f6d3c";
    ctx.fillRect(tee.x - 16, tee.y - 8, 32, 16);

    const waterA = worldToScreen(14, 188);
    const waterB = worldToScreen(34, 150);
    ctx.fillStyle = "#2d6f9e";
    ctx.beginPath();
    ctx.ellipse((waterA.x + waterB.x) / 2, (waterA.y + waterB.y) / 2, Math.abs(waterB.x - waterA.x) / 2, Math.abs(waterB.y - waterA.y) / 2, 0, 0, Math.PI * 2);
    ctx.fill();

    [[-10, 318, 9], [16, 332, 8]].forEach(([x, y, r]) => {
      const p = worldToScreen(x, y);
      const edge = worldToScreen(x + r, y);
      ctx.fillStyle = "#d8c27a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.abs(edge.x - p.x), 0, Math.PI * 2);
      ctx.fill();
    });

    const green = worldToScreen(hole.pin.x, hole.pin.y);
    const greenEdge = worldToScreen(hole.pin.x + 16, hole.pin.y);
    const greenTop = worldToScreen(hole.pin.x, hole.pin.y + 18);
    ctx.fillStyle = "#6fbf62";
    ctx.beginPath();
    ctx.ellipse(green.x, green.y, Math.abs(greenEdge.x - green.x), Math.abs(greenTop.y - green.y), 0, 0, Math.PI * 2);
    ctx.fill();

    const pin = worldToScreen(hole.pin.x, hole.pin.y);
    ctx.fillStyle = "#f4f7f2";
    ctx.beginPath();
    ctx.arc(pin.x, pin.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f4f7f2";
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(pin.x, pin.y - 16);
    ctx.stroke();
    ctx.fillStyle = "#d64545";
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y - 16);
    ctx.lineTo(pin.x + 10, pin.y - 12);
    ctx.lineTo(pin.x, pin.y - 8);
    ctx.fill();

    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.beginPath();
      trail.forEach((point, index) => {
        const p = worldToScreen(point.x, point.y);
        if (index === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    if (!finished && !animating) {
      const aim = aimRadians();
      const preview = selectedClub().carry * (Number(powerInput.value) / 100);
      const end = {
        x: ball.x + Math.sin(aim) * Math.min(preview, 80),
        y: ball.y + Math.cos(aim) * Math.min(preview, 80),
      };
      const from = worldToScreen(ball.x, ball.y);
      const to = worldToScreen(end.x, end.y);
      ctx.strokeStyle = "#f0c14a";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const ballPos = worldToScreen(ball.x, ball.y);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ballPos.x, ballPos.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1b2414";
    ctx.stroke();
  }

  function scoreName(total) {
    const diff = total - hole.par;
    if (total === 1) return "Hole in one";
    if (diff <= -2) return "Eagle";
    if (diff === -1) return "Birdie";
    if (diff === 0) return "Par";
    if (diff === 1) return "Bogey";
    if (diff === 2) return "Double bogey";
    return diff + " over par";
  }

  function animate(path, done) {
    animating = true;
    updateHud();
    const start = performance.now();
    const duration = Math.min(1400, 400 + path.length * 8);
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const index = Math.min(path.length - 1, Math.floor(t * (path.length - 1)));
      ball = { x: path[index].x, y: path[index].y };
      trail = path.slice(0, index + 1);
      draw();
      if (t < 1) requestAnimationFrame(frame);
      else {
        ball = { x: path[path.length - 1].x, y: path[path.length - 1].y };
        animating = false;
        done();
      }
    }
    requestAnimationFrame(frame);
  }

  function pathBetween(from, to, steps) {
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lift = Math.sin(t * Math.PI) * 0;
      points.push({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t + lift,
      });
    }
    return points;
  }

  function swing() {
    if (animating || finished) return;
    const club = selectedClub();
    const power = Number(powerInput.value) / 100;
    const lie = lieAt(ball.x, ball.y);
    let carry = club.carry * power;
    if (lie === "rough") carry *= 0.82;
    if (lie === "bunker") carry *= 0.62;
    if (club.id === "putter" && lie !== "green") carry *= 0.35;

    const miss = (Math.random() - 0.5) * (club.id === "putter" ? 2 : 6);
    const aim = aimRadians() + (miss * Math.PI) / 180;
    const landing = {
      x: ball.x + Math.sin(aim) * carry,
      y: ball.y + Math.cos(aim) * carry,
    };

    let roll = club.id === "putter" ? 0 : carry * 0.08;
    const landLie = lieAt(landing.x, landing.y);
    if (landLie === "fairway") roll *= 1.15;
    if (landLie === "rough" || landLie === "bunker") roll *= 0.35;
    if (landLie === "green") roll *= 0.55;
    if (landLie === "water" || landLie === "out") roll = 0;

    const rested = {
      x: landing.x + Math.sin(aim) * roll,
      y: landing.y + Math.cos(aim) * roll,
    };

    strokes += 1;
    const start = { x: ball.x, y: ball.y };
    const path = pathBetween(start, rested, 28);

    animate(path, () => {
      const finalLie = lieAt(ball.x, ball.y);
      const yards = Math.round(dist(start, ball));
      const toPin = dist(ball, hole.pin);

      if (finalLie === "water" || finalLie === "out") {
        strokes += 1;
        ball = { x: lastSafe.x, y: lastSafe.y };
        const penalty = finalLie === "water" ? "Into the water." : "Out of bounds.";
        trail = [];
        const dropLie = lieAt(ball.x, ball.y);
        const dropPlace = dropLie === "tee" ? "on the tee" : "in the " + lieName(dropLie).toLowerCase();
        resultEl.textContent = club.name + ", " + yards + " yards. " + penalty + " One penalty stroke. Dropped at the previous spot, " + dropPlace + ", " + Math.round(dist(ball, hole.pin)) + " yards to the pin. Stroke count is " + strokes + ".";
        updateHud();
        draw();
        return;
      }

      lastSafe = { x: ball.x, y: ball.y };

      if (toPin <= 2.2 && (finalLie === "green" || club.id === "putter" || toPin <= 1.2)) {
        finished = true;
        ball = { x: hole.pin.x, y: hole.pin.y };
        resultEl.textContent = "Holed out in " + strokes + ". " + scoreName(strokes) + " on this par " + hole.par + ". Last shot: " + club.name + ", " + yards + " yards.";
        updateHud();
        draw();
        return;
      }

      if (toPin <= 4 && finalLie === "green" && club.id === "putter") {
        resultEl.textContent = "Putt of " + yards + " yards stopped " + toPin.toFixed(1) + " yards from the cup. " + Math.round(toPin) + " yards left.";
      } else {
        resultEl.textContent = club.name + " at " + Math.round(power * 100) + "%, " + yards + " yards. Finished in the " + lieName(finalLie).toLowerCase() + ". " + Math.round(toPin) + " yards to the pin. Strokes: " + strokes + ".";
      }

      if (finalLie === "green" && clubId !== "putter") {
        clubId = "putter";
        renderClubs();
      }
      updateHud();
      draw();
    });
  }

  function reset() {
    ball = { x: hole.tee.x, y: hole.tee.y };
    lastSafe = { x: ball.x, y: ball.y };
    strokes = 0;
    aimOffset = 0;
    clubId = "driver";
    finished = false;
    animating = false;
    trail = [];
    powerInput.value = "85";
    resultEl.textContent = "Aim, set the power, and swing. This hole uses sample terrain.";
    renderClubs();
    updateHud();
    draw();
  }

  document.getElementById("aimLeft").addEventListener("click", () => {
    aimOffset = Math.max(-40, aimOffset - 5);
    updateHud();
    draw();
  });
  document.getElementById("aimRight").addEventListener("click", () => {
    aimOffset = Math.min(40, aimOffset + 5);
    updateHud();
    draw();
  });
  powerInput.addEventListener("input", () => {
    updateHud();
    draw();
  });
  swingBtn.addEventListener("click", swing);
  document.getElementById("reset").addEventListener("click", reset);

  canvas.addEventListener("pointerdown", (event) => {
    if (animating || finished) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const ballPos = worldToScreen(ball.x, ball.y);
    const pinPos = worldToScreen(hole.pin.x, hole.pin.y);
    const targetAngle = Math.atan2(x - ballPos.x, ballPos.y - (event.clientY - rect.top) / rect.height * canvas.height);
    const pinAngle = Math.atan2(pinPos.x - ballPos.x, ballPos.y - pinPos.y);
    let offset = ((targetAngle - pinAngle) * 180) / Math.PI;
    if (offset > 180) offset -= 360;
    if (offset < -180) offset += 360;
    aimOffset = Math.max(-40, Math.min(40, Math.round(offset)));
    updateHud();
    draw();
  });

  reset();
})();
