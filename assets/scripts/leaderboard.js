const fullTimeFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const fullCountFormatter = new Intl.NumberFormat("en-US");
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
  return compactTimeFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};
const formatFullTime = (num) => {
  const parsed = parseFloat(num);
  return fullTimeFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};
const formatCount = (num) => {
  const parsed = parseInt(num, 10);
  return compactCountFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};
const formatFullCount = (num) => {
  const parsed = parseInt(num, 10);
  return fullCountFormatter.format(Number.isFinite(parsed) ? parsed : 0);
};

const API_URL = "https://api.kovu.dog/nyan.php?dump";
const leaderboardContent = document.getElementById("leaderboard-content");

const sortBestBtn = document.getElementById("sort-best");
const sortTotalBtn = document.getElementById("sort-total");
const sortWigglesBtn = document.getElementById("sort-wiggles");
const sortSpinsBtn = document.getElementById("sort-spins");

let allUsers = [];
let currentSort = "total_time"; // Defaults to total time
let lastServerTime = 0;
let hasLoadedOnce = false;
let isFetching = false;
let pollInterval = null;
const rowPool = [];

function createLeaderboardRow() {
  const row = document.createElement("div");
  row.className = "lb-row";

  const rankEl = document.createElement("div");
  rankEl.className = "lb-rank";

  const nameEl = document.createElement("div");
  nameEl.className = "lb-name";
  const nameText = document.createTextNode("");
  nameEl.appendChild(nameText);

  const onlineDot = document.createElement("span");
  onlineDot.className = "online-dot";
  onlineDot.title = "Online Now";

  const totalEl = document.createElement("div");
  totalEl.className = "lb-total";

  const bestEl = document.createElement("div");
  bestEl.className = "lb-best";

  const wigglesEl = document.createElement("div");
  wigglesEl.className = "lb-wiggles";

  const spinsEl = document.createElement("div");
  spinsEl.className = "lb-spins";

  row.append(rankEl, nameEl, totalEl, bestEl, wigglesEl, spinsEl);

  return {
    row,
    rankEl,
    nameEl,
    nameText,
    onlineDot,
    totalEl,
    bestEl,
    wigglesEl,
    spinsEl,
    rank: null,
    username: null,
    isOnline: false,
    total: null,
    totalFull: null,
    best: null,
    bestFull: null,
    wiggles: null,
    wigglesFull: null,
    spins: null,
    spinsFull: null,
  };
}

