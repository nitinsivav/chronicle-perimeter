(() => {
  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const FIXED_STEP = 1 / 60;
  const INPUT_DEBOUNCE_MS = 180;
  const PLAYER_SPEED = 190;
  const PLAYER_RADIUS = 14;
  const SETUP_DURATION = 6;
  const INK_FILL_DURATION = 70;
  const INK_MAX_RISE = 122;
  const SENTRY_COLLISION_MARGIN = 4;
  const HIT_INVULNERABILITY_DURATION = 1.5;
  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");

  const GameState = Object.freeze({
    MENU: "menu",
    MISSION: "mission",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    LEVEL_PREVIEW: "levelPreview",
    WIN: "win",
    GAME_OVER: "gameOver",
  });

  let state = GameState.MENU;
  let missionElapsed = 0;
  let previousFrameTime = 0;
  let accumulator = 0;
  const pressedKeys = new Set();
  const lastActionTimes = new Map();
  const worldBounds = { left: 48, top: 112, right: 912, bottom: 496 };
  const corridor = { top: 274, bottom: 334 };
  const gate = { x: 820, width: 14 };
  const spawnPoint = { x: 88, y: 304 };
  const explorer = { x: spawnPoint.x, y: spawnPoint.y };
  const exit = { x: 850, y: 276, width: 38, height: 56 };
  const sentry = { x: 330, y: 304, radius: 13, minX: 280, maxX: 690, speed: 42, direction: 1 };
  const lever = { x: 760, y: 350, interactionRadius: 52, hitRadius: 24 };
  const beamSource = { x: 160, y: 304, direction: 0 };
  const prisms = [{ x: 450, y: 304, rotation: 0, size: 22 }];
  const receiver = { x: 450, y: 154, radius: 17 };
  const beamDirections = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ];
  let selectedPrismIndex = 0;
  let beamSegments = [];
  let receiverActive = false;
  let lives = 3;
  let sentryDisabledTime = 0;
  let hitInvulnerability = 0;
  let interactionMessage = "";
  let interactionMessageTime = 0;
  let gateMessageCooldown = 0;

  const startButton = { x: 360, y: 318, width: 240, height: 52 };
  const beginButton = { x: 360, y: 420, width: 240, height: 52 };
  const resetButton = { x: 806, y: 22, width: 130, height: 40 };
  const pauseButton = { x: 662, y: 22, width: 130, height: 40 };
  const retryLevelButton = { x: 256, y: 330, width: 200, height: 48 };
  const nextLevelButton = { x: 504, y: 330, width: 200, height: 48 };
  const previewRetryButton = { x: 256, y: 370, width: 200, height: 48 };
  const previewMenuButton = { x: 504, y: 370, width: 200, height: 48 };

  function drawCenteredText(text, y, size, color) {
    context.fillStyle = color;
    context.font = `${size}px "Segoe UI", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, LOGICAL_WIDTH / 2, y);
  }

  function drawButton(label, button) {
    context.fillStyle = "#303946";
    context.fillRect(button.x, button.y, button.width, button.height);
    context.strokeStyle = "#e7bb55";
    context.lineWidth = 2;
    context.strokeRect(button.x, button.y, button.width, button.height);
    context.fillStyle = "#eee8d8";
    context.font = '18px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(label, button.x + button.width / 2, button.y + button.height / 2);
  }

  function drawHud() {
    context.textAlign = "left";
    context.textBaseline = "top";
    context.fillStyle = "#eee8d8";
    context.font = '16px "Segoe UI", sans-serif';
    context.fillText("LEVEL 1  |  THE SCRIBES' DRY ROOM", 24, 32);
    context.fillText(`TIME  ${missionElapsed.toFixed(1)}s`, 24, 58);
    context.fillStyle = receiverActive ? "#9bc58b" : "#c5a45b";
    context.fillText(receiverActive ? "ROUTE CONNECTED" : "ROUTE INCOMPLETE", 380, 32);
    context.fillStyle = "#b9c3c2";
    context.fillText(`PRISM ${selectedPrismIndex + 1}  /  ${prisms[selectedPrismIndex].rotation * 90} DEG`, 380, 58);
    context.fillStyle = "#eee8d8";
    context.fillText(`LIVES ${lives}`, 570, 32);
    context.fillStyle = receiverActive ? "#9bc58b" : "#b9c3c2";
    context.fillText(receiverActive ? "GATE OPEN" : "GATE SEALED", 570, 58);

    const inkProgress = getInkProgress();
    const inkLabel = missionElapsed < SETUP_DURATION
      ? `SETUP ${Math.max(0, SETUP_DURATION - missionElapsed).toFixed(1)}s`
      : inkProgress < 1
        ? `INK ${Math.max(0, INK_FILL_DURATION - (missionElapsed - SETUP_DURATION)).toFixed(1)}s`
        : "INK FULL - CONTROLS SAFE";
    context.fillStyle = "#b9c3c2";
    context.font = '12px "Segoe UI", sans-serif';
    context.fillText(inkLabel, 24, 82);
    context.fillStyle = "#28363d";
    context.fillRect(190, 82, 720, 10);
    context.fillStyle = "#547f87";
    context.fillRect(190, 82, 720 * inkProgress, 10);
    context.strokeStyle = "#73868a";
    context.lineWidth = 1;
    context.strokeRect(190, 82, 720, 10);
  }

  function getInkProgress() {
    return Math.max(0, Math.min(1, (missionElapsed - SETUP_DURATION) / INK_FILL_DURATION));
  }

  function getInkSurfaceY() {
    return worldBounds.bottom - INK_MAX_RISE * getInkProgress();
  }

  function drawInk() {
    const surfaceY = getInkSurfaceY();
    const inkHeight = worldBounds.bottom - surfaceY;
    if (inkHeight <= 0) {
      return;
    }

    context.fillStyle = "rgba(15, 42, 52, 0.92)";
    context.fillRect(
      worldBounds.left + 5,
      surfaceY,
      worldBounds.right - worldBounds.left - 10,
      Math.max(0, inkHeight - 5),
    );
    context.strokeStyle = "#5f9ba1";
    context.lineWidth = 2;
    context.beginPath();
    for (let x = worldBounds.left + 6; x <= worldBounds.right - 6; x += 16) {
      const waveY = surfaceY + Math.sin(x * 0.035 + missionElapsed * 1.8) * 2;
      if (x === worldBounds.left + 6) {
        context.moveTo(x, waveY);
      } else {
        context.lineTo(x, waveY);
      }
    }
    context.stroke();
  }

  function drawBookcase(x, y, width) {
    const colors = ["#9a6548", "#bd8b52", "#66736c", "#8b7651", "#795f75", "#c0a36a"];
    context.fillStyle = "#473e32";
    context.fillRect(x, y, width, 34);
    context.strokeStyle = "#927a53";
    context.lineWidth = 2;
    context.strokeRect(x, y, width, 34);
    for (let index = 0; index < colors.length; index += 1) {
      const bookX = x + 8 + index * 24;
      context.fillStyle = colors[index];
      context.fillRect(bookX, y + 5, 17, 24);
      context.fillStyle = "rgba(242, 222, 174, 0.45)";
      context.fillRect(bookX + 3, y + 9, 2, 15);
    }
    context.fillStyle = "#a58b5e";
    context.fillRect(x - 3, y + 29, width + 6, 5);
  }

  function drawSentry() {
    const disabled = sentryDisabledTime > 0;
    context.fillStyle = disabled ? "#708d88" : "#a94e4b";
    context.beginPath();
    context.arc(sentry.x, sentry.y, sentry.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = disabled ? "#b9d1c2" : "#f1b1a1";
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = "#1b2024";
    context.beginPath();
    context.arc(sentry.x - 4, sentry.y - 2, 2, 0, Math.PI * 2);
    context.arc(sentry.x + 4, sentry.y - 2, 2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#e6c6b7";
    context.font = '11px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText(disabled ? "DISTRACTED" : "SENTRY", sentry.x, sentry.y - 17);
  }

  function drawLever() {
    const playerNear = Math.hypot(explorer.x - lever.x, explorer.y - lever.y)
      <= lever.interactionRadius;
    context.fillStyle = sentryDisabledTime > 0 ? "#6e9a80" : "#9b7950";
    context.fillRect(lever.x - 12, lever.y + 8, 24, 8);
    context.strokeStyle = "#d6c39b";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(lever.x, lever.y + 9);
    context.lineTo(lever.x + 5, lever.y - 11);
    context.stroke();
    context.fillStyle = "#e7bb55";
    context.beginPath();
    context.arc(lever.x + 5, lever.y - 11, 5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#d5d0c4";
    context.font = '12px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText("LEVER", lever.x, lever.y - 17);
    if (playerNear) {
      context.strokeStyle = "#e7bb55";
      context.lineWidth = 1;
      context.beginPath();
      context.arc(lever.x, lever.y, lever.interactionRadius, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawInteractionMessage() {
    let text = interactionMessageTime > 0 ? interactionMessage : "";
    if (!text && Math.hypot(explorer.x - lever.x, explorer.y - lever.y) <= lever.interactionRadius) {
      text = sentryDisabledTime > 0
        ? `Sentry distracted: ${sentryDisabledTime.toFixed(1)}s`
        : "Press Space or click the lever to distract the sentry";
    }
    if (!text) {
      return;
    }

    context.fillStyle = "rgba(12, 16, 20, 0.88)";
    context.fillRect(225, 461, 510, 30);
    context.strokeStyle = "rgba(231, 187, 85, 0.55)";
    context.lineWidth = 1;
    context.strokeRect(225, 461, 510, 30);
    drawCenteredText(text, 476, 14, "#eee8d8");
  }

  function drawResultPanel() {
    context.fillStyle = "rgba(12, 16, 20, 0.95)";
    context.fillRect(220, 130, 520, 300);
    context.strokeStyle = "#b79b5d";
    context.lineWidth = 2;
    context.strokeRect(220, 130, 520, 300);
    drawCenteredText("LEVEL 1 COMPLETE", 176, 28, "#e7bb55");
    drawCenteredText("The receiver is aligned and the exit is reached.", 222, 17, "#eee8d8");
    drawCenteredText(
      `TIME ${missionElapsed.toFixed(1)}s     LIVES ${lives}     INK ${Math.round(getInkProgress() * 100)}%`,
      272,
      16,
      "#b9c3c2",
    );
    drawButton("RETRY LEVEL", retryLevelButton);
    drawButton("NEXT LEVEL", nextLevelButton);
    drawCenteredText("R: retry    Enter: next level preview", 405, 14, "#9ca6b2");
  }

  function drawNextLevelPreview() {
    context.fillStyle = "rgba(12, 16, 20, 0.95)";
    context.fillRect(160, 120, 640, 320);
    context.strokeStyle = "#b79b5d";
    context.lineWidth = 2;
    context.strokeRect(160, 120, 640, 320);
    drawCenteredText("LEVEL 2 UNLOCKED", 160, 16, "#e7bb55");
    drawCenteredText("THE DROWNED MARGIN", 202, 30, "#eee8d8");
    drawCenteredText("Two beam routes, two receivers, three lower levers.", 252, 17, "#d5d0c4");
    drawCenteredText("Two fast sentries. Water rises every 10 seconds;", 284, 17, "#d5d0c4");
    drawCenteredText("each receiver lowers it by one band. Ink fills in 48 seconds.", 316, 17, "#d5d0c4");
    drawCenteredText("Preview only: Level 2 gameplay is not built yet.", 348, 15, "#9ca6b2");
    drawButton("REPLAY LEVEL 1", previewRetryButton);
    drawButton("MAIN MENU", previewMenuButton);
    drawCenteredText("R: replay    Escape: menu", 421, 13, "#9ca6b2");
  }

  function drawBeamPath() {
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.shadowColor = "#f4c85f";
    context.shadowBlur = 16;
    context.strokeStyle = "#f4c85f";
    context.lineWidth = 5;
    context.beginPath();
    for (const segment of beamSegments) {
      context.moveTo(segment.start.x, segment.start.y);
      context.lineTo(segment.end.x, segment.end.y);
    }
    context.stroke();
    context.shadowBlur = 0;
    context.strokeStyle = "#fff1b8";
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }

  function drawPrism(prism, index) {
    const isSelected = index === selectedPrismIndex;
    context.save();
    context.translate(prism.x, prism.y);
    context.rotate((prism.rotation + 1) * Math.PI / 2);
    context.fillStyle = "#d8a94d";
    context.strokeStyle = isSelected ? "#e8d18c" : "#9c8150";
    context.lineWidth = isSelected ? 3 : 2;
    context.shadowColor = isSelected ? "rgba(231, 187, 85, 0.65)" : "transparent";
    context.shadowBlur = isSelected ? 12 : 0;
    context.beginPath();
    context.moveTo(-prism.size, -prism.size * 0.78);
    context.lineTo(prism.size, 0);
    context.lineTo(-prism.size, prism.size * 0.78);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();

    context.fillStyle = isSelected ? "#f1d98f" : "#b9b09b";
    context.font = '13px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillText(`${index + 1}  ${prism.rotation * 90} DEG`, prism.x, prism.y + 27);
  }

  function drawReceiver() {
    context.beginPath();
    context.arc(receiver.x, receiver.y, receiver.radius + 6, 0, Math.PI * 2);
    context.fillStyle = receiverActive ? "rgba(137, 190, 119, 0.24)" : "rgba(122, 133, 134, 0.18)";
    context.fill();
    context.beginPath();
    context.arc(receiver.x, receiver.y, receiver.radius, 0, Math.PI * 2);
    context.fillStyle = receiverActive ? "#9bc58b" : "#566266";
    context.fill();
    context.strokeStyle = receiverActive ? "#d7f0bd" : "#9ba6a2";
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = "#d5d0c4";
    context.font = '13px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText(receiverActive ? "RECEIVER ACTIVE" : "RECEIVER", receiver.x, receiver.y - 27);
  }

  function drawGate() {
    const wallLeft = gate.x - gate.width / 2;
    const wallTop = worldBounds.top + 10;
    const wallBottom = worldBounds.bottom - 10;
    const wallColor = "#59636a";
    context.fillStyle = wallColor;
    context.fillRect(wallLeft, wallTop, gate.width, corridor.top - wallTop);
    context.fillRect(wallLeft, corridor.bottom, gate.width, wallBottom - corridor.bottom);
    context.strokeStyle = "#a9a58f";
    context.lineWidth = 2;
    context.strokeRect(wallLeft, wallTop, gate.width, corridor.top - wallTop);
    context.strokeRect(wallLeft, corridor.bottom, gate.width, wallBottom - corridor.bottom);

    if (receiverActive) {
      context.fillStyle = "rgba(155, 197, 139, 0.2)";
      context.fillRect(wallLeft, corridor.top, gate.width, corridor.bottom - corridor.top);
      context.strokeStyle = "#9bc58b";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gate.x, corridor.top + 5);
      context.lineTo(gate.x, corridor.bottom - 5);
      context.stroke();
    } else {
      context.fillStyle = "#784c43";
      context.fillRect(wallLeft, corridor.top, gate.width, corridor.bottom - corridor.top);
      context.strokeStyle = "#dfa45c";
      context.lineWidth = 2;
      context.strokeRect(wallLeft, corridor.top, gate.width, corridor.bottom - corridor.top);
      context.beginPath();
      context.moveTo(wallLeft + 2, corridor.top + 4);
      context.lineTo(wallLeft + gate.width - 2, corridor.bottom - 4);
      context.moveTo(wallLeft + gate.width - 2, corridor.top + 4);
      context.lineTo(wallLeft + 2, corridor.bottom - 4);
      context.stroke();
    }
  }

  function drawMissionWorld() {
    const worldWidth = worldBounds.right - worldBounds.left;

    context.fillStyle = "#282c2d";
    context.fillRect(
      worldBounds.left,
      worldBounds.top,
      worldWidth,
      worldBounds.bottom - worldBounds.top,
    );
    context.fillStyle = "#323b3d";
    for (let x = worldBounds.left + 30; x < worldBounds.right - 20; x += 74) {
      context.fillRect(x + 10, worldBounds.bottom - 20, 44, 4);
    }
    drawBookcase(worldBounds.left + 30, worldBounds.top + 18, 235);
    drawBookcase(worldBounds.right - 265, worldBounds.top + 18, 235);
    context.fillStyle = "#473f32";
    context.fillRect(worldBounds.left + 12, corridor.top, worldWidth - 24, corridor.bottom - corridor.top);
    context.fillStyle = "#5b5140";
    context.fillRect(worldBounds.left + 12, corridor.top + 3, worldWidth - 24, 3);
    drawInk();

    context.fillStyle = "#655a45";
    context.strokeStyle = "#8b7954";
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(worldBounds.left, worldBounds.top);
    context.lineTo(worldBounds.right, worldBounds.top);
    context.moveTo(worldBounds.left, worldBounds.bottom);
    context.lineTo(worldBounds.right, worldBounds.bottom);
    context.moveTo(worldBounds.left, worldBounds.top);
    context.lineTo(worldBounds.left, corridor.top);
    context.moveTo(worldBounds.left, corridor.bottom);
    context.lineTo(worldBounds.left, worldBounds.bottom);
    context.moveTo(worldBounds.right, worldBounds.top);
    context.lineTo(worldBounds.right, exit.y);
    context.moveTo(worldBounds.right, exit.y + exit.height);
    context.lineTo(worldBounds.right, worldBounds.bottom);
    context.stroke();
    context.fillStyle = "#655a45";
    context.fillRect(worldBounds.left + 7, corridor.top + 4, 8, corridor.bottom - corridor.top - 8);
    context.fillRect(worldBounds.right - 15, exit.y + 4, 8, exit.height - 8);
    drawGate();
    drawBeamPath();
    drawSentry();
    drawLever();

    context.fillStyle = "#e7bb55";
    context.beginPath();
    context.arc(spawnPoint.x, spawnPoint.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#d5d0c4";
    context.font = '14px "Segoe UI", sans-serif';
    context.textAlign = "left";
    context.textBaseline = "bottom";
    context.fillText("SPAWN", spawnPoint.x - 24, spawnPoint.y - 15);

    context.fillStyle = "#d5d0c4";
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText("SOURCE", beamSource.x, beamSource.y - 19);
    context.fillStyle = "#f4c85f";
    context.beginPath();
    context.arc(beamSource.x, beamSource.y, 9, 0, Math.PI * 2);
    context.fill();
    drawReceiver();
    prisms.forEach(drawPrism);

    context.fillStyle = "#6b9b70";
    context.fillRect(exit.x, exit.y, exit.width, exit.height);
    context.strokeStyle = "#b8d5a5";
    context.lineWidth = 3;
    context.strokeRect(exit.x, exit.y, exit.width, exit.height);
    context.fillStyle = "#d5d0c4";
    context.textAlign = "center";
    context.textBaseline = "bottom";
    context.fillText("EXIT", exit.x + exit.width / 2, exit.y - 8);

    context.fillStyle = "#83d1d1";
    context.beginPath();
    context.arc(explorer.x, explorer.y, PLAYER_RADIUS, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = hitInvulnerability > 0 ? "#f4c85f" : "#d4f4e5";
    context.lineWidth = hitInvulnerability > 0 ? 3 : 2;
    context.stroke();
    if (hitInvulnerability > 0) {
      context.beginPath();
      context.arc(explorer.x, explorer.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function draw() {
    context.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    context.fillStyle = "#171d25";
    context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    if (state === GameState.MENU) {
      drawCenteredText("CHRONICLE PERIMETER", 190, 38, "#e7bb55");
      drawCenteredText("Rotate the prisms. Find a safe route to the exit.", 244, 18, "#d5d0c4");
      drawButton("Start", startButton);
      drawCenteredText("Enter to continue", 400, 16, "#9ca6b2");
    } else if (state === GameState.MISSION) {
      drawCenteredText("MISSION 1", 132, 18, "#e7bb55");
      drawCenteredText("THE SCRIBES' DRY ROOM", 190, 32, "#eee8d8");
      drawCenteredText("Click or press 1 to select the prism; rotate it with Q / E.", 258, 16, "#d5d0c4");
      drawCenteredText("Connect the beam to open the gate, then move with WASD / arrows.", 290, 16, "#d5d0c4");
      drawCenteredText("Reach the right exit. You have a 6-second setup window.", 322, 16, "#d5d0c4");
      drawCenteredText("Ink rises for 70 seconds and stops below the controls.", 354, 16, "#d5d0c4");
      drawCenteredText("Avoid the slow sentry; Space near the lever distracts it for 6 seconds.", 386, 15, "#d5d0c4");
      drawButton("Begin mission", beginButton);
      drawCenteredText("Enter to begin  |  Escape for menu", 492, 15, "#9ca6b2");
    } else if (state === GameState.PLAYING) {
      drawMissionWorld();
      drawHud();
      drawCenteredText("Click / 1: select     Q / E: rotate     Space: lever     WASD / Arrows: move", 520, 13, "#9ca6b2");
      drawButton("Pause", pauseButton);
      drawButton("Reset (R)", resetButton);
      drawInteractionMessage();
    } else if (state === GameState.PAUSED) {
      drawMissionWorld();
      drawHud();
      drawCenteredText("PAUSED", 258, 28, "#eee8d8");
      drawCenteredText("Press Escape to resume", 300, 16, "#9ca6b2");
      drawButton("Resume", pauseButton);
      drawButton("Reset (R)", resetButton);
      drawInteractionMessage();
    } else if (state === GameState.LEVEL_COMPLETE) {
      drawMissionWorld();
      drawHud();
      drawResultPanel();
    } else if (state === GameState.LEVEL_PREVIEW) {
      drawNextLevelPreview();
    } else if (state === GameState.WIN) {
      drawButton("Reset (R)", resetButton);
      drawCenteredText("YOU WIN", 340, 24, "#e7bb55");
    } else if (state === GameState.GAME_OVER) {
      drawMissionWorld();
      drawHud();
      drawButton("Reset (R)", resetButton);
      drawCenteredText("NO LIVES LEFT", 226, 28, "#e7bb55");
      drawCenteredText("Press R or Reset to retry", 266, 18, "#eee8d8");
    }
  }

  function showMission() {
    if (state === GameState.MENU) {
      state = GameState.MISSION;
    }
  }

  function beginMission() {
    if (state === GameState.MISSION) {
      missionElapsed = 0;
      resetExplorer();
      resetPuzzle();
      resetSentry();
      lives = 3;
      interactionMessage = "";
      interactionMessageTime = 0;
      pressedKeys.clear();
      state = GameState.PLAYING;
    }
  }

  function resetMission() {
    if (state !== GameState.MENU) {
      missionElapsed = 0;
      resetExplorer();
      resetPuzzle();
      resetSentry();
      lives = 3;
      interactionMessage = "";
      interactionMessageTime = 0;
      gateMessageCooldown = 0;
      pressedKeys.clear();
      state = GameState.PLAYING;
    }
  }

  function showNextLevelPreview() {
    if (state === GameState.LEVEL_COMPLETE) {
      state = GameState.LEVEL_PREVIEW;
    }
  }

  function resetExplorer() {
    explorer.x = spawnPoint.x;
    explorer.y = spawnPoint.y;
  }

  function resetSentry() {
    sentry.x = 330;
    sentry.direction = 1;
    sentryDisabledTime = 0;
    hitInvulnerability = 0;
    gateMessageCooldown = 0;
  }

  function showMessage(text, duration = 2) {
    interactionMessage = text;
    interactionMessageTime = duration;
  }

  function interactWithLever() {
    if (state !== GameState.PLAYING) {
      return;
    }

    const distance = Math.hypot(explorer.x - lever.x, explorer.y - lever.y);
    if (distance > lever.interactionRadius) {
      showMessage("Move closer to the lever to use it.");
    } else if (sentryDisabledTime > 0) {
      showMessage("The sentry is already distracted.");
    } else {
      sentryDisabledTime = 6;
      showMessage("Lever pulled. Sentry distracted for 6 seconds.");
    }
  }

  function resetPuzzle() {
    prisms.forEach((prism) => {
      prism.rotation = 0;
    });
    selectedPrismIndex = 0;
    updateBeamRoute();
  }

  function getBeamBoundary(origin, direction) {
    if (direction.x > 0) {
      return { x: worldBounds.right, y: origin.y };
    }
    if (direction.x < 0) {
      return { x: worldBounds.left, y: origin.y };
    }
    if (direction.y > 0) {
      return { x: origin.x, y: worldBounds.bottom };
    }
    return { x: origin.x, y: worldBounds.top };
  }

  function getRayDistance(origin, direction, target) {
    if (direction.x !== 0 && Math.abs(target.y - origin.y) < 0.001) {
      const distance = (target.x - origin.x) * direction.x;
      return distance >= 0 ? distance : null;
    }
    if (direction.y !== 0 && Math.abs(target.x - origin.x) < 0.001) {
      const distance = (target.y - origin.y) * direction.y;
      return distance >= 0 ? distance : null;
    }
    return null;
  }

  function updateBeamRoute() {
    const prism = prisms[0];
    const directionIndex = (beamSource.direction + 1 + prism.rotation) % beamDirections.length;
    const direction = beamDirections[directionIndex];
    const boundary = getBeamBoundary(prism, direction);
    const receiverDistance = getRayDistance(prism, direction, receiver);
    const boundaryDistance = Math.abs(boundary.x - prism.x) + Math.abs(boundary.y - prism.y);

    receiverActive = receiverDistance !== null && receiverDistance <= boundaryDistance;
    const endpoint = receiverActive ? receiver : boundary;
    beamSegments = [
      { start: beamSource, end: prism },
      { start: prism, end: endpoint },
    ];
  }

  function rotateSelectedPrism(turns) {
    const prism = prisms[selectedPrismIndex];
    prism.rotation = (prism.rotation + turns + beamDirections.length) % beamDirections.length;
    updateBeamRoute();
  }

  function selectPrism(index) {
    if (index >= 0 && index < prisms.length) {
      selectedPrismIndex = index;
    }
  }

  function containsPoint(button, x, y) {
    return x >= button.x && x <= button.x + button.width
      && y >= button.y && y <= button.y + button.height;
  }

  function update(deltaTime) {
    if (state !== GameState.PLAYING) {
      return;
    }

    missionElapsed += deltaTime;
    interactionMessageTime = Math.max(0, interactionMessageTime - deltaTime);
    gateMessageCooldown = Math.max(0, gateMessageCooldown - deltaTime);
    hitInvulnerability = Math.max(0, hitInvulnerability - deltaTime);
    if (sentryDisabledTime > 0) {
      sentryDisabledTime = Math.max(0, sentryDisabledTime - deltaTime);
    } else {
      sentry.x += sentry.direction * sentry.speed * deltaTime;
      if (sentry.x <= sentry.minX || sentry.x >= sentry.maxX) {
        sentry.x = Math.max(sentry.minX, Math.min(sentry.maxX, sentry.x));
        sentry.direction *= -1;
      }
    }

    const movingRight = pressedKeys.has("d") || pressedKeys.has("arrowright");
    const movingLeft = pressedKeys.has("a") || pressedKeys.has("arrowleft");
    const movingDown = pressedKeys.has("s") || pressedKeys.has("arrowdown");
    const movingUp = pressedKeys.has("w") || pressedKeys.has("arrowup");
    let moveX = Number(movingRight) - Number(movingLeft);
    let moveY = Number(movingDown) - Number(movingUp);
    const moveLength = Math.hypot(moveX, moveY);

    let nextX = explorer.x;
    let nextY = explorer.y;
    if (moveLength > 0) {
      moveX /= moveLength;
      moveY /= moveLength;
      nextX += moveX * PLAYER_SPEED * deltaTime;
      nextY += moveY * PLAYER_SPEED * deltaTime;
      nextX = Math.max(
        worldBounds.left + PLAYER_RADIUS + 5,
        Math.min(worldBounds.right - PLAYER_RADIUS - 5, nextX),
      );
      nextY = Math.max(
        worldBounds.top + PLAYER_RADIUS + 5,
        Math.min(worldBounds.bottom - PLAYER_RADIUS - 5, nextY),
      );
    }

    const gateLeft = gate.x - gate.width / 2;
    const gateRight = gate.x + gate.width / 2;
    const crossingFromLeft = explorer.x + PLAYER_RADIUS <= gateLeft
      && nextX + PLAYER_RADIUS > gateLeft;
    const crossingFromRight = explorer.x - PLAYER_RADIUS >= gateRight
      && nextX - PLAYER_RADIUS < gateRight;
    const fitsCorridor = nextY - PLAYER_RADIUS >= corridor.top
      && nextY + PLAYER_RADIUS <= corridor.bottom;
    if ((crossingFromLeft || crossingFromRight) && (!receiverActive || !fitsCorridor)) {
      nextX = crossingFromLeft
        ? gateLeft - PLAYER_RADIUS
        : gateRight + PLAYER_RADIUS;
      if (gateMessageCooldown === 0) {
        showMessage(receiverActive
          ? "Stay within the safe corridor to pass the gate."
          : "Gate sealed. Connect the beam to the receiver.");
        gateMessageCooldown = 0.9;
      }
    }
    explorer.x = nextX;
    explorer.y = nextY;

    const sentryDistance = Math.hypot(explorer.x - sentry.x, explorer.y - sentry.y);
    if (sentryDisabledTime === 0 && hitInvulnerability === 0
      && sentryDistance <= PLAYER_RADIUS + sentry.radius - SENTRY_COLLISION_MARGIN) {
      lives -= 1;
      resetExplorer();
      pressedKeys.clear();
      hitInvulnerability = HIT_INVULNERABILITY_DURATION;
      if (lives === 0) {
        state = GameState.GAME_OVER;
        showMessage("The sentry caught you. No lives remain.");
        return;
      }
      showMessage(`Sentry hit. ${lives} lives remain; returned to spawn.`);
      return;
    }

    const nearestExitX = Math.max(exit.x, Math.min(explorer.x, exit.x + exit.width));
    const nearestExitY = Math.max(exit.y, Math.min(explorer.y, exit.y + exit.height));
    const exitDistanceX = explorer.x - nearestExitX;
    const exitDistanceY = explorer.y - nearestExitY;
    if (receiverActive && exitDistanceX * exitDistanceX + exitDistanceY * exitDistanceY
      <= PLAYER_RADIUS * PLAYER_RADIUS) {
      state = GameState.LEVEL_COMPLETE;
      pressedKeys.clear();
    }
  }

  function isTextEntryTarget(target) {
    if (!target) {
      return false;
    }

    if (target.isContentEditable) {
      return true;
    }

    return typeof target.closest === "function"
      && target.closest("input, textarea, select, button, a, [contenteditable='true'], [role='textbox'], [role='button']") !== null;
  }

  function runDebouncedAction(action, callback) {
    const now = Date.now();
    const previousTime = lastActionTimes.get(action);

    if (previousTime !== undefined && now - previousTime < INPUT_DEBOUNCE_MS) {
      return;
    }

    lastActionTimes.set(action, now);
    callback();
  }

  function handleKeyDown(event) {
    if (isTextEntryTarget(event.target)) {
      return;
    }

    const key = event.key.toLowerCase();
    if (event.repeat || pressedKeys.has(key)) {
      return;
    }
    pressedKeys.add(key);

    if (key === "enter") {
      if (state === GameState.MENU || state === GameState.MISSION) {
        runDebouncedAction("confirm", () => {
          if (state === GameState.MENU) {
            showMission();
          } else {
            beginMission();
          }
        });
      } else if (state === GameState.LEVEL_COMPLETE) {
        runDebouncedAction("next-level", showNextLevelPreview);
      }
    } else if (key === "r" && state !== GameState.MENU) {
      runDebouncedAction("reset", resetMission);
    } else if (state === GameState.PLAYING && key >= "1" && key <= "4") {
      selectPrism(Number(key) - 1);
    } else if (state === GameState.PLAYING && (key === "q" || key === "e")) {
      const direction = key === "e" ? 1 : -1;
      runDebouncedAction(`rotate-${key}`, () => rotateSelectedPrism(direction));
    } else if (state === GameState.PLAYING && (key === " " || key === "space")) {
      event.preventDefault();
      runDebouncedAction("lever", interactWithLever);
    } else if (key === "escape") {
      if (state === GameState.PLAYING || state === GameState.PAUSED
        || state === GameState.MISSION || state === GameState.LEVEL_PREVIEW) {
        runDebouncedAction("escape", () => {
          if (state === GameState.PLAYING) {
            state = GameState.PAUSED;
          } else if (state === GameState.PAUSED) {
            state = GameState.PLAYING;
          } else if (state === GameState.MISSION) {
            state = GameState.MENU;
          } else if (state === GameState.LEVEL_PREVIEW) {
            state = GameState.MENU;
          }
        });
      }
    }
  }

  function handleKeyUp(event) {
    pressedKeys.delete(event.key.toLowerCase());
  }

  function clearInputState() {
    pressedKeys.clear();
    lastActionTimes.clear();
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      clearInputState();
    }
  }

  function handlePointerDown(event) {
    canvas.focus();

    const bounds = canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) {
      return;
    }
    const x = ((event.clientX - bounds.left) / bounds.width) * LOGICAL_WIDTH;
    const y = ((event.clientY - bounds.top) / bounds.height) * LOGICAL_HEIGHT;

    if (state === GameState.MENU && containsPoint(startButton, x, y)) {
      runDebouncedAction("confirm", showMission);
    } else if (state === GameState.MISSION && containsPoint(beginButton, x, y)) {
      runDebouncedAction("confirm", beginMission);
    } else if (state === GameState.LEVEL_COMPLETE && containsPoint(retryLevelButton, x, y)) {
      runDebouncedAction("retry-level", resetMission);
    } else if (state === GameState.LEVEL_COMPLETE && containsPoint(nextLevelButton, x, y)) {
      runDebouncedAction("next-level", showNextLevelPreview);
    } else if (state === GameState.LEVEL_PREVIEW && containsPoint(previewRetryButton, x, y)) {
      runDebouncedAction("retry-level", resetMission);
    } else if (state === GameState.LEVEL_PREVIEW && containsPoint(previewMenuButton, x, y)) {
      runDebouncedAction("preview-menu", () => {
        state = GameState.MENU;
      });
    } else if ((state === GameState.PLAYING || state === GameState.PAUSED
      || state === GameState.WIN || state === GameState.GAME_OVER)
      && containsPoint(resetButton, x, y)) {
      runDebouncedAction("reset", resetMission);
    } else if (state === GameState.PLAYING && containsPoint(pauseButton, x, y)) {
      runDebouncedAction("pause", () => {
        state = GameState.PAUSED;
      });
    } else if (state === GameState.PAUSED && containsPoint(pauseButton, x, y)) {
      runDebouncedAction("resume", () => {
        state = GameState.PLAYING;
      });
    } else if (state === GameState.PLAYING
      && Math.hypot(x - lever.x, y - lever.y) <= lever.hitRadius) {
      runDebouncedAction("lever", interactWithLever);
    } else if (state === GameState.PLAYING) {
      const prismIndex = prisms.findIndex((prism) => (
        Math.hypot(x - prism.x, y - prism.y) <= prism.size + 16
      ));
      if (prismIndex !== -1) {
        selectPrism(prismIndex);
      }
    }
  }

  function frame(timestamp) {
    if (previousFrameTime === 0) {
      previousFrameTime = timestamp;
    }
    accumulator += Math.min((timestamp - previousFrameTime) / 1000, 0.25);
    previousFrameTime = timestamp;

    while (accumulator >= FIXED_STEP) {
      update(FIXED_STEP);
      accumulator -= FIXED_STEP;
    }

    draw();
    window.requestAnimationFrame(frame);
  }

  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;
  updateBeamRoute();
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", clearInputState);
  canvas.addEventListener("blur", clearInputState);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.requestAnimationFrame(frame);
})();
