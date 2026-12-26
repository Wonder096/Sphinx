const BOARD = {
  width: 460,
  height: 650,
  dividerTop: 530,
  revealY: 540,
  floorGap: 35,
  maxFrames: 1500,
};
const BALL_RADIUS = 10;
const PEG_RADIUS = 4;
const PLAYER_COUNT = TEAM_SIZE * 2;

const PEGS = createPegs();

const pinball = {
  animId: null,
  speed: 1,
  frame: 0,
  balls: [],
  pendingNames: [],
  red: [],
  blue: [],
};

function createPegs() {
  const spacing = 46;
  const pegs = [];
  for (let row = 0; row < 12; row++) {
    const isEven = row % 2 === 0;
    const cols = isEven ? 10 : 9;
    const offset = isEven ? spacing / 2 : spacing;
    for (let col = 0; col < cols; col++) {
      pegs.push({ x: col * spacing + offset, y: 80 + row * 35 });
    }
  }
  return pegs;
}

function shuffle(list) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function createBall(team, index) {
  return {
    team,
    x: BOARD.width / 2 + (Math.random() - 0.5) * 150,
    y: -30 - index * 45,
    vx: (Math.random() - 0.5) * 5,
    vy: 2,
    name: "",
    revealed: false,
    settled: false,
  };
}

function showPinballStep(visible) {
  ["#pinballInputArea", "#pbCanvasWrap", "#pinballResultArea"].forEach((step) => {
    $(step).classList.toggle("hidden", step !== visible);
  });
}

function openPinballModal() {
  $("#pinballInput").value = "";
  showPinballStep("#pinballInputArea");
  show("#pinballModal");
}

function runPinball() {
  const names = $("#pinballInput").value.split(/,|\n/).map((s) => s.trim()).filter(Boolean);
  if (names.length !== PLAYER_COUNT) {
    return alert(`정확히 ${PLAYER_COUNT}명의 닉네임을 입력해주세요. (현재 ${names.length}명)`);
  }

  pinball.pendingNames = shuffle(names);
  pinball.balls = shuffle([
    ...Array(TEAM_SIZE).fill("red"),
    ...Array(TEAM_SIZE).fill("blue"),
  ]).map(createBall);
  pinball.red = [];
  pinball.blue = [];
  pinball.frame = 0;
  setPinballSpeed(1);

  $("#pbCanvas").width = BOARD.width;
  $("#pbCanvas").height = BOARD.height;
  showPinballStep("#pbCanvasWrap");
  animatePinball();
}

function setPinballSpeed(speed) {
  pinball.speed = speed;
  $("#speedPinballAnim").textContent = `⏩ ${speed}배속`;
}

function cyclePinballSpeed() {
  setPinballSpeed((pinball.speed % 3) + 1);
}

function animatePinball() {
  const isDone = pinball.balls.every((ball) => ball.settled) || pinball.frame >= BOARD.maxFrames;
  if (isDone) return finishPinball();

  for (let step = 0; step < pinball.speed; step++) {
    pinball.balls.filter((ball) => !ball.settled).forEach(moveBall);
  }
  drawPinball($("#pbCanvas").getContext("2d"));

  pinball.frame++;
  pinball.animId = requestAnimationFrame(animatePinball);
}

function finishPinball() {
  cancelAnimationFrame(pinball.animId);

  while (pinball.pendingNames.length) {
    const team = pinball.red.length < TEAM_SIZE ? pinball.red : pinball.blue;
    team.push(pinball.pendingNames.pop());
  }

  $("#pbRed").innerHTML = pinball.red.map(escapeHTML).join("<br>");
  $("#pbBlue").innerHTML = pinball.blue.map(escapeHTML).join("<br>");
  showPinballStep("#pinballResultArea");
}