// 1. Render the Leaderboard
function renderLeaderboard() {
  // Update UI headers
  sortBestBtn.classList.toggle("active-sort", currentSort === "best_time");
  sortTotalBtn.classList.toggle(
    "active-sort",
    currentSort !== "best_time" &&
      currentSort !== "wiggles" &&
      currentSort !== "spins",
  );
  sortWigglesBtn.classList.toggle("active-sort", currentSort === "wiggles");
  sortSpinsBtn.classList.toggle("active-sort", currentSort === "spins");

  if (allUsers.length === 0) {
    rowPool.length = 0;
    leaderboardContent.textContent = "";
    const emptyEl = document.createElement("div");
    emptyEl.style.textAlign = "center";
    emptyEl.style.padding = "40px";
    emptyEl.textContent = "No scores yet!";
    leaderboardContent.appendChild(emptyEl);
    return;
  }

  // Sort the array based on the active criteria
  allUsers.sort(
    (a, b) => (Number(b[currentSort]) || 0) - (Number(a[currentSort]) || 0),
  );

  // Clear initial loading/error/empty placeholder before inserting rows
  if (rowPool.length === 0) {
    leaderboardContent.textContent = "";
  }

  // Remove excess rows if user count shrank
  while (rowPool.length > allUsers.length) {
    rowPool.pop().row.remove();
  }

  // Create any newly needed rows in a single batch
  let fragment = null;
  if (allUsers.length > rowPool.length) {
    fragment = document.createDocumentFragment();
    while (rowPool.length < allUsers.length) {
      const entry = createLeaderboardRow();
      rowPool.push(entry);
      fragment.appendChild(entry.row);
    }
  }

  // Update rows in place so unchanged cells and animations stay intact
  allUsers.forEach((user, index) => {
    const entry = rowPool[index];
    const username = String(user.username ?? "");

    let rankStr = `${index + 1}`;
    if (index === 0) rankStr = "🥇";
    if (index === 1) rankStr = "🥈";
    if (index === 2) rankStr = "🥉";

    const lastSeen = Number(user.last_seen) || 0;
    const isOnline =
      lastServerTime > 0 && lastSeen > 0 && lastServerTime - lastSeen <= 60;

    const totalStr = formatTime(user.total_time);
    const totalFull = formatFullTime(user.total_time);
    const bestStr = formatTime(user.best_time);
    const bestFull = formatFullTime(user.best_time);
    const wigglesStr = formatCount(user.wiggles || 0);
    const wigglesFull = formatFullCount(user.wiggles || 0);
    const spinsStr = formatCount(user.spins || 0);
    const spinsFull = formatFullCount(user.spins || 0);

    if (entry.rank !== rankStr) {
      entry.rank = rankStr;
      entry.rankEl.textContent = rankStr;
    }

    if (entry.username !== username) {
      entry.username = username;
      entry.nameText.nodeValue = username;
      entry.nameEl.title = username;
    }

    if (entry.isOnline !== isOnline) {
      entry.isOnline = isOnline;
      if (isOnline) {
        entry.nameEl.appendChild(entry.onlineDot);
      } else {
        entry.onlineDot.remove();
      }
    }

    if (entry.total !== totalStr) {
      entry.total = totalStr;
      entry.totalEl.textContent = totalStr;
    }
    if (entry.totalFull !== totalFull) {
      entry.totalFull = totalFull;
      entry.totalEl.title = totalFull;
    }

    if (entry.best !== bestStr) {
      entry.best = bestStr;
      entry.bestEl.textContent = bestStr;
    }
    if (entry.bestFull !== bestFull) {
      entry.bestFull = bestFull;
      entry.bestEl.title = bestFull;
    }

    if (entry.wiggles !== wigglesStr) {
      entry.wiggles = wigglesStr;
      entry.wigglesEl.textContent = wigglesStr;
    }
    if (entry.wigglesFull !== wigglesFull) {
      entry.wigglesFull = wigglesFull;
      entry.wigglesEl.title = wigglesFull;
    }

    if (entry.spins !== spinsStr) {
      entry.spins = spinsStr;
      entry.spinsEl.textContent = spinsStr;
    }
    if (entry.spinsFull !== spinsFull) {
      entry.spinsFull = spinsFull;
      entry.spinsEl.title = spinsFull;
    }
  });

  if (fragment) {
    leaderboardContent.appendChild(fragment);
  }
}

// 2. Fetch Data from API
async function fetchLeaderboard() {
  if (isFetching || (document.hidden && hasLoadedOnce)) return;
  isFetching = true;

  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error("Network response was not ok");
    const data = await response.json();

    allUsers = data.users || [];
    lastServerTime = Number(data.server_time) || 0; // Capture the server's clock
    hasLoadedOnce = true;

    renderLeaderboard();
  } catch (error) {
    console.error("Failed to load leaderboard:", error);
    if (!hasLoadedOnce) {
      rowPool.length = 0;
      leaderboardContent.textContent = "";
      const errorEl = document.createElement("div");
      errorEl.style.textAlign = "center";
      errorEl.style.padding = "40px";
      errorEl.style.color = "#f44336";
      errorEl.textContent = "Failed to load leaderboard. Retrying...";
      leaderboardContent.appendChild(errorEl);
    }
  } finally {
    isFetching = false;
  }
}

function startPolling() {
  if (pollInterval === null) {
    pollInterval = setInterval(fetchLeaderboard, 5000);
  }
}

function stopPolling() {
  if (pollInterval !== null) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopPolling();
  } else {
    fetchLeaderboard();
    startPolling();
  }
});

// 3. Event Listeners for Sorting
sortBestBtn.addEventListener("click", () => {
  if (currentSort !== "best_time") {
    currentSort = "best_time";
    renderLeaderboard();
  }
});

sortTotalBtn.addEventListener("click", () => {
  if (currentSort !== "total_time") {
    currentSort = "total_time";
    renderLeaderboard();
  }
});

sortWigglesBtn.addEventListener("click", () => {
  if (currentSort !== "wiggles") {
    currentSort = "wiggles";
    renderLeaderboard();
  }
});

sortSpinsBtn.addEventListener("click", () => {
  if (currentSort !== "spins") {
    currentSort = "spins";
    renderLeaderboard();
  }
});

// Kick off the initial fetch immediately and poll while visible
fetchLeaderboard();
if (!document.hidden) {
  startPolling();
}
