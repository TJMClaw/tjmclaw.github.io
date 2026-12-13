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

  const course = [
    { number: 1, par: 4, length: 340 },
    { number: 2, par: 3, length: 165 },
    { number: 3, par: 5, length: 480 },
    { number: 4, par: 4, length: 390 },
    { number: 5, par: 3, length: 142 },
    { number: 6, par: 4, length: 355 },
    { number: 7, par: 5, length: 510 },
    { number: 8, par: 4, length: 372 },
    { number: 9, par: 4, length: 405 },
  ];

  function makeHole(def) {
    return {
      number: def.number,
      par: def.par,
      length: def.length,
      tee: { x: 0, y: 8 },
      pin: { x: 6, y: 8 + def.length },
    };
  }

  let holeIndex = 0;
  let hole = makeHole(course[0]);
  let scores = course.map(() => null);
  let ballHeight = 0;
  let lastShot = null;
  let cameraOrigin = null;

  let ball = { x: hole.tee.x, y: hole.tee.y };
  let lastSafe = { x: ball.x, y: ball.y };
  let strokes = 0;
  let aimOffset = 0;
  let clubId = "driver";
  let finished = false;
  let animating = false;
  let trail = [];
  let swingSource = "screen";
  const analyticsKey = "homeHoleAnalytics";

  function loadAnalytics() {
    try {
      const raw = localStorage.getItem(analyticsKey);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.shots) && Array.isArray(parsed.rounds)) return parsed;
    } catch (error) {
      return { shots: [], rounds: [] };
    }
    return { shots: [], rounds: [] };
  }

  function saveAnalytics(data) {
    data.shots = data.shots.slice(-200);
    data.rounds = data.rounds.slice(-50);
    localStorage.setItem(analyticsKey, JSON.stringify(data));
  }

  function recordShot(entry) {
    const data = loadAnalytics();
    data.shots.push(entry);
    saveAnalytics(data);
    renderAnalytics();
  }

  function recordRound(total) {
    const data = loadAnalytics();
    data.rounds.push({ at: Date.now(), strokes: total, result: scoreName(total) });
    saveAnalytics(data);
    renderAnalytics();
  }

  function average(values) {
    if (!values.length) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  function renderAnalytics() {
    const statsEl = document.getElementById("analyticsStats");
    const clubsElStats = document.getElementById("analyticsClubs");
    const shotsEl = document.getElementById("analyticsShots");
    if (!statsEl) return;
    const data = loadAnalytics();
    const shots = data.shots;
    const rounds = data.rounds;
    const liveShots = shots.filter((shot) => shot.source !== "screen").length;
    const penalties = shots.filter((shot) => shot.penalty).length;
    const putts = shots.filter((shot) => shot.club === "Putter").length;
    const teeShots = shots.filter((shot) => shot.startLie === "tee" && shot.club !== "Putter");
    const fairways = teeShots.filter((shot) => shot.lie === "fairway").length;
    const best = rounds.length ? Math.min.apply(null, rounds.map((round) => round.strokes)) : null;
    const cards = [
      ["Shots", String(shots.length)],
      ["Live swings", String(liveShots)],
      ["Rounds finished", String(rounds.length)],
      ["Average score", rounds.length ? average(rounds.map((round) => round.strokes)).toFixed(1) : "—"],
      ["Best score", best === null ? "—" : String(best)],
      ["Average power", shots.length ? Math.round(average(shots.map((shot) => shot.power))) + "%" : "—"],
      ["Average distance", shots.length ? Math.round(average(shots.map((shot) => shot.yards))) + " yd" : "—"],
      ["Longest shot", shots.length ? Math.max.apply(null, shots.map((shot) => shot.yards)) + " yd" : "—"],
      ["Fairways hit", teeShots.length ? Math.round((fairways / teeShots.length) * 100) + "%" : "—"],
      ["Putts", String(putts)],
      ["Penalties", String(penalties)],
      ["Holed shots", String(shots.filter((shot) => shot.holed).length)],
    ];
    statsEl.innerHTML = cards.map((card) => "<div><span>" + card[0] + "</span><strong>" + card[1] + "</strong></div>").join("");

    const byClub = {};
    shots.forEach((shot) => {
      if (!byClub[shot.club]) byClub[shot.club] = [];
      byClub[shot.club].push(shot);
    });
    const clubNames = Object.keys(byClub);
    clubsElStats.innerHTML = clubNames.length
      ? clubNames.map((name) => {
          const list = byClub[name];
          return "<div class=\"club-stat\"><span>" + name + "</span><strong>" + list.length + (list.length === 1 ? " shot" : " shots") + " · " + Math.round(average(list.map((shot) => shot.yards))) + " yd avg · " + Math.round(average(list.map((shot) => shot.power))) + "% power</strong></div>";
        }).join("")
      : "<p class=\"analytics-note\">No club data yet.</p>";

    const recent = shots.slice(-8).reverse();
    shotsEl.innerHTML = recent.length
      ? recent.map((shot) => "<li>" + shot.club + " · " + shot.yards + " yd · " + shot.power + "% · " + shot.lie + " · " + shot.source + (shot.penalty ? " · penalty" : "") + "</li>").join("")
      : "<li>No shots yet.</li>";
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function lieAt(x, y) {
    const scale = hole.length / 340;
    if (y < -8 || y > hole.pin.y + 42 || Math.abs(x) > 48) return "out";
    if (x > 14 && x < 34 && y > 150 * scale && y < 188 * scale) return "water";
    if (Math.hypot(x + 10, y - (hole.pin.y - 30)) < 9) return "bunker";
    if (Math.hypot(x - 16, y - (hole.pin.y - 16)) < 8) return "bunker";
    if (Math.hypot((x - hole.pin.x) / 16, (y - hole.pin.y) / 18) < 1) return "green";
    if (y < 22 && Math.abs(x) < 10) return "tee";
    const fairwayCenter = Math.sin(y / 70) * 6;
    if (y > 18 && y < hole.pin.y - 20 && Math.abs(x - fairwayCenter) < 13) return "fairway";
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

  function renderScorecard() {
    const board = document.getElementById("scorecard");
    board.innerHTML = course.map((item, index) => {
      const score = scores[index];
      return "<div class=\"scorecard-hole\"><span>" + item.number + "</span><strong>" + (score === null ? "–" : score) + "</strong><span>P" + item.par + "</span></div>";
    }).join("");
    const played = scores.filter((score) => score !== null);
    const total = played.reduce((sum, score) => sum + score, 0);
    const parPlayed = course.filter((_, index) => scores[index] !== null).reduce((sum, item) => sum + item.par, 0);
    const roundEl = document.getElementById("roundTotal");
    if (!played.length) roundEl.textContent = "Round: in progress";
    else if (played.length < course.length) roundEl.textContent = "Thru " + played.length + ": " + total + " (" + (total - parPlayed >= 0 ? "+" : "") + (total - parPlayed) + ")";
    else roundEl.textContent = "Round: " + total + " (" + (total - parPlayed >= 0 ? "+" : "") + (total - parPlayed) + ")";
  }

  function showMetrics(shot) {
    document.getElementById("carry").textContent = shot ? shot.carry + " yd" : "—";
    document.getElementById("total").textContent = shot ? shot.total + " yd" : "—";
    document.getElementById("offline").textContent = shot ? shot.offline : "—";
    document.getElementById("apex").textContent = shot ? shot.apex + " ft" : "—";
  }

  function updateHud() {
    const lie = finished ? "holed" : lieAt(ball.x, ball.y);
    document.getElementById("holeLabel").textContent = hole.number + " · Par " + hole.par;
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

  function project(x, y, z) {
    const origin = cameraOrigin || ball;
    const dx = x - origin.x;
    const dy = y - origin.y;
    const heading = headingToPin();
    const forward = dx * Math.sin(heading) + dy * Math.cos(heading);
    const side = dx * Math.cos(heading) - dy * Math.sin(heading);
    const depth = Math.max(8, forward + 18);
    const scale = 220 / depth;
    return {
      x: canvas.width / 2 + side * scale * 1.6,
      y: canvas.height * 0.42 + 150 / depth * 18 - (z || 0) * scale * 0.9,
      scale: scale,
    };
  }

  function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#7eb6e8");
    sky.addColorStop(0.45, "#c5e4f7");
    sky.addColorStop(0.46, "#2f6d3c");
    sky.addColorStop(1, "#1d4a2c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#3f8f4e";
    ctx.beginPath();
    ctx.moveTo(canvas.width * 0.34, canvas.height * 0.46);
    ctx.lineTo(canvas.width * 0.66, canvas.height * 0.46);
    ctx.lineTo(canvas.width * 0.92, canvas.height);
    ctx.lineTo(canvas.width * 0.08, canvas.height);
    ctx.closePath();
    ctx.fill();

    const pinView = project(hole.pin.x, hole.pin.y, 0);
    if (pinView.y > 20 && pinView.y < canvas.height) {
      ctx.fillStyle = "#6fbf62";
      ctx.beginPath();
      ctx.ellipse(pinView.x, pinView.y, Math.max(10, pinView.scale * 16), Math.max(4, pinView.scale * 7), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f4f7f2";
      ctx.beginPath();
      ctx.moveTo(pinView.x, pinView.y);
      ctx.lineTo(pinView.x, pinView.y - Math.max(12, pinView.scale * 18));
      ctx.stroke();
      ctx.fillStyle = "#d64545";
      ctx.fillRect(pinView.x, pinView.y - Math.max(12, pinView.scale * 18), 8, 5);
    }

    const water = project(24, 169 * (hole.length / 340), 0);
    ctx.fillStyle = "#2d6f9e";
    ctx.beginPath();
    ctx.ellipse(water.x, water.y, Math.max(8, water.scale * 10), Math.max(3, water.scale * 5), 0, 0, Math.PI * 2);
    ctx.fill();

    if (!finished && !animating) {
      ctx.strokeStyle = "#f0c14a";
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, canvas.height - 28);
      ctx.lineTo(canvas.width / 2 + aimOffset * 2.2, canvas.height * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (trail.length > 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      trail.forEach((point, index) => {
        const p = project(point.x, point.y, point.z || 0);
        if (index === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    const ballView = animating ? project(ball.x, ball.y, ballHeight) : { x: canvas.width / 2, y: canvas.height - 28 };
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ballView.x, ballView.y, animating ? 4 : 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = "12px system-ui";
    ctx.fillText(Math.round(dist(ball, hole.pin)) + " yd to pin", 12, 20);
    return;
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
    cameraOrigin = { x: ball.x, y: ball.y };
    updateHud();
    const start = performance.now();
    const duration = Math.min(1800, 500 + path.length * 10);
    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const index = Math.min(path.length - 1, Math.floor(t * (path.length - 1)));
      ball = { x: path[index].x, y: path[index].y };
      ballHeight = path[index].z || 0;
      trail = path.slice(0, index + 1);
      draw();
      if (t < 1) requestAnimationFrame(frame);
      else {
        ball = { x: path[path.length - 1].x, y: path[path.length - 1].y };
        ballHeight = 0;
    cameraOrigin = null;
    trail = [];
    animating = false;
    done();
      }
    }
    requestAnimationFrame(frame);
  }

  function pathBetween(from, to, steps, apex) {
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      points.push({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        z: Math.sin(t * Math.PI) * (apex || 0),
      });
    }
    return points;
  }

  function swing(powerPercent, source) {
    if (animating || finished) return;
    swingSource = source || "screen";
    const club = selectedClub();
    const chosen = typeof powerPercent === "number" ? powerPercent : Number(powerInput.value);
    const power = Math.max(20, Math.min(100, chosen)) / 100;
    powerInput.value = String(Math.round(power * 100));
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
    const startLie = lie;
    const apex = club.id === "putter" ? 1 : Math.round(carry * 0.16);
    const path = pathBetween(start, rested, 36, apex);
    const carryYards = Math.round(carry);
    const heading = Math.atan2(hole.pin.x - start.x, hole.pin.y - start.y);
    const shotPower = Math.round(power * 100);
    const shotClub = club.name;
    const shotSource = swingSource;

    animate(path, () => {
      const finalLie = lieAt(ball.x, ball.y);
      const yards = Math.round(dist(start, ball));
      const toPin = dist(ball, hole.pin);
      const offlineYards = (ball.x - start.x) * Math.cos(heading) - (ball.y - start.y) * Math.sin(heading);
      lastShot = {
        carry: carryYards,
        total: yards,
        offline: (offlineYards >= 0 ? Math.abs(offlineYards).toFixed(1) + " yd right" : Math.abs(offlineYards).toFixed(1) + " yd left"),
        apex: apex,
      };
      showMetrics(lastShot);

      if (finalLie === "water" || finalLie === "out") {
        recordShot({
          at: Date.now(),
          club: shotClub,
          power: shotPower,
          yards: yards,
          lie: finalLie,
          startLie: startLie,
          toPin: Math.round(toPin),
          source: shotSource,
          penalty: true,
          holed: false,
        });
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
        recordShot({
          at: Date.now(),
          club: shotClub,
          power: shotPower,
          yards: yards,
          lie: "holed",
          startLie: startLie,
          toPin: 0,
          source: shotSource,
          penalty: false,
          holed: true,
        });
        recordRound(strokes);
        scores[holeIndex] = strokes;
        renderScorecard();
        const nextBtn = document.getElementById("nextHole");
        nextBtn.hidden = false;
        nextBtn.textContent = holeIndex < course.length - 1 ? "Next hole" : "Play again";
        const played = scores.filter((score) => score !== null);
        const roundNote = holeIndex === course.length - 1
          ? " Round total " + played.reduce((sum, score) => sum + score, 0) + "."
          : " Tap Next hole to continue.";
        resultEl.textContent = "Holed out in " + strokes + ". " + scoreName(strokes) + " on this par " + hole.par + ". Last shot: " + club.name + ", " + yards + " yards." + roundNote;
        updateHud();
        draw();
        return;
      }

      recordShot({
        at: Date.now(),
        club: shotClub,
        power: shotPower,
        yards: yards,
        lie: finalLie,
        startLie: startLie,
        toPin: Math.round(toPin),
        source: shotSource,
        penalty: false,
        holed: false,
      });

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

  function startHole(index) {
    holeIndex = index;
    hole = makeHole(course[index]);
    ball = { x: hole.tee.x, y: hole.tee.y };
    lastSafe = { x: ball.x, y: ball.y };
    strokes = 0;
    aimOffset = 0;
    clubId = hole.par === 3 ? "iron7" : "driver";
    finished = false;
    animating = false;
    trail = [];
    ballHeight = 0;
    cameraOrigin = null;
    powerInput.value = "85";
    document.getElementById("nextHole").hidden = true;
    showMetrics(null);
    resultEl.textContent = "Hole " + hole.number + ", par " + hole.par + ", " + hole.length + " yards. Aim, then swing.";
    renderClubs();
    updateHud();
    draw();
  }

  function reset() {
    scores = course.map(() => null);
    lastShot = null;
    showMetrics(null);
    renderScorecard();
    startHole(0);
    resultEl.textContent = "Aim, start live swing, and swing for real. This round uses a sample course.";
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
  swingBtn.addEventListener("click", () => swing());

  const cameraEl = document.getElementById("camera");
  const liveStatus = document.getElementById("liveStatus");
  const startLiveBtn = document.getElementById("startLive");
  const flipCameraBtn = document.getElementById("flipCamera");
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 64;
  sampleCanvas.height = 84;
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

  let cameraStream = null;
  let facingMode = "user";
  let previousFrame = null;
  let watching = false;
  let cameraReadyAt = 0;
  let quietBeforeArm = 0;
  let swingArmed = false;
  let swingPeak = 0;
  let quietFrames = 0;
  let cooldownUntil = 0;
  let motionArmed = false;
  let motionPeak = 0;
  let lastMotion = 0;
  let motionArmedAt = 0;

  function setLiveStatus(text) {
    liveStatus.textContent = text;
  }

  function playLiveSwing(power, source) {
    if (performance.now() < cooldownUntil || animating || finished) return;
    cooldownUntil = performance.now() + 1800;
    const rounded = Math.round(Math.max(20, Math.min(100, power)));
    setLiveStatus(source + " detected. Power " + rounded + "%.");
    swing(rounded, source === "Phone swing" ? "phone" : "camera");
  }

  function frameMotion() {
    if (!watching || cameraEl.readyState < 2) {
      requestAnimationFrame(frameMotion);
      return;
    }
    sampleCtx.drawImage(cameraEl, 0, 0, sampleCanvas.width, sampleCanvas.height);
    const frame = sampleCtx.getImageData(0, 0, sampleCanvas.width, sampleCanvas.height).data;
    if (previousFrame) {
      let total = 0;
      for (let i = 0; i < frame.length; i += 4) {
        const now = frame[i] * 0.3 + frame[i + 1] * 0.59 + frame[i + 2] * 0.11;
        const before = previousFrame[i] * 0.3 + previousFrame[i + 1] * 0.59 + previousFrame[i + 2] * 0.11;
        total += Math.abs(now - before);
      }
      const score = total / (frame.length / 4);
      if (!swingArmed && score < 8) quietBeforeArm += 1;
      else if (!swingArmed && score >= 8) quietBeforeArm = 0;

      const ready = performance.now() >= cameraReadyAt && quietBeforeArm >= 8;
      if (!swingArmed && ready && score > 16 && performance.now() >= cooldownUntil && !animating && !finished) {
        swingArmed = true;
        swingPeak = score;
        quietFrames = 0;
        quietBeforeArm = 0;
        setLiveStatus("Swing started. Follow through.");
      } else if (swingArmed) {
        swingPeak = Math.max(swingPeak, score);
        if (score < 9) quietFrames += 1;
        else quietFrames = 0;
        if (quietFrames >= 4 || swingPeak > 0 && quietFrames >= 3) {
          const power = 32 + Math.min(68, swingPeak * 1.8);
          swingArmed = false;
          quietFrames = 0;
          playLiveSwing(power, "Camera swing");
        }
      }
    }
    previousFrame = new Uint8ClampedArray(frame);
    requestAnimationFrame(frameMotion);
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setLiveStatus("This browser cannot open the camera. Swing on screen still works.");
      return false;
    }
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facingMode, width: { ideal: 480 }, height: { ideal: 640 } },
      });
      cameraEl.srcObject = cameraStream;
      await cameraEl.play();
      previousFrame = null;
      watching = true;
      cameraReadyAt = performance.now() + 1500;
      quietBeforeArm = 0;
      swingArmed = false;
      setLiveStatus("Camera is on. Stand still in view, then swing. A faster swing hits farther.");
      return true;
    } catch (error) {
      watching = false;
      setLiveStatus("Camera permission was not granted. You can swing the phone, or use Swing on screen.");
      return false;
    }
  }

  function onMotion(event) {
    const reading = event.accelerationIncludingGravity || event.acceleration;
    if (!reading) return;
    const magnitude = Math.hypot(reading.x || 0, reading.y || 0, reading.z || 0);
    const change = Math.abs(magnitude - lastMotion);
    lastMotion = magnitude;
    const force = Math.max(magnitude, change * 2);
    if (!motionArmed && force > 18 && performance.now() >= cooldownUntil && !animating && !finished) {
      motionArmed = true;
      motionPeak = force;
      motionArmedAt = performance.now();
      setLiveStatus("Phone swing started.");
      return;
    }
    if (!motionArmed) return;
    motionPeak = Math.max(motionPeak, force);
    if (force < 13 || performance.now() - motionArmedAt > 900) {
      const power = 30 + Math.min(70, (motionPeak - 16) * 4);
      motionArmed = false;
      playLiveSwing(power, "Phone swing");
    }
  }

  async function startLive() {
    startLiveBtn.disabled = true;
    if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
      try {
        const permission = await DeviceMotionEvent.requestPermission();
        if (permission === "granted") window.addEventListener("devicemotion", onMotion);
      } catch (error) {
        setLiveStatus("Phone motion permission was not granted.");
      }
    } else if (typeof DeviceMotionEvent !== "undefined") {
      window.addEventListener("devicemotion", onMotion);
    }
    const cameraOn = await startCamera();
    startLiveBtn.disabled = false;
    startLiveBtn.textContent = cameraOn ? "Live swing on" : "Start live swing";
  }

  startLiveBtn.addEventListener("click", startLive);
  flipCameraBtn.addEventListener("click", async () => {
    facingMode = facingMode === "user" ? "environment" : "user";
    cameraEl.style.transform = facingMode === "user" ? "scaleX(-1)" : "none";
    if (cameraStream && watching) await startCamera();
    else setLiveStatus("The camera is not on. Tap Start live swing, then flip the camera.");
  });
  requestAnimationFrame(frameMotion);
  document.getElementById("reset").addEventListener("click", reset);

  canvas.addEventListener("pointerdown", (event) => {
    if (animating || finished) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const offset = Math.round(((x - canvas.width / 2) / canvas.width) * 80);
    aimOffset = Math.max(-40, Math.min(40, offset));
    updateHud();
    draw();
  });

  document.getElementById("nextHole").addEventListener("click", () => {
    if (holeIndex < course.length - 1) startHole(holeIndex + 1);
    else reset();
  });

  const analyticsBody = document.getElementById("analyticsBody");
  const toggleAnalytics = document.getElementById("toggleAnalytics");
  toggleAnalytics.addEventListener("click", () => {
    const open = analyticsBody.hidden;
    analyticsBody.hidden = !open;
    toggleAnalytics.textContent = open ? "Hide" : "Show";
    if (open) renderAnalytics();
  });
  document.getElementById("clearAnalytics").addEventListener("click", () => {
    if (!window.confirm("Clear the analytics saved on this phone?")) return;
    localStorage.removeItem(analyticsKey);
    renderAnalytics();
  });

  reset();
  renderAnalytics();
})();
