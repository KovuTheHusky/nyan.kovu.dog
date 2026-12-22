const formatTime = (num) => {
  const parsed = parseFloat(num);
  return (Number.isFinite(parsed) ? parsed : 0).toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
};
const formatCount = (num) => {
  const parsed = parseInt(num, 10);
  return (Number.isFinite(parsed) ? parsed : 0).toLocaleString("en-US");
};

const API_URL = "https://api.kovu.dog/nyan.php?dump";
const leaderboardContent = document.getElementById("leaderboard-content");
const starContainer = document.getElementById("star-container");

const sortBestBtn = document.getElementById("sort-best");
const sortTotalBtn = document.getElementById("sort-total");
const sortWigglesBtn = document.getElementById("sort-wiggles");
const sortSpinsBtn = document.getElementById("sort-spins");

let allUsers = [];
let currentSort = "total_time"; // Defaults to total time
let lastServerTime = 0;
let hasLoadedOnce = false;

// 1. Generate the Starfield
const starCount = 40;
for (let i = 0; i < starCount; i++) {
  const star = document.createElement("div");
  star.className = "star";
  const layer = Math.floor(Math.random() * 3);
  let scale, duration;
  if (layer === 0) {
    scale = 0.5;
    duration = 5;
  } else if (layer === 1) {
    scale = 1;
    duration = 3.5;
  } else {
    scale = 1.5;
    duration = 2;
  }

  star.style.transform = `scale(${scale})`;
  star.style.top = `${Math.random() * 100}vh`;
  star.style.animationDuration = `${duration}s, 0.8s`;
  const delay = -(Math.random() * 5);
  star.style.animationDelay = `${delay}s, ${delay}s`;
  starContainer.appendChild(star);
}

// 2. Render the Leaderboard
function renderLeaderboard() {
  // NEW: Save the user's exact scroll position before we wipe the table
  const wrapper = document.getElementById("leaderboard-wrapper");
  const previousScroll = wrapper.scrollTop;

  leaderboardContent.innerHTML = "";

  if (allUsers.length === 0) {
    leaderboardContent.innerHTML =
      "<div style='text-align: center; padding: 40px;'>No scores yet!</div>";
    return;
  }

  // Sort the array based on the active criteria
  allUsers.sort(
    (a, b) => (Number(b[currentSort]) || 0) - (Number(a[currentSort]) || 0),
  );

  // Update UI headers
  sortBestBtn.classList.remove("active-sort");
  sortTotalBtn.classList.remove("active-sort");
  sortWigglesBtn.classList.remove("active-sort");
  sortSpinsBtn.classList.remove("active-sort");

  if (currentSort === "best_time") sortBestBtn.classList.add("active-sort");
  else if (currentSort === "wiggles")
    sortWigglesBtn.classList.add("active-sort");
  else if (currentSort === "spins") sortSpinsBtn.classList.add("active-sort");
  else sortTotalBtn.classList.add("active-sort");

  // Build the rows
  const fragment = document.createDocumentFragment();
  allUsers.forEach((user, index) => {
    const username = String(user.username ?? "");

    let rankStr = `${index + 1}`;
    if (index === 0) rankStr = "🥇";
    if (index === 1) rankStr = "🥈";
    if (index === 2) rankStr = "🥉";

    // Calculate online status (within the last 60 seconds)
    const lastSeen = Number(user.last_seen) || 0;
    const isOnline =
      lastServerTime > 0 && lastSeen > 0 && lastServerTime - lastSeen <= 60;

    const row = document.createElement("div");
    row.className = "lb-row";

    const rankEl = document.createElement("div");
    rankEl.className = "lb-rank";
    rankEl.textContent = rankStr;

    const nameEl = document.createElement("div");
    nameEl.className = "lb-name";
    nameEl.title = username;
    nameEl.textContent = username;
    if (isOnline) {
      const onlineDot = document.createElement("span");
      onlineDot.className = "online-dot";
      onlineDot.title = "Online Now";
      nameEl.appendChild(onlineDot);
    }

    const totalEl = document.createElement("div");
    totalEl.className = "lb-total";
    totalEl.textContent = formatTime(user.total_time);

    const bestEl = document.createElement("div");
    bestEl.className = "lb-best";
    bestEl.textContent = formatTime(user.best_time);

    const wigglesEl = document.createElement("div");
    wigglesEl.className = "lb-wiggles";
    wigglesEl.textContent = formatCount(user.wiggles || 0);

    const spinsEl = document.createElement("div");
    spinsEl.className = "lb-spins";
    spinsEl.textContent = formatCount(user.spins || 0);

    row.append(rankEl, nameEl, totalEl, bestEl, wigglesEl, spinsEl);
    fragment.appendChild(row);
  });

  leaderboardContent.appendChild(fragment);

  wrapper.scrollTop = previousScroll;
}

// 3. Fetch Data from API
async function fetchLeaderboard() {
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
      leaderboardContent.textContent = "";
      const errorEl = document.createElement("div");
      errorEl.style.textAlign = "center";
      errorEl.style.padding = "40px";
      errorEl.style.color = "#f44336";
      errorEl.textContent = "Failed to load leaderboard. Retrying...";
      leaderboardContent.appendChild(errorEl);
    }
  }
}

// 4. Event Listeners for Sorting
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

// Kick off the initial fetch immediately
fetchLeaderboard();

// NEW: Silently fetch and redraw the leaderboard every 5 seconds
setInterval(fetchLeaderboard, 5000);
