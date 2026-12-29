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
  const LEVEL_TWO_INK_DURATION = 48;
  const WATER_BAND_HEIGHT = 48;
  const MAX_WATER_BAND = 4;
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
    WIN: "win",
    GAME_OVER: "gameOver",
  });

  let state = GameState.MENU;
  let currentLevel = 1;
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
  const levelOneSentries = [
    { x: 330, homeX: 330, y: 304, radius: 13, minX: 280, maxX: 690, speed: 42, direction: 1, homeDirection: 1 },
  ];
  const levelTwoSentries = [
    { x: 300, homeX: 300, y: 304, radius: 13, minX: 200, maxX: 520, speed: 82, direction: 1, homeDirection: 1 },
    { x: 700, homeX: 700, y: 236, radius: 13, minX: 590, maxX: 780, speed: 74, direction: -1, homeDirection: -1 },
  ];
  const levelOneLevers = [
    { x: 760, y: 350, interactionRadius: 52, hitRadius: 24, used: false },
  ];
  const levelTwoLevers = [
    { x: 230, y: 380, interactionRadius: 52, hitRadius: 24, used: false },
    { x: 480, y: 380, interactionRadius: 52, hitRadius: 24, used: false },
    { x: 730, y: 380, interactionRadius: 52, hitRadius: 24, used: false },
  ];
  let sentries = levelOneSentries;
  let levers = levelOneLevers;
  const levelOnePrisms = [{ x: 450, y: 304, rotation: 0, size: 22 }];
  const levelTwoPrisms = [
    { x: 370, y: 190, rotation: 0, size: 22 },
    { x: 610, y: 280, rotation: 0, size: 22 },
  ];
  let prisms = levelOnePrisms;
  const levelOneRoute = {
    source: { x: 160, y: 304, direction: 0 },
    prism: levelOnePrisms[0],
    receiver: { x: 450, y: 154, radius: 17 },
  };
  const levelTwoRoutes = [
    {
      source: { x: 150, y: 190, direction: 0 },
      prism: levelTwoPrisms[0],
      receiver: { x: 370, y: 132, radius: 17 },
    },
    {
      source: { x: 150, y: 280, direction: 0 },
      prism: levelTwoPrisms[1],
      receiver: { x: 610, y: 222, radius: 17 },
    },
  ];
  const beamDirections = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ];
  let selectedPrismIndex = 0;
  let beamSegments = [];
  let receiverStates = [false];
  let receiverActivated = [false];
  let receiverActive = false;
  let waterBand = 0;
  let nextWaterRiseAt = 10;
  let inkWarningShown = false;
  let lives = 3;
  let sentryDisabledTime = 0;
  let hitInvulnerability = 0;
  let interactionMessage = "";
  let interactionMessageTime = 0;
  let gateMessageCooldown = 0;
  let gameOverReason = "";
  let gameOverDetail = "";

  const startButton = { x: 360, y: 318, width: 240, height: 52 };
  const beginButton = { x: 360, y: 420, width: 240, height: 52 };
  const resetButton = { x: 806, y: 22, width: 130, height: 40 };
  const pauseButton = { x: 662, y: 22, width: 130, height: 40 };
  const retryLevelButton = { x: 256, y: 330, width: 200, height: 48 };
  const nextLevelButton = { x: 504, y: 330, width: 200, height: 48 };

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
    const levelTitle = currentLevel === 1
      ? "LEVEL 1  |  THE SCRIBES' DRY ROOM"
      : "LEVEL 2  |  THE DROWNED MARGIN";
    const activeReceiverCount = receiverStates.filter(Boolean).length;
    context.textAlign = "left";
    context.textBaseline = "top";
    context.fillStyle = "#eee8d8";
    context.font = '16px "Segoe UI", sans-serif';
    context.fillText(levelTitle, 24, 32);
    context.fillText(`TIME  ${missionElapsed.toFixed(1)}s`, 24, 58);
    context.fillStyle = receiverActive ? "#9bc58b" : "#c5a45b";
    context.fillText(
      currentLevel === 1
        ? receiverActive ? "ROUTE CONNECTED" : "ROUTE INCOMPLETE"
        : `RECEIVERS ${activeReceiverCount}/${prisms.length}`,
      380,
      32,
    );
    context.fillStyle = "#b9c3c2";
    context.fillText(`PRISM ${selectedPrismIndex + 1}  /  ${prisms[selectedPrismIndex].rotation * 90} DEG`, 380, 58);
    context.fillStyle = lives === 1 ? "#e28e72" : "#eee8d8";
    context.fillText(`LIVES ${lives}`, 570, 32);
    context.fillStyle = receiverActive ? "#9bc58b" : "#b9c3c2";
    context.fillText(receiverActive ? "GATE OPEN" : "GATE SEALED", 570, 58);

    const inkProgress = getInkProgress();
    const inkRemaining = getInkRemaining();
    const waterStatus = currentLevel === 1
      ? `WATER ${Math.round(inkProgress * 100)}%`
      : `WATER BAND ${waterBand}/${MAX_WATER_BAND}`;
    const inkLabel = currentLevel === 1
      ? missionElapsed < SETUP_DURATION
        ? `SETUP ${Math.max(0, SETUP_DURATION - missionElapsed).toFixed(1)}s  |  ${waterStatus}`
        : inkProgress < 1
          ? `INK ${inkRemaining.toFixed(1)}s  |  ${waterStatus}`
          : `INK FULL  |  ${waterStatus} - CONTROLS SAFE`
      : inkRemaining <= 0
        ? `INK FULL  |  ${waterStatus}`
        : inkRemaining <= 15
          ? `INK WARNING ${inkRemaining.toFixed(1)}s  |  ${waterStatus}`
          : `INK ${inkRemaining.toFixed(1)}s  |  ${waterStatus}`;
    context.fillStyle = currentLevel === 2 && inkRemaining <= 15 ? "#e28e72" : "#b9c3c2";
    context.font = '12px "Segoe UI", sans-serif';
    context.fillText(inkLabel, 24, 82);
    context.fillStyle = "#28363d";
    context.fillRect(320, 82, 590, 10);
    context.fillStyle = "#547f87";
    context.fillRect(320, 82, 590 * inkProgress, 10);
    context.strokeStyle = "#73868a";
    context.lineWidth = 1;
    context.strokeRect(320, 82, 590, 10);

    const objective = currentLevel === 1
      ? receiverActive
        ? "OBJECTIVE: Route open - reach the exit."
        : "OBJECTIVE: Align the prism, open the gate, and reach the exit."
      : receiverActive
        ? "OBJECTIVE: Both receivers active - reach the exit."
        : "OBJECTIVE: Activate both receivers, then reach the exit.";
    context.fillStyle = "#eee8d8";
    context.font = '11px "Segoe UI", sans-serif';
    context.fillText(objective, 24, 98);
  }

  function getInkRemaining() {
    return Math.max(0, currentLevel === 1
      ? INK_FILL_DURATION - Math.max(0, missionElapsed - SETUP_DURATION)
      : LEVEL_TWO_INK_DURATION - missionElapsed);
  }

  function getInkProgress() {
    const elapsedInk = currentLevel === 1
      ? missionElapsed - SETUP_DURATION
      : missionElapsed;
    const duration = currentLevel === 1 ? INK_FILL_DURATION : LEVEL_TWO_INK_DURATION;
    return Math.max(0, Math.min(1, elapsedInk / duration));
  }

  function getInkSurfaceY() {
    return currentLevel === 1
      ? worldBounds.bottom - INK_MAX_RISE * getInkProgress()
      : worldBounds.bottom - waterBand * WATER_BAND_HEIGHT;
  }

  function drawInk() {
    const surfaceY = getInkSurfaceY();
    const inkHeight = worldBounds.bottom - surfaceY;
    if (inkHeight <= 0) {
      return;
    }

    context.fillStyle = currentLevel === 1
      ? "rgba(15, 42, 52, 0.92)"
      : "rgba(16, 56, 73, 0.94)";
    context.fillRect(
      worldBounds.left + 5,
      surfaceY,
      worldBounds.right - worldBounds.left - 10,
      Math.max(0, inkHeight - 5),
    );
    context.strokeStyle = currentLevel === 1 ? "#5f9ba1" : "#66b7c4";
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

  function getCurrentRoutes() {
    return currentLevel === 1 ? [levelOneRoute] : levelTwoRoutes;
  }

  function drawSentry(sentry, index) {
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
    context.fillText(
      disabled ? "DISTRACTED" : `SENTRY ${index + 1}`,
      sentry.x,
      sentry.y - 17,
    );
  }

  function drawLever(lever, index) {
    const playerNear = Math.hypot(explorer.x - lever.x, explorer.y - lever.y)
      <= lever.interactionRadius;
    const submerged = isLeverSubmerged(lever);
    const active = currentLevel === 1 && sentryDisabledTime > 0;
    context.fillStyle = submerged || lever.used
      ? "#46585c"
      : active ? "#6e9a80" : "#9b7950";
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
    context.fillText(
      currentLevel === 1 ? "LEVER" : `LEVER ${index + 1}`,
      lever.x,
      lever.y - 17,
    );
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
    const nearbyLeverIndex = levers.findIndex((lever) => (
      Math.hypot(explorer.x - lever.x, explorer.y - lever.y) <= lever.interactionRadius
    ));
    if (!text && nearbyLeverIndex !== -1) {
      const lever = levers[nearbyLeverIndex];
      if (currentLevel === 1) {
        text = sentryDisabledTime > 0
          ? `Sentry distracted: ${sentryDisabledTime.toFixed(1)}s`
          : "Press Space or click the lever to distract the sentry";
      } else if (isLeverSubmerged(lever)) {
        text = "This lever is submerged.";
      } else if (lever.used) {
        text = "This pump lever has already been used.";
      } else {
        text = "Press Space or click the lever to lower water one band.";
      }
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

  function drawWarningBanner() {
    const inkRemaining = getInkRemaining();
    let warning = "";
    if (currentLevel === 2 && inkRemaining <= 15 && inkRemaining > 0) {
      warning = `INK FLOOD IN ${inkRemaining.toFixed(1)}s - ACTIVATE BOTH RECEIVERS AND ESCAPE`;
    } else if (lives === 1) {
      warning = "LAST LIFE - KEEP CLEAR OF THE SENTRIES";
    }
    if (!warning) {
      return;
    }

    context.fillStyle = "rgba(90, 35, 29, 0.94)";
    context.fillRect(225, 426, 510, 30);
    context.strokeStyle = "#e28e72";
    context.lineWidth = 1;
    context.strokeRect(225, 426, 510, 30);
    drawCenteredText(warning, 441, 12, "#ffe4d6");
  }

  function drawResultPanel() {
    const finalLevel = currentLevel === 2;
    context.fillStyle = "rgba(12, 16, 20, 0.95)";
    context.fillRect(220, 130, 520, 300);
    context.strokeStyle = "#b79b5d";
    context.lineWidth = 2;
    context.strokeRect(220, 130, 520, 300);
    drawCenteredText(finalLevel ? "THE DROWNED MARGIN COMPLETE" : "LEVEL 1 COMPLETE", 176, 26, "#e7bb55");
    drawCenteredText(
      finalLevel ? "Both receivers are active and the explorer escaped." : "The receiver is aligned and the exit is reached.",
      222,
      17,
      "#eee8d8",
    );
    drawCenteredText(
      `TIME ${missionElapsed.toFixed(1)}s     LIVES ${lives}     INK ${Math.round(getInkProgress() * 100)}%`,
      272,
      16,
      "#b9c3c2",
    );
    drawButton(finalLevel ? "RETRY LEVEL 2" : "RETRY LEVEL 1", retryLevelButton);
    drawButton(finalLevel ? "MAIN MENU" : "NEXT LEVEL", nextLevelButton);
    drawCenteredText(
      finalLevel ? "R: retry level 2    Enter: menu" : "R: retry    Enter: next level",
      405,
      14,
      "#9ca6b2",
    );
  }

  function drawFailurePanel() {
    const activeReceiverCount = receiverStates.filter(Boolean).length;
    context.fillStyle = "rgba(12, 16, 20, 0.96)";
    context.fillRect(220, 135, 520, 300);
    context.strokeStyle = "#c46f61";
    context.lineWidth = 2;
    context.strokeRect(220, 135, 520, 300);
    drawCenteredText("MISSION FAILED", 172, 28, "#e28e72");
    drawCenteredText(gameOverReason || "THE EXPEDITION ENDED", 220, 18, "#eee8d8");
    drawCenteredText(gameOverDetail, 250, 15, "#c9c4b8");
    drawCenteredText(
      `TIME ${missionElapsed.toFixed(1)}s     RECEIVERS ${activeReceiverCount}/${prisms.length}     LIVES ${lives}`,
      285,
      14,
      "#b9c3c2",
    );
    if (currentLevel === 2) {
      drawCenteredText(`WATER BAND ${waterBand}/${MAX_WATER_BAND}`, 307, 13, "#83c6d0");
    }
    drawButton("RETRY LEVEL", retryLevelButton);
    drawButton("MAIN MENU", nextLevelButton);
    drawCenteredText("R: retry    Enter: menu", 405, 14, "#9ca6b2");
  }

  function drawMissionBriefing() {
    if (currentLevel === 1) {
      drawCenteredText("MISSION 1", 132, 18, "#e7bb55");
      drawCenteredText("THE SCRIBES' DRY ROOM", 190, 32, "#eee8d8");
      drawCenteredText("Click or press 1 to select the prism; rotate it with Q / E.", 258, 16, "#d5d0c4");
      drawCenteredText("Connect the beam to open the gate, then move with WASD / arrows.", 290, 16, "#d5d0c4");
      drawCenteredText("Reach the right exit. You have a 6-second setup window.", 322, 16, "#d5d0c4");
      drawCenteredText("Ink rises for 70 seconds and stops below the controls.", 354, 16, "#d5d0c4");
      drawCenteredText("Avoid the slow sentry; Space near the lever distracts it for 6 seconds.", 386, 15, "#d5d0c4");
      drawButton("Begin mission", beginButton);
      drawCenteredText("Enter to begin  |  Escape for menu", 492, 15, "#9ca6b2");
      return;
    }

    drawCenteredText("MISSION 2", 112, 18, "#75b5c3");
    drawCenteredText("THE DROWNED MARGIN", 158, 30, "#eee8d8");
    drawCenteredText("Align both split beam routes with their receivers.", 208, 16, "#d5d0c4");
    drawCenteredText("Select prisms with 1 / 2; rotate with Q / E.", 238, 16, "#d5d0c4");
    drawCenteredText("Receivers and nearby pump levers lower water by one band.", 268, 16, "#d5d0c4");
    drawCenteredText("Water rises every 10 seconds; submerged levers cannot be used.", 298, 16, "#d5d0c4");
    drawCenteredText("Escape the two fast sentries and reach the exit within 48 seconds.", 328, 15, "#d5d0c4");
    drawCenteredText("Final 15 seconds trigger a warning.", 354, 15, "#cf9c74");
    drawButton("Begin mission", beginButton);
    drawCenteredText("Enter to begin  |  Escape for menu", 492, 15, "#9ca6b2");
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

  function drawReceiver(receiver, isActive, index) {
    context.beginPath();
    context.arc(receiver.x, receiver.y, receiver.radius + 6, 0, Math.PI * 2);
    context.fillStyle = isActive ? "rgba(137, 190, 119, 0.24)" : "rgba(122, 133, 134, 0.18)";
    context.fill();
    context.beginPath();
    context.arc(receiver.x, receiver.y, receiver.radius, 0, Math.PI * 2);
    context.fillStyle = isActive ? "#9bc58b" : "#566266";
    context.fill();
    context.strokeStyle = isActive ? "#d7f0bd" : "#9ba6a2";
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = "#d5d0c4";
    context.font = '13px "Segoe UI", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "bottom";
    const label = isActive
      ? currentLevel === 1 ? "RECEIVER ACTIVE" : `RECEIVER ${index + 1} ACTIVE`
      : currentLevel === 1 ? "RECEIVER" : `RECEIVER ${index + 1}`;
    context.fillText(label, receiver.x, receiver.y - 27);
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

    context.fillStyle = currentLevel === 1 ? "#282c2d" : "#1d2c32";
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
    context.fillStyle = currentLevel === 1 ? "#473f32" : "#384147";
    context.fillRect(worldBounds.left + 12, corridor.top, worldWidth - 24, corridor.bottom - corridor.top);
    context.fillStyle = currentLevel === 1 ? "#5b5140" : "#52646a";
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
    sentries.forEach(drawSentry);
    levers.forEach(drawLever);

    const routes = getCurrentRoutes();
    routes.forEach((route, index) => {
      context.fillStyle = "#d5d0c4";
      context.font = '14px "Segoe UI", sans-serif';
      context.textAlign = "center";
      context.textBaseline = "bottom";
      context.fillText(`SOURCE ${index + 1}`, route.source.x, route.source.y - 19);
      context.fillStyle = "#f4c85f";
      context.beginPath();
      context.arc(route.source.x, route.source.y, 9, 0, Math.PI * 2);
      context.fill();
      drawReceiver(route.receiver, receiverStates[index], index);
    });
    prisms.forEach(drawPrism);

    context.fillStyle = "#e7bb55";
    context.beginPath();
    context.arc(spawnPoint.x, spawnPoint.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#d5d0c4";
    context.font = '14px "Segoe UI", sans-serif';
    context.textAlign = "left";
    context.textBaseline = "bottom";
    context.fillText("SPAWN", spawnPoint.x - 24, spawnPoint.y - 15);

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
      drawMissionBriefing();
    } else if (state === GameState.PLAYING) {
      drawMissionWorld();
      drawHud();
      drawWarningBanner();
      drawCenteredText("Click / 1: select     Q / E: rotate     Space: lever     WASD / Arrows: move", 520, 13, "#9ca6b2");
      drawButton("Pause", pauseButton);
      drawButton("Reset (R)", resetButton);
      drawInteractionMessage();
    } else if (state === GameState.PAUSED) {
      drawMissionWorld();
      drawHud();
      drawWarningBanner();
      drawCenteredText("PAUSED", 258, 28, "#eee8d8");
      drawCenteredText("Press Escape to resume", 300, 16, "#9ca6b2");
      drawButton("Resume", pauseButton);
      drawButton("Reset (R)", resetButton);
      drawInteractionMessage();
    } else if (state === GameState.LEVEL_COMPLETE) {
      drawMissionWorld();
      drawHud();
      drawResultPanel();
    } else if (state === GameState.WIN) {
      drawMissionWorld();
      drawHud();
      drawResultPanel();
    } else if (state === GameState.GAME_OVER) {
      drawMissionWorld();
      drawHud();
      drawFailurePanel();
    }
  }

  function showMission() {
    if (state === GameState.MENU) {
      currentLevel = 1;
      state = GameState.MISSION;
    }
  }

  function beginMission() {
    if (state === GameState.MISSION) {
      initializeLevel();
      state = GameState.PLAYING;
    }
  }

  function resetMission() {
    if (state !== GameState.MENU) {
      initializeLevel();
      state = GameState.PLAYING;
    }
  }

  function showNextLevel() {
    if (state === GameState.LEVEL_COMPLETE) {
      currentLevel = 2;
      state = GameState.MISSION;
    }
  }

  function returnToMenu() {
    state = GameState.MENU;
    currentLevel = 1;
    pressedKeys.clear();
  }

  function initializeLevel() {
    const levelTwo = currentLevel === 2;
    missionElapsed = 0;
    sentries = levelTwo ? levelTwoSentries : levelOneSentries;
    levers = levelTwo ? levelTwoLevers : levelOneLevers;
    prisms = levelTwo ? levelTwoPrisms : levelOnePrisms;
    receiverStates = prisms.map(() => false);
    receiverActivated = prisms.map(() => false);
    waterBand = levelTwo ? 2 : 0;
    nextWaterRiseAt = 10;
    inkWarningShown = false;
    lives = 3;
    gameOverReason = "";
    gameOverDetail = "";
    interactionMessage = "";
    interactionMessageTime = 0;
    sentryDisabledTime = 0;
    gateMessageCooldown = 0;
    resetExplorer();
    resetPuzzle();
    resetSentry();
    pressedKeys.clear();
  }

  function resetExplorer() {
    explorer.x = spawnPoint.x;
    explorer.y = spawnPoint.y;
  }

  function resetSentry() {
    sentries.forEach((sentry) => {
      sentry.x = sentry.homeX;
      sentry.direction = sentry.homeDirection;
    });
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

    const nearbyLever = levers.find((lever) => (
      Math.hypot(explorer.x - lever.x, explorer.y - lever.y) <= lever.interactionRadius
    ));
    if (!nearbyLever) {
      showMessage("Move closer to the lever to use it.");
    } else if (currentLevel === 1 && sentryDisabledTime > 0) {
      showMessage("The sentry is already distracted.");
    } else if (currentLevel === 2 && isLeverSubmerged(nearbyLever)) {
      showMessage("That lever is submerged and cannot be reached.");
    } else if (currentLevel === 2 && nearbyLever.used) {
      showMessage("That pump lever has already been used.");
    } else if (currentLevel === 2) {
      nearbyLever.used = true;
      waterBand = Math.max(0, waterBand - 1);
      showMessage(`Pump engaged. Water lowered to band ${waterBand}.`);
    } else {
      sentryDisabledTime = 6;
      showMessage("Lever pulled. Sentry distracted for 6 seconds.");
    }
  }

  function resetPuzzle() {
    prisms.forEach((prism) => {
      prism.rotation = 0;
    });
    levers.forEach((lever) => {
      lever.used = false;
    });
    selectedPrismIndex = 0;
    updateBeamRoute();
  }

  function isLeverSubmerged(lever) {
    return currentLevel === 2 && getInkSurfaceY() <= lever.y + 8;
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
    const routes = getCurrentRoutes();
    beamSegments = [];
    routes.forEach((route, index) => {
      const prism = route.prism;
      const directionIndex = (
        route.source.direction + 1 + prism.rotation
      ) % beamDirections.length;
      const direction = beamDirections[directionIndex];
      const boundary = getBeamBoundary(prism, direction);
      const receiverDistance = getRayDistance(prism, direction, route.receiver);
      const boundaryDistance = Math.abs(boundary.x - prism.x) + Math.abs(boundary.y - prism.y);
      const reachedReceiver = receiverDistance !== null && receiverDistance <= boundaryDistance;

      if (currentLevel === 1) {
        receiverStates[index] = reachedReceiver;
      } else if (reachedReceiver && !receiverActivated[index]) {
        receiverActivated[index] = true;
        receiverStates[index] = true;
        waterBand = Math.max(0, waterBand - 1);
        showMessage(`Receiver ${index + 1} activated. Water lowered to band ${waterBand}.`);
      }

      beamSegments.push(
        { start: route.source, end: prism },
        { start: prism, end: reachedReceiver ? route.receiver : boundary },
      );
    });
    receiverActive = currentLevel === 1
      ? receiverStates[0]
      : receiverStates.every(Boolean);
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
    if (currentLevel === 2) {
      while (missionElapsed >= nextWaterRiseAt) {
        if (waterBand < MAX_WATER_BAND) {
          waterBand += 1;
          showMessage(`Water rose to band ${waterBand}.`);
        }
        nextWaterRiseAt += 10;
      }
      if (!inkWarningShown && missionElapsed >= LEVEL_TWO_INK_DURATION - 15) {
        inkWarningShown = true;
        showMessage("Warning: the ink is almost full!");
      }
      if (missionElapsed >= LEVEL_TWO_INK_DURATION) {
        state = GameState.GAME_OVER;
        gameOverReason = "INK FLOOD";
        gameOverDetail = "The ink covered the room before the explorer reached the exit.";
        pressedKeys.clear();
        return;
      }
    }

    if (currentLevel === 1 && sentryDisabledTime > 0) {
      sentryDisabledTime = Math.max(0, sentryDisabledTime - deltaTime);
    } else {
      sentries.forEach((sentry) => {
        sentry.x += sentry.direction * sentry.speed * deltaTime;
        if (sentry.x <= sentry.minX || sentry.x >= sentry.maxX) {
          sentry.x = Math.max(sentry.minX, Math.min(sentry.maxX, sentry.x));
          sentry.direction *= -1;
        }
      });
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

    const collidedSentry = sentries.find((sentry) => (
      !(currentLevel === 1 && sentryDisabledTime > 0)
        && Math.hypot(explorer.x - sentry.x, explorer.y - sentry.y)
          <= PLAYER_RADIUS + sentry.radius - SENTRY_COLLISION_MARGIN
    ));
    if (collidedSentry && hitInvulnerability === 0) {
      lives -= 1;
      resetExplorer();
      pressedKeys.clear();
      hitInvulnerability = HIT_INVULNERABILITY_DURATION;
      if (lives === 0) {
        state = GameState.GAME_OVER;
        gameOverReason = "NO LIVES LEFT";
        gameOverDetail = "The sentries caught the explorer. All lives were lost.";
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
      state = currentLevel === 1 ? GameState.LEVEL_COMPLETE : GameState.WIN;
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
        runDebouncedAction("next-level", showNextLevel);
      } else if (state === GameState.WIN) {
        runDebouncedAction("confirm", returnToMenu);
      } else if (state === GameState.GAME_OVER) {
        runDebouncedAction("confirm", returnToMenu);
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
        || state === GameState.MISSION) {
        runDebouncedAction("escape", () => {
          if (state === GameState.PLAYING) {
            state = GameState.PAUSED;
          } else if (state === GameState.PAUSED) {
            state = GameState.PLAYING;
          } else if (state === GameState.MISSION) {
            returnToMenu();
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
    } else if (state === GameState.LEVEL_COMPLETE && containsPoint(nextLevelButton, x, y)) {
      runDebouncedAction("next-level", showNextLevel);
    } else if ((state === GameState.LEVEL_COMPLETE || state === GameState.WIN || state === GameState.GAME_OVER)
      && containsPoint(retryLevelButton, x, y)) {
      runDebouncedAction("retry-level", resetMission);
    } else if ((state === GameState.WIN || state === GameState.GAME_OVER)
      && containsPoint(nextLevelButton, x, y)) {
      runDebouncedAction("return-to-menu", returnToMenu);
    } else if ((state === GameState.PLAYING || state === GameState.PAUSED
      || state === GameState.WIN)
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
      && levers.some((lever) => Math.hypot(x - lever.x, y - lever.y) <= lever.hitRadius)) {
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
