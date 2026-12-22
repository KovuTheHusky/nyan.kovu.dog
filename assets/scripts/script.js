const timeFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const compactTimeFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  compactDisplay: "short",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const compactCountFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 1,
});

const formatTime = (num) => {
  const parsed = parseFloat(num);
  return timeFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};
const formatCompactTime = (num) => {
  const parsed = parseFloat(num);
  return compactTimeFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};
const formatCompactCount = (num) => {
  const parsed = parseInt(num, 10);
  return compactCountFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};

const sticker = document.getElementById("sticker");
const stickerBobWrapper = document.getElementById("sticker-bob-wrapper");
const rainbowTrail = document.getElementById("rainbow-trail");
const starContainer = document.getElementById("star-container");
const counterContainer = document.getElementById("counter-container");
const startContainer = document.getElementById("start-container");
const counterEl = document.getElementById("counter");

const usernameInput = document.getElementById("username-input");
const userHighScoreEl = document.getElementById("user-high-score-display");
const userTotalScoreEl = document.getElementById("user-total-score-display");
const globalHighScoreEl = document.getElementById("global-high-score-display");
const globalTotalScoreEl = document.getElementById(
  "global-total-score-display",
);
const userWigglesEl = document.getElementById("user-wiggles-display");
const userSpinsEl = document.getElementById("user-spins-display");
const globalWigglesEl = document.getElementById("global-wiggles-display");
const globalSpinsEl = document.getElementById("global-spins-display");

const volumeWrapper = document.getElementById("volume-wrapper");
const volumeSlider = document.getElementById("volume-slider");
const volumeLabel = document.getElementById("volume-label");
const speedWrapper = document.getElementById("speed-wrapper");
const speedSlider = document.getElementById("speed-slider");
const speedLabel = document.getElementById("speed-label");
const themeBtn = document.getElementById("theme-btn");
const sideMenu = document.getElementById("side-menu");
const menuOverlay = document.getElementById("menu-overlay");
const versionBtn = document.getElementById("version-btn");

function safeGetStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors (private browsing, blocked cookies, full quota)
  }
}

function clampVolume(value) {
  const num = parseFloat(value);
  if (!Number.isFinite(num)) return 0.5;
  return Math.min(1, Math.max(0, num));
}

const MIN_SPEED = 0.5;
const MAX_SPEED = 1.5;

function clampSpeed(value) {
  const num = parseFloat(value);
  if (!Number.isFinite(num)) return 1;
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, num));
}

// Load saved volume and speed preferences
let currentVolume = clampVolume(safeGetStorage("nyanVolume"));
let currentSpeed = clampSpeed(safeGetStorage("nyanSpeed"));

const BG_MUSIC_URLS = ["assets/sounds/sound.m4a", "assets/sounds/sound.webm"];
const AudioCtx = window.AudioContext || window.webkitAudioContext;
const OfflineAudioCtx =
  window.OfflineAudioContext || window.webkitOfflineAudioContext;

let audioCtx = null;
let masterGain = null;
let bgMusicBuffer = null;
let bgMusicBufferPromise = null;
let bgMusicSource = null;
let isAudioReady = !AudioCtx;

function markAudioReady() {
  isAudioReady = true;
  if (startContainer) {
    startContainer.textContent = "Click or tap Kovu to start\u2026";
  }
}

function ensureAudioContext() {
  if (!audioCtx && AudioCtx) {
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = currentVolume;
    masterGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

function decodeAudio(decoderCtx, arrayBuffer) {
  return new Promise((resolve, reject) => {
    const result = decoderCtx.decodeAudioData(arrayBuffer, resolve, reject);
    if (result && typeof result.then === "function") {
      result.then(resolve, reject);
    }
  });
}

async function preloadBgMusic() {
  if (!AudioCtx) return null;

  // Use OfflineAudioContext to pre-decode on page load without touching
  // the live hardware AudioContext before a user gesture
  const decoderCtx = OfflineAudioCtx
    ? new OfflineAudioCtx(1, 1, 48000)
    : ensureAudioContext();
  if (!decoderCtx) return null;

  for (const url of BG_MUSIC_URLS) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const arrayBuffer = await response.arrayBuffer();
      const buffer = await decodeAudio(decoderCtx, arrayBuffer);
      bgMusicBuffer = buffer;
      return buffer;
    } catch (error) {
      console.warn(`Failed to preload ${url}:`, error);
    }
  }
  return null;
}

