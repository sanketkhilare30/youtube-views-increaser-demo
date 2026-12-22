const videoUrlsInput = document.getElementById("videoUrls");
const viewCountInput = document.getElementById("viewCount");
const playbackRateSelect = document.getElementById("playbackRate");
const staggerSecInput = document.getElementById("staggerSec");
const refreshMinsInput = document.getElementById("refreshMins");
const gridColsSelect = document.getElementById("gridCols");

const startBtn = document.getElementById("startBtn");
const clearBtn = document.getElementById("clearBtn");
const playAllBtn = document.getElementById("playAllBtn");
const pauseAllBtn = document.getElementById("pauseAllBtn");
const muteAllBtn = document.getElementById("muteAllBtn");
const unmuteAllBtn = document.getElementById("unmuteAllBtn");

const statusText = document.getElementById("statusText");
const videoGrid = document.getElementById("videoGrid");
const activeCountEl = document.getElementById("activeCount");
const watchTimeEl = document.getElementById("watchTime");
const reloadCountdownWrap = document.getElementById("reloadCountdownWrap");
const reloadCountdownEl = document.getElementById("reloadCountdown");

let ytApiReady = false;
let players = [];
let pendingTimeouts = [];
let reloadTimer = null;
let countdownTimer = null;
let watchTimer = null;
let totalWatchSeconds = 0;

// Called automatically by the YouTube IFrame API script
window.onYouTubeIframeAPIReady = function () {
  ytApiReady = true;
};

function extractVideoId(input) {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const patterns = [
    /[?&]v=([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match) return match[1];
  }
  return null;
}

function getVideoIds() {
  const lines = videoUrlsInput.value.split(/\r?\n/);
  const ids = [];
  for (const line of lines) {
    const id = extractVideoId(line);
    if (id) ids.push(id);
  }
  return ids;
}

function formatTime(totalSec) {
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${hrs}:${mins}:${secs}`;
}

function updateGridColumns() {
  const cols = gridColsSelect.value;
  if (cols === "auto") {
    videoGrid.style.gridTemplateColumns = "repeat(auto-fill, minmax(320px, 1fr))";
  } else {
    videoGrid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  }
}

function clearTimers() {
  pendingTimeouts.forEach(clearTimeout);
  pendingTimeouts = [];
  clearInterval(reloadTimer);
  clearInterval(countdownTimer);
  reloadCountdownWrap.classList.add("hidden");
}

function destroyPlayers() {
  players.forEach((entry) => {
    try {
      entry.instance.destroy();
    } catch (_) {}
  });
  players = [];
  videoGrid.innerHTML = "";
  activeCountEl.textContent = "0";
}

function startWatchTimeTracker() {
  if (watchTimer) return;
  watchTimer = setInterval(() => {
    let playingNow = 0;
    players.forEach((entry) => {
      try {
        if (entry.instance.getPlayerState() === YT.PlayerState.PLAYING) {
          playingNow++;
        }
      } catch (_) {}
    });
    activeCountEl.textContent = playingNow;
    totalWatchSeconds += playingNow;
    watchTimeEl.textContent = formatTime(totalWatchSeconds);
  }, 1000);
}

function createPlayerCard(index, videoId, rate) {
  const card = document.createElement("div");
  card.className = "player-card";

  const header = document.createElement("div");
  header.className = "player-header";

  const title = document.createElement("span");
  title.textContent = `Window #${index + 1} • ${videoId}`;

  const badge = document.createElement("span");
  badge.className = "player-badge";
  badge.textContent = "Loading";

  header.appendChild(title);
  header.appendChild(badge);

  const wrap = document.createElement("div");
  wrap.className = "player-wrap";

  const mount = document.createElement("div");
  const mountId = `yt-player-${index}-${Date.now()}`;
  mount.id = mountId;

  wrap.appendChild(mount);
  card.appendChild(header);
  card.appendChild(wrap);
  videoGrid.appendChild(card);

  const player = new YT.Player(mountId, {
    videoId: videoId,
    playerVars: {
      autoplay: 1,
      mute: 1,
      loop: 1,
      playlist: videoId,
      rel: 0,
      playsinline: 1,
      origin: window.location.origin
    },
    events: {
      onReady: (e) => {
        e.target.mute();
        e.target.setPlaybackRate(rate);
        e.target.playVideo();
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.PLAYING) {
          badge.textContent = "Playing";
          badge.classList.add("playing");
        } else if (e.data === YT.PlayerState.PAUSED) {
          badge.textContent = "Paused";
          badge.classList.remove("playing");
        } else if (e.data === YT.PlayerState.BUFFERING) {
          badge.textContent = "Buffering";
          badge.classList.remove("playing");
        } else if (e.data === YT.PlayerState.ENDED) {
          e.target.seekTo(0);
          e.target.playVideo();
        }
      },
      onError: (e) => {
        badge.textContent = `Error ${e.data}`;
        badge.classList.remove("playing");
      }
    }
  });

  players.push({ instance: player, badge });
}

