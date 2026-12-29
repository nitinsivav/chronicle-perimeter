(() => {
  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const FIXED_STEP = 1 / 60;
  const INPUT_DEBOUNCE_MS = 180;
  const PLAYER_SPEED = 190;
  const PLAYER_RADIUS = 14;
  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");

  const GameState = Object.freeze({
    MENU: "menu",
    MISSION: "mission",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    WIN: "win",
  });

  let state = GameState.MENU;
  let missionElapsed = 0;
  let previousFrameTime = 0;
  let accumulator = 0;
  const pressedKeys = new Set();
  const lastActionTimes = new Map();
  const worldBounds = { left: 48, top: 112, right: 912, bottom: 496 };
  const spawnPoint = { x: 88, y: 304 };
  const explorer = { x: spawnPoint.x, y: spawnPoint.y };
  const exit = { x: 850, y: 276, width: 38, height: 56 };

  const startButton = { x: 360, y: 318, width: 240, height: 52 };
  const beginButton = { x: 360, y: 420, width: 240, height: 52 };
  const resetButton = { x: 806, y: 22, width: 130, height: 40 };
  const pauseButton = { x: 662, y: 22, width: 130, height: 40 };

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
  }

  function drawMissionWorld() {
    const worldWidth = worldBounds.right - worldBounds.left;
    const worldHeight = worldBounds.bottom - worldBounds.top;

    context.fillStyle = "#202930";
    context.fillRect(worldBounds.left, worldBounds.top, worldWidth, worldHeight);
    context.fillStyle = "#30383c";
    context.fillRect(worldBounds.left + 12, 274, worldWidth - 24, 60);
    context.strokeStyle = "#8b7954";
    context.lineWidth = 10;
    context.strokeRect(
      worldBounds.left + 5,
      worldBounds.top + 5,
      worldWidth - 10,
      worldHeight - 10,
    );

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
    context.strokeStyle = "#d4f4e5";
    context.lineWidth = 2;
    context.stroke();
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
      drawCenteredText("Connect the prism beam to the receiver.", 258, 18, "#d5d0c4");
      drawCenteredText("Then guide the explorer through the safe corridor to the exit.", 292, 18, "#d5d0c4");
      drawButton("Begin mission", beginButton);
      drawCenteredText("Enter to begin  |  Escape for menu", 492, 15, "#9ca6b2");
    } else if (state === GameState.PLAYING) {
      drawMissionWorld();
      drawHud();
      drawCenteredText("Move with WASD or the arrow keys", 520, 14, "#9ca6b2");
      drawButton("Pause", pauseButton);
      drawButton("Reset (R)", resetButton);
    } else if (state === GameState.PAUSED) {
      drawMissionWorld();
      drawHud();
      drawCenteredText("PAUSED", 258, 28, "#eee8d8");
      drawCenteredText("Press Escape to resume", 300, 16, "#9ca6b2");
      drawButton("Resume", pauseButton);
      drawButton("Reset (R)", resetButton);
    } else if (state === GameState.LEVEL_COMPLETE) {
      drawMissionWorld();
      drawHud();
      drawButton("Reset (R)", resetButton);
      drawCenteredText("EXIT REACHED", 226, 28, "#e7bb55");
      drawCenteredText("Level complete", 266, 18, "#eee8d8");
    } else if (state === GameState.WIN) {
      drawButton("Reset (R)", resetButton);
      drawCenteredText("YOU WIN", 340, 24, "#e7bb55");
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
      pressedKeys.clear();
      state = GameState.PLAYING;
    }
  }

  function resetMission() {
    if (state !== GameState.MENU) {
      missionElapsed = 0;
      resetExplorer();
      pressedKeys.clear();
      state = GameState.PLAYING;
    }
  }

  function resetExplorer() {
    explorer.x = spawnPoint.x;
    explorer.y = spawnPoint.y;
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
    const movingRight = pressedKeys.has("d") || pressedKeys.has("arrowright");
    const movingLeft = pressedKeys.has("a") || pressedKeys.has("arrowleft");
    const movingDown = pressedKeys.has("s") || pressedKeys.has("arrowdown");
    const movingUp = pressedKeys.has("w") || pressedKeys.has("arrowup");
    let moveX = Number(movingRight) - Number(movingLeft);
    let moveY = Number(movingDown) - Number(movingUp);
    const moveLength = Math.hypot(moveX, moveY);

    if (moveLength > 0) {
      moveX /= moveLength;
      moveY /= moveLength;
      explorer.x += moveX * PLAYER_SPEED * deltaTime;
      explorer.y += moveY * PLAYER_SPEED * deltaTime;
      explorer.x = Math.max(
        worldBounds.left + PLAYER_RADIUS + 5,
        Math.min(worldBounds.right - PLAYER_RADIUS - 5, explorer.x),
      );
      explorer.y = Math.max(
        worldBounds.top + PLAYER_RADIUS + 5,
        Math.min(worldBounds.bottom - PLAYER_RADIUS - 5, explorer.y),
      );
    }

    const nearestExitX = Math.max(exit.x, Math.min(explorer.x, exit.x + exit.width));
    const nearestExitY = Math.max(exit.y, Math.min(explorer.y, exit.y + exit.height));
    const exitDistanceX = explorer.x - nearestExitX;
    const exitDistanceY = explorer.y - nearestExitY;
    if (exitDistanceX * exitDistanceX + exitDistanceY * exitDistanceY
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

    if (key === "enter" && (state === GameState.MENU || state === GameState.MISSION)) {
      runDebouncedAction("confirm", () => {
        if (state === GameState.MENU) {
          showMission();
        } else {
          beginMission();
        }
      });
    } else if (key === "r" && state !== GameState.MENU) {
      runDebouncedAction("reset", resetMission);
    } else if (key === "escape") {
      if (state === GameState.PLAYING || state === GameState.PAUSED || state === GameState.MISSION) {
        runDebouncedAction("escape", () => {
          if (state === GameState.PLAYING) {
            state = GameState.PAUSED;
          } else if (state === GameState.PAUSED) {
            state = GameState.PLAYING;
          } else if (state === GameState.MISSION) {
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
    } else if ((state === GameState.PLAYING || state === GameState.PAUSED
      || state === GameState.LEVEL_COMPLETE || state === GameState.WIN)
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
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", clearInputState);
  canvas.addEventListener("blur", clearInputState);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.requestAnimationFrame(frame);
})();