// Pre-fetch and pre-decode immediately on page load so tap playback is instant
if (AudioCtx) {
  bgMusicBufferPromise = preloadBgMusic().finally(markAudioReady);
} else {
  markAudioReady();
}

function startBgMusicSource(buffer) {
  if (!buffer || !audioCtx || !masterGain || bgMusicSource) return;

  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = currentSpeed;
  source.connect(masterGain);
  source.start(0);
  bgMusicSource = source;
}

function startBgMusic() {
  try {
    if ("audioSession" in navigator) {
      navigator.audioSession.type = "playback";
    }
  } catch {
    // Ignore unsupported audioSession environments
  }

  // Create AudioContext synchronously inside the user tap so iOS unlocks it
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const needsResume = ctx.state === "suspended" || ctx.state === "interrupted";
  const resumePromise = needsResume
    ? ctx.resume().catch((error) => {
        console.log("Audio playback was blocked:", error);
      })
    : Promise.resolve();

  if (bgMusicBuffer && !needsResume) {
    startBgMusicSource(bgMusicBuffer);
    return;
  }

  // Schedule a 1-sample silent buffer synchronously to lock in iOS WebKit unlock
  // while resume or pre-decoding finishes
  const unlock = ctx.createBufferSource();
  unlock.buffer = ctx.createBuffer(1, 1, 22050);
  unlock.connect(ctx.destination);
  unlock.start(0);

  if (!bgMusicBufferPromise) {
    bgMusicBufferPromise = preloadBgMusic();
  }

  Promise.all([resumePromise, bgMusicBufferPromise]).then(([, buffer]) => {
    if (isMemeActive && buffer) {
      startBgMusicSource(buffer);
    }
  });
}

function resumeAudioIfNeeded() {
  if (
    isMemeActive &&
    audioCtx &&
    (audioCtx.state === "suspended" || audioCtx.state === "interrupted")
  ) {
    audioCtx.resume().catch(() => {});
  }
}

if (volumeSlider && volumeWrapper) {
  volumeSlider.value = currentVolume;
  // Paint the initial background fill
  volumeWrapper.style.setProperty("--vol-fill", `${currentVolume * 100}%`);
  if (volumeLabel) {
    volumeLabel.textContent = `Volume: ${Math.round(currentVolume * 100)}%`;
  }

  volumeSlider.addEventListener("input", (e) => {
    currentVolume = clampVolume(e.target.value);

    // Update the audio gain smoothly
    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(
        currentVolume,
        audioCtx.currentTime,
        0.015,
      );
    }

    // Update the visual gauge fill and label
    volumeWrapper.style.setProperty("--vol-fill", `${currentVolume * 100}%`);
    if (volumeLabel) {
      volumeLabel.textContent = `Volume: ${Math.round(currentVolume * 100)}%`;
    }

    // Save preference
    safeSetStorage("nyanVolume", currentVolume.toString());
  });
}

function applyAnimationSpeed() {
  if (window.starfield) {
    window.starfield.setSpeed(currentSpeed);
  }

  const animatedTargets = [
    stickerBobWrapper,
    sticker,
    ...(rainbowTrail ? rainbowTrail.children : []),
  ];
  for (const el of animatedTargets) {
    if (!el || typeof el.getAnimations !== "function") continue;
    try {
      for (const anim of el.getAnimations()) {
        anim.playbackRate = currentSpeed;
      }
    } catch {
      // Ignore WebKit InvalidStateError on unresolved animations
    }
  }
}

