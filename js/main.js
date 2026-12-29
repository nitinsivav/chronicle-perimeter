(() => {
  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const FIXED_STEP = 1 / 60;
  const INPUT_DEBOUNCE_MS = 180;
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
      drawHud();
      drawCenteredText("Mission area ready", 260, 22, "#d5d0c4");
      drawCenteredText("Prism puzzle gameplay will be added here.", 296, 16, "#9ca6b2");
      drawButton("Pause", pauseButton);
      drawButton("Reset (R)", resetButton);
    } else if (state === GameState.PAUSED) {
      drawHud();
      drawCenteredText("PAUSED", 258, 28, "#eee8d8");
      drawCenteredText("Press Escape to resume", 300, 16, "#9ca6b2");
      drawButton("Resume", pauseButton);
      drawButton("Reset (R)", resetButton);
    } else if (state === GameState.LEVEL_COMPLETE) {
      drawButton("Reset (R)", resetButton);
      drawCenteredText("LEVEL COMPLETE", 340, 24, "#eee8d8");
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
      state = GameState.PLAYING;
    }
  }

  function resetMission() {
    if (state !== GameState.MENU) {
      missionElapsed = 0;
      state = GameState.PLAYING;
    }
  }

  function containsPoint(button, x, y) {
    return x >= button.x && x <= button.x + button.width
      && y >= button.y && y <= button.y + button.height;
  }

  function update(deltaTime) {
    if (state === GameState.PLAYING) {
      missionElapsed += deltaTime;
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
