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
      scale: layer.scale,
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
  let simTime = 0;
  let lastFrameTime = null;
  let speedMultiplier = 1;
  let starColor = "#ffffff";
  let warpEndTime = 0;
  let warpDuration = 0;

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

    let warpIntensity = 0;
    if (warpEndTime > now && warpDuration > 0) {
      const progress = 1 - (warpEndTime - now) / warpDuration;
      // Fast ramp up (first 15%), hold, smooth ease-out (last 35%)
      if (progress < 0.15) {
        warpIntensity = progress / 0.15;
      } else if (progress > 0.65) {
        warpIntensity = (1 - progress) / 0.35;
      } else {
        warpIntensity = 1;
      }
      warpIntensity = warpIntensity * warpIntensity * (3 - 2 * warpIntensity);
    }

    if (lastFrameTime !== null) {
      const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
      simTime += dt * speedMultiplier * (1 + warpIntensity * 5);
    }
    lastFrameTime = now;

    const t = simTime;
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const moveProgress =
        ((t + star.moveOffset) % star.duration) / star.duration;
      const x = (1 - moveProgress * 1.1) * width;
      const y = star.yRatio * height;
      const unit = star.unit;

      if (warpIntensity > 0.02) {
        const streakLen = Math.round(unit + warpIntensity * 140 * star.scale);
        ctx.globalAlpha = 0.35 + warpIntensity * 0.45;
        ctx.fillStyle = starColor;
        ctx.fillRect(Math.round(x), Math.round(y), streakLen, unit);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(x), Math.round(y), unit * 2, unit);
      } else {
        const blinkProgress =
          ((t + star.blinkOffset) % BLINK_DURATION) / BLINK_DURATION;
        const frame =
          STAR_FRAMES[Math.floor(blinkProgress * STAR_FRAMES.length)];
        if (frame.length === 0) continue;

        ctx.fillStyle = starColor;
        for (let j = 0; j < frame.length; j++) {
          ctx.fillRect(
            Math.round(x + frame[j][0] * unit),
            Math.round(y + frame[j][1] * unit),
            unit,
            unit,
          );
        }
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
        lastFrameTime = null;
        resize();
        rafId = requestAnimationFrame(draw);
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      lastFrameTime = null;
    }
  }

  window.starfield = {
    setSpeed(mult) {
      speedMultiplier = Number.isFinite(mult) ? Math.max(0, mult) : 1;
    },
    setColor(color) {
      starColor = color || "#ffffff";
    },
    triggerWarp(durationMs = 3000) {
      warpDuration = durationMs;
      warpEndTime = performance.now() + durationMs;
    },
  };

  function handleViewportResize() {
    if (shouldRun()) resize();
  }

  window.addEventListener("resize", handleViewportResize);
  window.addEventListener("orientationchange", () => {
    setTimeout(handleViewportResize, 100);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", handleViewportResize);
  }

  document.addEventListener("visibilitychange", syncAnimationState);

  const observer = new MutationObserver(syncAnimationState);
  observer.observe(container, {
    attributes: true,
    attributeFilter: ["class"],
  });

  syncAnimationState();
})();