function applySpeed() {
  if (bgMusicSource && audioCtx) {
    bgMusicSource.playbackRate.setTargetAtTime(
      currentSpeed,
      audioCtx.currentTime,
      0.015,
    );
  }

  applyAnimationSpeed();

  if (speedSlider && speedWrapper) {
    const fillPercent =
      ((currentSpeed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED)) * 100;
    speedSlider.value = currentSpeed;
    speedWrapper.style.setProperty("--vol-fill", `${fillPercent}%`);
  }
  if (speedLabel) {
    speedLabel.textContent = `Speed: ${currentSpeed.toFixed(2).replace(/0$/, "")}x`;
  }
}

applySpeed();

if (speedSlider && speedWrapper) {
  speedSlider.addEventListener("input", (e) => {
    currentSpeed = clampSpeed(e.target.value);
    applySpeed();
    safeSetStorage("nyanSpeed", currentSpeed.toString());
  });
}

let wiggles = parseInt(safeGetStorage("nyanWiggles"), 10) || 0;
let spins = parseInt(safeGetStorage("nyanSpins"), 10) || 0;
let lastSyncedWiggles = wiggles;
let lastSyncedSpins = spins;

const API_URL = "https://api.kovu.dog/nyan.php";

let isMemeActive = false;
let nyanStartTime = 0;
let lastApiSyncElapsed = 0;
let lastApiSyncTime = 0;
let syncInFlightPromise = null;
let persistenceInterval = null;
let statsFetchController = null;
let usernameDebounceTimer = null;
let isSwitchingUsername = false;
let queuedUsername = null;
let isMenuOpen = false;
let lastRenderedElapsedTenths = -1;
let lastRenderedTotalTenths = -1;
let lastRenderedHighTenths = -1;

let menuSyncInterval = null;

let username = safeGetStorage("nyanUsername") || "";
if (usernameInput) usernameInput.value = username;

let highScore = parseFloat(safeGetStorage("nyanHighScore")) || 0;
let baseTotalScore = parseFloat(safeGetStorage("nyanTotalScore")) || 0;

function saveLocalUserStats(currentTotal) {
  safeSetStorage("nyanHighScore", highScore.toString());
  safeSetStorage("nyanTotalScore", currentTotal.toString());
  safeSetStorage("nyanWiggles", wiggles.toString());
  safeSetStorage("nyanSpins", spins.toString());
}

function renderUserStats(currentTotal) {
  if (userHighScoreEl)
    userHighScoreEl.textContent = formatCompactTime(highScore);
  if (userTotalScoreEl)
    userTotalScoreEl.textContent = formatCompactTime(currentTotal);
  if (userWigglesEl) userWigglesEl.textContent = formatCompactCount(wiggles);
  if (userSpinsEl) userSpinsEl.textContent = formatCompactCount(spins);
  lastRenderedHighTenths = Math.round(highScore * 10);
  lastRenderedTotalTenths = Math.round(currentTotal * 10);
}

renderUserStats(baseTotalScore);

fetchGlobalStats();

async function commitUsernameChange(rawUsername) {
  if (isSwitchingUsername) {
    queuedUsername = rawUsername;
    return;
  }

  const nextUsername = rawUsername.trim();
  if (nextUsername === username) return;

  const previousUsername = username;
  const switchingNamedUser = previousUsername !== "";

  isSwitchingUsername = true;
  try {
    if (isMemeActive && switchingNamedUser) {
      if (syncInFlightPromise) await syncInFlightPromise;

      const now = performance.now();
      const elapsed = (now - nyanStartTime) / 1000;
      lastApiSyncTime = now;
      await updateGlobalStats(highScore, elapsed, previousUsername);
      lastApiSyncElapsed = elapsed;
    }

    username = nextUsername;
    safeSetStorage("nyanUsername", username);

    if (switchingNamedUser) {
      const elapsed = isMemeActive
        ? (performance.now() - nyanStartTime) / 1000
        : 0;
      highScore = 0;
      baseTotalScore = -elapsed;
      wiggles = 0;
      spins = 0;
      lastSyncedWiggles = 0;
      lastSyncedSpins = 0;
      if (isMemeActive) lastApiSyncElapsed = elapsed;

      saveLocalUserStats(0);
      renderUserStats(0);
    }

    await fetchGlobalStats({ replaceUserStats: switchingNamedUser });
  } finally {
    isSwitchingUsername = false;
    if (queuedUsername !== null) {
      const pending = queuedUsername;
      queuedUsername = null;
      commitUsernameChange(pending);
    }
  }
}