function moveBall(ball) {
  const { width, height } = BOARD;

  ball.vy += 0.4;
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.y > 450 && ball.y < BOARD.dividerTop) {
    const targetX = width * (ball.team === "red" ? 0.25 : 0.75);
    ball.vx += (targetX - ball.x) * 0.015;
  }

  ball.vx *= 0.98;
  ball.vy *= 0.98;

  PEGS.forEach((peg) => bounceOffPeg(ball, peg));

  if (ball.y > BOARD.dividerTop) {
    const wallX = width / 2 + (ball.team === "red" ? -15 : 15);
    if (ball.team === "red" && ball.x > wallX) {
      ball.x = wallX;
      ball.vx = -Math.abs(ball.vx) * 0.5;
    }
    if (ball.team === "blue" && ball.x < wallX) {
      ball.x = wallX;
      ball.vx = Math.abs(ball.vx) * 0.5;
    }
  }

  if (ball.x < BALL_RADIUS) {
    ball.x = BALL_RADIUS;
    ball.vx *= -0.8;
  }
  if (ball.x > width - BALL_RADIUS) {
    ball.x = width - BALL_RADIUS;
    ball.vx *= -0.8;
  }

  if (ball.y > BOARD.revealY && !ball.revealed) {
    ball.revealed = true;
    ball.name = pinball.pendingNames.pop();
    pinball[ball.team].push(ball.name);
  }

  const floorY = height - BALL_RADIUS - BOARD.floorGap;
  if (ball.y > floorY) {
    ball.y = floorY;
    ball.vy *= -0.4;
    ball.vx *= 0.6;
    ball.settled = Math.abs(ball.vy) < 1 && Math.abs(ball.vx) < 1;
  }
}

function bounceOffPeg(ball, peg) {
  const dx = ball.x - peg.x;
  const dy = ball.y - peg.y;
  const minDist = BALL_RADIUS + PEG_RADIUS;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  ball.x += nx * (minDist - dist);
  ball.y += ny * (minDist - dist);

  const dot = ball.vx * nx + ball.vy * ny;
  ball.vx = (ball.vx - 2 * dot * nx) * 0.75;
  ball.vy = (ball.vy - 2 * dot * ny) * 0.75;
  ball.vx += Math.random() - 0.5;
}

function drawPinball(ctx) {
  const { width, height, dividerTop } = BOARD;
  const fillCircle = (x, y, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "center";

  ctx.fillStyle = "rgba(239, 68, 68, 0.05)";
  ctx.fillRect(0, dividerTop, width / 2, height - dividerTop);
  ctx.fillStyle = "rgba(59, 130, 246, 0.05)";
  ctx.fillRect(width / 2, dividerTop, width / 2, height - dividerTop);

  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(width / 2, dividerTop);
  ctx.lineTo(width / 2, height);
  ctx.stroke();

  PEGS.forEach((peg) => fillCircle(peg.x, peg.y, PEG_RADIUS, "#0ea5e9"));

  pinball.balls.forEach((ball) => {
    const teamColor = ball.team === "red" ? "#ef4444" : "#3b82f6";
    fillCircle(ball.x, ball.y, BALL_RADIUS, ball.revealed ? teamColor : "#64748b");
    ctx.strokeStyle = ball.revealed ? "#fff" : "#475569";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (ball.revealed) {
      ctx.fillStyle = "#fff";
      ctx.font = "800 11px Pretendard";
      ctx.fillText(ball.name.substring(0, 3), ball.x, ball.y - 14);
    }
  });

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "800 16px Pretendard";
  ctx.fillText("RED TEAM", width * 0.25, height - 10);
  ctx.fillText("BLUE TEAM", width * 0.75, height - 10);
}

function applyPinballResult() {
  createTab("civil", [...pinball.red, ...pinball.blue]);
  hide("#pinballModal");
  alert("🎉 새로운 [내전 점수판] 탭이 생성되고 8명의 팀원이 자동 등록되었습니다!");
}

function copyPinballResult() {
  const numbered = (names) => names.map((name, i) => `${i + 1}.${name}`).join("\n");
  const text = "🎲 내전 팀 배정 결과 🎲\n\n"
    + `🔴 RED TEAM\n${numbered(pinball.red)}\n\n`
    + `🔵 BLUE TEAM\n${numbered(pinball.blue)}`;
  copyText(text, "팀 배정 결과가 복사되었습니다!\n디스코드나 카카오톡에 바로 붙여넣기(Ctrl+V) 하세요.");
}
