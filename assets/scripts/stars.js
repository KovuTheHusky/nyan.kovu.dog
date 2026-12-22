(() => {
  const container = document.getElementById("star-container");
  if (!container) return;

  const canvas = document.createElement("canvas");
  canvas.id = "star-canvas";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const STAR_COUNT = 40;
  const BLINK_DURATION = 0.8;
  const LAYERS = [
    { scale: 0.5, duration: 5 },
    { scale: 1, duration: 3.5 },
    { scale: 1.5, duration: 2 },
  ];

  // Pixel offsets matching the original 5-frame star-blink keyframes
  const STAR_FRAMES = [
    [[0, 0]],
    [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ],
    [
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2],
    ],
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    [],
  ];

  const stars = Array.from({ length: STAR_COUNT }, () => {
    const layer = LAYERS[Math.floor(Math.random() * LAYERS.length)];
    return {
      unit: 4 * layer.scale,
      duration: layer.duration,
      yRatio: Math.random(),
      moveOffset: Math.random() * layer.duration,
      blinkOffset: Math.random() * BLINK_DURATION,
    };
  });

  let width = 0;
  let height = 0;
  let rafId = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = container.clientWidth || window.innerWidth;
    height = container.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(now) {
    rafId = null;
    if (!shouldRun()) return;

    const t = now / 1000;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";

    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const blinkProgress =
        ((t + star.blinkOffset) % BLINK_DURATION) / BLINK_DURATION;
      const frame = STAR_FRAMES[Math.floor(blinkProgress * STAR_FRAMES.length)];
      if (frame.length === 0) continue;

      const moveProgress =
        ((t + star.moveOffset) % star.duration) / star.duration;
      const x = (1 - moveProgress * 1.1) * width;
      const y = star.yRatio * height;
      const unit = star.unit;

      for (let j = 0; j < frame.length; j++) {
        ctx.fillRect(
          Math.round(x + frame[j][0] * unit),
          Math.round(y + frame[j][1] * unit),
          unit,
          unit,
        );
      }
    }

    rafId = requestAnimationFrame(draw);
  }

  function shouldRun() {
    return !document.hidden && container.classList.contains("active");
  }

  function syncAnimationState() {
    if (shouldRun()) {
      if (rafId === null) {
        resize();
        rafId = requestAnimationFrame(draw);
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  window.addEventListener("resize", () => {
    if (shouldRun()) resize();
  });

  document.addEventListener("visibilitychange", syncAnimationState);

  const observer = new MutationObserver(syncAnimationState);
  observer.observe(container, {
    attributes: true,
    attributeFilter: ["class"],
  });

  syncAnimationState();
})();