if (usernameInput) {
  usernameInput.addEventListener("input", (e) => {
    clearTimeout(usernameDebounceTimer);
    const value = e.target.value;
    usernameDebounceTimer = setTimeout(() => {
      commitUsernameChange(value);
    }, 400);
  });

  usernameInput.addEventListener("change", (e) => {
    clearTimeout(usernameDebounceTimer);
    commitUsernameChange(e.target.value);
  });
}

async function fetchGlobalStats({ replaceUserStats = false } = {}) {
  const requestedUsername = username;

  if (statsFetchController) {
    statsFetchController.abort();
  }
  const controller = new AbortController();
  statsFetchController = controller;

  try {
    const url = requestedUsername
      ? `${API_URL}?username=${encodeURIComponent(requestedUsername)}`
      : API_URL;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return;
    const data = await response.json();

    if (statsFetchController !== controller) return;

    if (globalHighScoreEl && data.global_best !== undefined) {
      globalHighScoreEl.textContent = formatCompactTime(data.global_best);
    }
    if (globalTotalScoreEl && data.global_total !== undefined) {
      globalTotalScoreEl.textContent = formatCompactTime(data.global_total);
    }

    if (globalWigglesEl && data.global_wiggles !== undefined)
      globalWigglesEl.textContent = formatCompactCount(data.global_wiggles);
    if (globalSpinsEl && data.global_spins !== undefined)
      globalSpinsEl.textContent = formatCompactCount(data.global_spins);

    if (requestedUsername !== "" && requestedUsername === username) {
      const serverBest = Number(data.user_best) || 0;
      const serverTotal = Number(data.user_total) || 0;
      const serverWiggles = Number(data.user_wiggles) || 0;
      const serverSpins = Number(data.user_spins) || 0;

      if (replaceUserStats) {
        const unsyncedWiggles = Math.max(0, wiggles - lastSyncedWiggles);
        const unsyncedSpins = Math.max(0, spins - lastSyncedSpins);

        highScore = serverBest;
        wiggles = serverWiggles + unsyncedWiggles;
        spins = serverSpins + unsyncedSpins;
        lastSyncedWiggles = serverWiggles;
        lastSyncedSpins = serverSpins;

        if (isMemeActive) {
          const elapsed = (performance.now() - nyanStartTime) / 1000;
          baseTotalScore = serverTotal - lastApiSyncElapsed;
          const currentTotal = baseTotalScore + elapsed;
          saveLocalUserStats(currentTotal);
          renderUserStats(currentTotal);
        } else {
          baseTotalScore = serverTotal;
          saveLocalUserStats(baseTotalScore);
          renderUserStats(baseTotalScore);
        }
      } else {
        highScore = Math.max(highScore, serverBest);

        if (!isMemeActive) {
          baseTotalScore = Math.max(baseTotalScore, serverTotal);
          wiggles = Math.max(wiggles, serverWiggles);
          spins = Math.max(spins, serverSpins);

          lastSyncedWiggles = wiggles;
          lastSyncedSpins = spins;

          saveLocalUserStats(baseTotalScore);
          renderUserStats(baseTotalScore);
        } else {
          const elapsed = (performance.now() - nyanStartTime) / 1000;
          const unsyncedElapsed = Math.max(0, elapsed - lastApiSyncElapsed);
          const unsyncedWiggles = Math.max(0, wiggles - lastSyncedWiggles);
          const unsyncedSpins = Math.max(0, spins - lastSyncedSpins);

          const currentTotal = Math.max(
            baseTotalScore + elapsed,
            serverTotal + unsyncedElapsed,
          );
          baseTotalScore = currentTotal - elapsed;

          wiggles = Math.max(wiggles, serverWiggles + unsyncedWiggles);
          spins = Math.max(spins, serverSpins + unsyncedSpins);
          lastSyncedWiggles = wiggles - unsyncedWiggles;
          lastSyncedSpins = spins - unsyncedSpins;

          renderUserStats(currentTotal);
        }
      }
    }
  } catch (error) {
    if (error.name === "AbortError") return;
    console.error("Failed to fetch stats:", error);
  } finally {
    if (statsFetchController === controller) {
      statsFetchController = null;
    }
  }
}

