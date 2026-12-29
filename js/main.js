(() => {
  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const canvas = document.querySelector("#game");
  const context = canvas.getContext("2d");

  const GameState = Object.freeze({
    MENU: "menu",
    PLAYING: "playing",
    PAUSED: "paused",
    LEVEL_COMPLETE: "levelComplete",
    WIN: "win",
  });

  let state = GameState.MENU;

  function drawCenteredText(text, y, size, color) {
    context.fillStyle = color;
    context.font = `${size}px "Segoe UI", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text, LOGICAL_WIDTH / 2, y);
  }

  function draw() {
    context.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    context.fillStyle = "#171d25";
    context.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    drawCenteredText("CHRONICLE PERIMETER", 190, 38, "#e7bb55");
    drawCenteredText("Rotate the prisms. Find a safe route to the exit.", 244, 18, "#d5d0c4");

    if (state === GameState.MENU) {
      drawCenteredText("Press Enter or click to begin", 330, 20, "#eee8d8");
    } else if (state === GameState.PLAYING) {
      drawCenteredText("Game setup ready", 330, 20, "#eee8d8");
      drawCenteredText("Press Escape to pause", 366, 16, "#9ca6b2");
    } else if (state === GameState.PAUSED) {
      drawCenteredText("PAUSED", 330, 24, "#eee8d8");
      drawCenteredText("Press Escape to resume", 366, 16, "#9ca6b2");
    } else if (state === GameState.LEVEL_COMPLETE) {
      drawCenteredText("LEVEL COMPLETE", 340, 24, "#eee8d8");
    } else if (state === GameState.WIN) {
      drawCenteredText("YOU WIN", 340, 24, "#e7bb55");
    }
  }

  function startGame() {
    if (state === GameState.MENU) {
      state = GameState.PLAYING;
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter") {
      startGame();
    } else if (event.key === "Escape") {
      if (state === GameState.PLAYING) {
        state = GameState.PAUSED;
      } else if (state === GameState.PAUSED) {
        state = GameState.PLAYING;
      }
    }
  }

  function handlePointerDown() {
    startGame();
  }

  function frame() {
    draw();
    window.requestAnimationFrame(frame);
  }

  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;
  window.addEventListener("keydown", handleKeyDown);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.requestAnimationFrame(frame);
})();