function loadPlayers() {
  if (!ytApiReady) {
    statusText.textContent = "YouTube API is still loading. Try again in a moment.";
    return;
  }

  const videoIds = getVideoIds();
  if (videoIds.length === 0) {
    statusText.textContent = "Enter at least one valid YouTube URL or 11-character Video ID.";
    return;
  }

  const count = Math.min(Math.max(parseInt(viewCountInput.value, 10) || 1, 1), 30);
  const rate = parseFloat(playbackRateSelect.value) || 1;
  const staggerMs = Math.max(parseInt(staggerSecInput.value, 10) || 0, 0) * 1000;

  clearTimers();
  destroyPlayers();
  updateGridColumns();
  startWatchTimeTracker();

  for (let i = 0; i < count; i++) {
    const videoId = videoIds[i % videoIds.length];
    const timer = setTimeout(() => {
      createPlayerCard(i, videoId, rate);
    }, i * staggerMs);
    pendingTimeouts.push(timer);
  }

  statusText.textContent = `Loaded ${count} player(s) across ${videoIds.length} video(s) at ${rate}x speed.`;

  const refreshMins = parseInt(refreshMinsInput.value, 10) || 0;
  if (refreshMins > 0) {
    let remainingSec = refreshMins * 60;
    reloadCountdownWrap.classList.remove("hidden");
    reloadCountdownEl.textContent = formatTime(remainingSec);

    countdownTimer = setInterval(() => {
      remainingSec--;
      if (remainingSec <= 0) {
        remainingSec = refreshMins * 60;
      }
      reloadCountdownEl.textContent = formatTime(remainingSec);
    }, 1000);

    reloadTimer = setInterval(loadPlayers, refreshMins * 60 * 1000);
  }
}

function clearAll() {
  clearTimers();
  destroyPlayers();
  clearInterval(watchTimer);
  watchTimer = null;
  totalWatchSeconds = 0;
  watchTimeEl.textContent = "00:00:00";
  statusText.textContent = "Cleared all players.";
}

// Global player controls
playAllBtn.addEventListener("click", () => {
  players.forEach((p) => p.instance.playVideo && p.instance.playVideo());
});

pauseAllBtn.addEventListener("click", () => {
  players.forEach((p) => p.instance.pauseVideo && p.instance.pauseVideo());
});

muteAllBtn.addEventListener("click", () => {
  players.forEach((p) => p.instance.mute && p.instance.mute());
});

unmuteAllBtn.addEventListener("click", () => {
  players.forEach((p) => p.instance.unMute && p.instance.unMute());
});

playbackRateSelect.addEventListener("change", () => {
  const rate = parseFloat(playbackRateSelect.value) || 1;
  players.forEach((p) => p.instance.setPlaybackRate && p.instance.setPlaybackRate(rate));
});

gridColsSelect.addEventListener("change", updateGridColumns);
startBtn.addEventListener("click", loadPlayers);
clearBtn.addEventListener("click", clearAll);