async function updateGlobalStats(
  currentHighScore,
  currentElapsed,
  targetUsername = username,
  { keepalive = false } = {},
) {
  if (syncInFlightPromise) return syncInFlightPromise;

  const addedTime = Math.max(0, currentElapsed - lastApiSyncElapsed);
  const addedWiggles = Math.max(0, wiggles - lastSyncedWiggles);
  const addedSpins = Math.max(0, spins - lastSyncedSpins);

  if (addedTime <= 0 && addedWiggles <= 0 && addedSpins <= 0) return;

  syncInFlightPromise = (async () => {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: keepalive,
        body: JSON.stringify({
          username: targetUsername,
          best: currentHighScore,
          addedTime: addedTime,
          addedWiggles: addedWiggles,
          addedSpins: addedSpins,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      // Lock in synced state only after the server confirms success
      lastApiSyncElapsed += addedTime;
      lastSyncedWiggles += addedWiggles;
      lastSyncedSpins += addedSpins;
    } catch (error) {
      console.error("Failed to update stats:", error);
    } finally {
      syncInFlightPromise = null;
    }
  })();

  return syncInFlightPromise;
}

function syncProgress() {
  if (!isMemeActive || isSwitchingUsername) return;

  const now = performance.now();
  const elapsed = (now - nyanStartTime) / 1000;

  if (elapsed > highScore) {
    highScore = elapsed;
  }

  const currentTotal = baseTotalScore + elapsed;
  safeSetStorage("nyanHighScore", highScore.toString());
  safeSetStorage("nyanTotalScore", currentTotal.toString());

  if (now - lastApiSyncTime >= 5000) {
    lastApiSyncTime = now;
    updateGlobalStats(highScore, elapsed);
  }
}

function flushProgress() {
  if (!isMemeActive || isSwitchingUsername) return;

  const now = performance.now();
  const elapsed = (now - nyanStartTime) / 1000;

  if (elapsed > highScore) {
    highScore = elapsed;
  }

  const currentTotal = baseTotalScore + elapsed;
  saveLocalUserStats(currentTotal);

  lastApiSyncTime = now;
  updateGlobalStats(highScore, elapsed, username, { keepalive: true });
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    flushProgress();
  } else {
    resumeAudioIfNeeded();
  }
});

window.addEventListener("pagehide", () => {
  flushProgress();
  if (audioCtx && audioCtx.state === "running") {
    audioCtx.suspend().catch(() => {});
  }
});

window.addEventListener("pageshow", (e) => {
  if (e.persisted) {
    resumeAudioIfNeeded();
  }
});

function updateCounter() {
  const now = performance.now();
  const elapsed = (now - nyanStartTime) / 1000;
  const elapsedTenths = Math.round(elapsed * 10);

  if (elapsedTenths !== lastRenderedElapsedTenths) {
    lastRenderedElapsedTenths = elapsedTenths;
    counterEl.textContent = formatTime(elapsed);
  }

  if (!isSwitchingUsername) {
    if (elapsed > highScore) {
      highScore = elapsed;
    }

    if (isMenuOpen) {
      const highTenths = Math.round(highScore * 10);
      if (highTenths !== lastRenderedHighTenths) {
        lastRenderedHighTenths = highTenths;
        if (userHighScoreEl)
          userHighScoreEl.textContent = formatCompactTime(highScore);
      }

      const currentTotal = baseTotalScore + elapsed;
      const totalTenths = Math.round(currentTotal * 10);
      if (totalTenths !== lastRenderedTotalTenths) {
        lastRenderedTotalTenths = totalTenths;
        if (userTotalScoreEl)
          userTotalScoreEl.textContent = formatCompactTime(currentTotal);
      }
    }
  }

  requestAnimationFrame(updateCounter);
}

