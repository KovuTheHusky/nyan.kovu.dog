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
const bgMusic = document.getElementById("bg-music");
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
const sideMenu = document.getElementById("side-menu");
const menuOverlay = document.getElementById("menu-overlay");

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

// Load saved volume or default to 50%
let currentVolume = clampVolume(safeGetStorage("nyanVolume"));
if (bgMusic) bgMusic.volume = currentVolume;

if (volumeSlider && volumeWrapper) {
  volumeSlider.value = currentVolume;
  // Paint the initial background fill
  volumeWrapper.style.setProperty("--vol-fill", `${currentVolume * 100}%`);

  volumeSlider.addEventListener("input", (e) => {
    currentVolume = clampVolume(e.target.value);

    // Update the audio
    if (bgMusic) bgMusic.volume = currentVolume;

    // Update the visual gauge fill
    volumeWrapper.style.setProperty("--vol-fill", `${currentVolume * 100}%`);

    // Save preference
    safeSetStorage("nyanVolume", currentVolume.toString());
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
  }
});

window.addEventListener("pagehide", flushProgress);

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

function syncRainbowSlices() {
  if (!rainbowTrail) return;

  const needed = Math.max(
    TAPER_COUNT,
    Math.ceil(window.innerWidth / 2 / SLICE_WIDTH) + 2,
  );
  const current = rainbowTrail.childElementCount;

  if (current < needed) {
    const fragment = document.createDocumentFragment();
    for (let i = current; i < needed; i++) {
      const slice = document.createElement("div");
      slice.className = "rainbow-slice";

      const delay = ((i * 0.05) % UNDULATE_PERIOD) - UNDULATE_PERIOD;
      slice.style.animationDelay = `${delay.toFixed(2)}s`;

      if (i < TAPER_COUNT) {
        const heightPercentage = Math.max(5, (i / TAPER_COUNT) * 100);
        slice.style.height = `${heightPercentage}%`;
      } else {
        slice.style.height = "100%";
      }

      fragment.appendChild(slice);
    }
    rainbowTrail.appendChild(fragment);
  } else if (current > needed) {
    for (let i = current; i > needed; i--) {
      rainbowTrail.lastElementChild.remove();
    }
  }
}

syncRainbowSlices();
window.addEventListener("resize", syncRainbowSlices);

sticker.addEventListener("click", () => {
  if (!isMemeActive) {
    bgMusic.volume = currentVolume;
    bgMusic.play().catch((error) => {
      console.log("Audio playback was blocked:", error);
    });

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

    isMemeActive = true;
  } else {
    if (
      sticker.classList.contains("extra-seesaw") ||
      sticker.classList.contains("spin") ||
      sticker.classList.contains("spin-ccw")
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