const SLICE_WIDTH = 25;
const TAPER_COUNT = 5;
const UNDULATE_PERIOD = 0.8;
const SLICE_PHASE_STEPS = 16; // 0.8s / 0.05s

function syncRainbowSlices() {
  if (!rainbowTrail) return;

  const needed = Math.max(
    TAPER_COUNT,
    Math.ceil(window.innerWidth / 2 / SLICE_WIDTH) + 2,
  );
  const current = rainbowTrail.childElementCount;

  if (current < needed) {
    const refSlice = rainbowTrail.firstElementChild;
    const refAnim =
      refSlice && typeof refSlice.getAnimations === "function"
        ? refSlice.getAnimations()[0]
        : null;
    const refTime = refAnim ? refAnim.currentTime : null;

    const fragment = document.createDocumentFragment();
    const newSlices = [];
    for (let i = current; i < needed; i++) {
      const slice = document.createElement("div");
      slice.className = "rainbow-slice";

      const delay = (i % SLICE_PHASE_STEPS) * 0.05 - UNDULATE_PERIOD;
      slice.style.animationDelay = `${delay.toFixed(2)}s`;

      if (i < TAPER_COUNT) {
        const heightPercentage = Math.max(5, (i / TAPER_COUNT) * 100);
        slice.style.height = `${heightPercentage}%`;
      } else {
        slice.style.height = "100%";
      }

      newSlices.push(slice);
      fragment.appendChild(slice);
    }
    rainbowTrail.appendChild(fragment);

    // Lock newly appended slices to the exact timeline of existing slices
    for (const slice of newSlices) {
      if (typeof slice.getAnimations !== "function") continue;
      try {
        for (const anim of slice.getAnimations()) {
          anim.playbackRate = currentSpeed;
          if (refTime !== null && current > 0) {
            anim.currentTime = refTime;
          }
        }
      } catch {
        // Ignore WebKit InvalidStateError on unresolved animations
      }
    }
  } else if (current > needed) {
    for (let i = current; i > needed; i--) {
      rainbowTrail.lastElementChild.remove();
    }
  }
}

function handleViewportChange() {
  window.scrollTo(0, 0);
  syncRainbowSlices();
}

syncRainbowSlices();
window.addEventListener("resize", syncRainbowSlices);
window.addEventListener("orientationchange", () => {
  setTimeout(handleViewportChange, 100);
});
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", handleViewportChange);
}

sticker.addEventListener("click", () => {
  if (!isMemeActive) {
    if (!isAudioReady) return;
    isMemeActive = true;
    try {
      startBgMusic();
    } catch (error) {
      console.error("Failed to start audio:", error);
    }

    rainbowTrail.classList.add("active");
    starContainer.classList.add("active");

    stickerBobWrapper.classList.add("playing");
    sticker.classList.add("playing");

    startContainer.style.display = "none";
    counterContainer.style.display = "block";

    nyanStartTime = performance.now();
    lastApiSyncElapsed = 0;
    lastApiSyncTime = nyanStartTime;
    if (persistenceInterval) clearInterval(persistenceInterval);
    persistenceInterval = setInterval(syncProgress, 1000);
    requestAnimationFrame(updateCounter);

    syncRainbowSlices();
    applyAnimationSpeed();
  } else {
    resumeAudioIfNeeded();

    if (
      sticker.classList.contains("extra-seesaw") ||
      sticker.classList.contains("spin") ||
      sticker.classList.contains("spin-ccw") ||
      sticker.classList.contains("warp-boost")
    ) {
      return;
    }

    const isRareSpin = Math.random() < 0.25;
    let animationClass = "extra-seesaw";

    if (isRareSpin) {
      animationClass = Math.random() < 0.5 ? "spin" : "spin-ccw";

      // Increase spins and save
      spins++;
      if (userSpinsEl) userSpinsEl.textContent = formatCompactCount(spins);
      safeSetStorage("nyanSpins", spins.toString());
    } else {
      animationClass = "extra-seesaw";

      // Increase wiggles and save
      wiggles++;
      if (userWigglesEl)
        userWigglesEl.textContent = formatCompactCount(wiggles);
      safeSetStorage("nyanWiggles", wiggles.toString());
    }

    sticker.classList.add(animationClass);

    sticker.addEventListener("animationend", function handler() {
      sticker.classList.remove(animationClass);
      sticker.removeEventListener("animationend", handler);
    });
  }
});

async function toggleMenu() {
  if (!sideMenu || !menuOverlay) return;
  const isOpen = sideMenu.classList.contains("open");

  if (isOpen) {
    isMenuOpen = false;
    sideMenu.classList.remove("open");
    sideMenu.inert = true;
    menuOverlay.classList.remove("visible");

    if (menuSyncInterval) {
      clearInterval(menuSyncInterval);
      menuSyncInterval = null;
    }
  } else {
    isMenuOpen = true;
    sideMenu.inert = false;
    sideMenu.classList.add("open");
    menuOverlay.classList.add("visible");

    if (!isSwitchingUsername) {
      const currentTotal = isMemeActive
        ? baseTotalScore + (performance.now() - nyanStartTime) / 1000
        : baseTotalScore;
      renderUserStats(currentTotal);
    }

    if (menuSyncInterval) clearInterval(menuSyncInterval);
    menuSyncInterval = setInterval(() => {
      if (!isSwitchingUsername) fetchGlobalStats();
    }, 5000);

    if (isMemeActive && !isSwitchingUsername) {
      if (syncInFlightPromise) await syncInFlightPromise;

      const now = performance.now();
      const elapsed = (now - nyanStartTime) / 1000;
      lastApiSyncTime = now;
      await updateGlobalStats(highScore, elapsed);
    }

    if (sideMenu.classList.contains("open") && !isSwitchingUsername) {
      fetchGlobalStats();
    }
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sideMenu && sideMenu.classList.contains("open")) {
    toggleMenu();
  }
});

function makeStripes(bands) {
  let cursor = 0;
  const stops = bands.map((band) => {
    const [color, weight] = Array.isArray(band)
      ? band
      : [band, 100 / bands.length];
    const start = cursor;
    cursor += weight;
    return `${color} ${start.toFixed(2)}%, ${color} ${Math.min(100, cursor).toFixed(2)}%`;
  });
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

const THEMES = [
  {
    id: "classic",
    label: "Classic",
    bg: "#003366",
    starColor: "#ffffff",
    trail: null,
    trailFilter: "none",
    className: null,
  },
  {
    id: "synthwave",
    label: "Synthwave",
    bg: "#240046",
    starColor: "#ff70d9",
    trail: null,
    trailFilter: "saturate(1.3) hue-rotate(-25deg)",
    className: null,
  },
  {
    id: "gameboy",
    label: "Game Boy",
    bg: "#0f380f",
    starColor: "#9bbc0f",
    trail: null,
    trailFilter: "grayscale(1) sepia(1) hue-rotate(48deg) saturate(2.5)",
    className: null,
  },
  {
    id: "space",
    label: "Deep Space",
    bg: "#050510",
    starColor: "#c8e4ff",
    trail: null,
    trailFilter: "brightness(1.1) saturate(1.15)",
    className: null,
  },
  {
    id: "disco",
    label: "Disco",
    bg: "#3d0066",
    starColor: "#ffffff",
    trail: null,
    trailFilter: "saturate(1.2)",
    className: "theme-disco",
  },
  {
    id: "aurora",
    label: "Aurora",
    bg: "#041824",
    starColor: "#d8f8ff",
    trail: makeStripes([
      "#6c3ce9",
      "#3b6ef6",
      "#00c2ff",
      "#2df5b0",
      "#00c96b",
      "#0b7a75",
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "sunset",
    label: "Sunset",
    bg: "#2b0f2f",
    starColor: "#ffe5a3",
    trail: makeStripes([
      "#7a1c6f",
      "#d92b6b",
      "#ff5e5b",
      "#ff9a3c",
      "#ffd166",
      "#fff3b0",
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "pastel",
    label: "Pastel",
    bg: "#2a2245",
    starColor: "#fff7e6",
    trail: makeStripes([
      "#ffadad",
      "#ffd6a5",
      "#fdffb6",
      "#caffbf",
      "#9bf6ff",
      "#bdb2ff",
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "noir",
    label: "Noir",
    bg: "#141414",
    starColor: "#e0e0e0",
    trail: makeStripes([
      "#ffffff",
      "#cccccc",
      "#999999",
      "#666666",
      "#3d3d3d",
      "#1f1f1f",
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    bg: "#08101c",
    starColor: "#00f5ff",
    trail: makeStripes([
      "#ff007f",
      "#d600ff",
      "#7b2cbf",
      "#0066ff",
      "#00f5ff",
      "#fcee09",
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "lesbian",
    label: "Lesbian",
    bg: "#260c1a",
    starColor: "#ffe8f0",
    trail: makeStripes(["#d52d00", "#ff9a56", "#ffffff", "#d362a4", "#a30262"]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "gay",
    label: "Gay",
    bg: "#081c24",
    starColor: "#e0fff7",
    trail: makeStripes(["#078d70", "#98e8c1", "#ffffff", "#7bade2", "#3d1a78"]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "bisexual",
    label: "Bisexual",
    bg: "#180b29",
    starColor: "#f2d6ff",
    trail: makeStripes([
      ["#d60270", 40],
      ["#9b4f96", 20],
      ["#0038a8", 40],
    ]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "trans",
    label: "Trans",
    bg: "#141e30",
    starColor: "#ffffff",
    trail: makeStripes(["#5bcefa", "#f5a9b8", "#ffffff", "#f5a9b8", "#5bcefa"]),
    trailFilter: "none",
    className: null,
  },
  {
    id: "nonbinary",
    label: "Nonbinary",
    bg: "#1b1026",
    starColor: "#fff6b3",
    trail: makeStripes(["#fcf434", "#ffffff", "#9c59d1", "#2c2c2c"]),
    trailFilter: "none",
    className: null,
  },
];

const THEME_CLASSES = THEMES.map((t) => t.className).filter(Boolean);

const savedThemeId = safeGetStorage("nyanTheme");
let currentThemeIndex = Math.max(
  0,
  THEMES.findIndex((t) => t.id === savedThemeId),
);

function applyTheme() {
  const theme = THEMES[currentThemeIndex];
  for (const cls of THEME_CLASSES) {
    document.documentElement.classList.toggle(cls, cls === theme.className);
  }
  document.documentElement.style.setProperty("--theme-bg", theme.bg);
  if (theme.trail) {
    document.documentElement.style.setProperty("--theme-trail", theme.trail);
  } else {
    document.documentElement.style.removeProperty("--theme-trail");
  }

  if (window.starfield) {
    window.starfield.setColor(theme.starColor);
  }
  if (rainbowTrail) {
    rainbowTrail.style.filter = theme.trailFilter;
  }
  if (themeBtn) {
    themeBtn.textContent = `Theme: ${theme.label}`;
  }
}

applyTheme();

if (themeBtn) {
  themeBtn.addEventListener("click", () => {
    currentThemeIndex = (currentThemeIndex + 1) % THEMES.length;
    applyTheme();
    safeSetStorage("nyanTheme", THEMES[currentThemeIndex].id);
  });
}

if (versionBtn) {
  versionBtn.addEventListener("click", () => {
    if (!isMemeActive) return;
    if (sticker && sticker.classList.contains("warp-boost")) return;

    if (window.starfield) {
      window.starfield.triggerWarp(3000);
    }

    if (sticker) {
      sticker.classList.remove("extra-seesaw", "spin", "spin-ccw");
      sticker.classList.add("warp-boost");
      sticker.addEventListener(
        "animationend",
        () => {
          sticker.classList.remove("warp-boost");
        },
        { once: true },
      );
    }
  });
}
