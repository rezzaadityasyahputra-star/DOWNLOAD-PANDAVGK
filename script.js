const CLIENT_ID = "b6864575";
const JAMENDO_BASE = "https://api.jamendo.com/v3.0/tracks/";

// State Aplikasi
const state = {
  tracks: [],
  searchTracks: [],
  currentQueue: [],
  currentIndex: -1,
  isPlaying: false,
  isShuffle: false,
  isRepeat: false,
  likedTracks: JSON.parse(localStorage.getItem("halomusify_liked") || "[]"),
  playedCount: Number(localStorage.getItem("halomusify_played") || 0),
  activeTabIndex: 0
};

// DOM References
const audio = document.getElementById("audioEngine");
const homeTrackList = document.getElementById("homeTrackList");
const quickCards = document.getElementById("quickCards");
const homeTrackCount = document.getElementById("homeTrackCount");
const searchTrackList = document.getElementById("searchTrackList");
const searchCount = document.getElementById("searchCount");
const likedTrackList = document.getElementById("likedTrackList");
const likedCount = document.getElementById("likedCount");

// Mini & Full Player Elements
const miniCover = document.getElementById("miniCover");
const miniTitle = document.getElementById("miniTitle");
const miniArtist = document.getElementById("miniArtist");
const miniPlayIcon = document.getElementById("miniPlayIcon");
const miniLikeBtn = document.getElementById("miniLikeBtn");
const miniProgressFill = document.getElementById("miniProgressFill");

const fullPlayerModal = document.getElementById("fullPlayerModal");
const fullCover = document.getElementById("fullCover");
const fullTitle = document.getElementById("fullTitle");
const fullArtist = document.getElementById("fullArtist");
const fullPlayIcon = document.getElementById("fullPlayIcon");
const fullLikeBtn = document.getElementById("fullLikeBtn");
const seekSlider = document.getElementById("seekSlider");
const currentTimeText = document.getElementById("currentTimeText");
const durationTimeText = document.getElementById("durationTimeText");

// Toast Notification
let toastTimer = null;
function showToast(msg) {
  const box = document.getElementById("toastBox");
  document.getElementById("toastMessage").textContent = msg;
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 3200);
}
document.getElementById("toastCloseBtn").addEventListener("click", () => {
  document.getElementById("toastBox").classList.remove("show");
});

// Efek Suara Sentuhan Halus (Web Audio API)
function playTouchSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch (e) {}
}

// Efek Ripple pada Semua Pill Button
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".pill-btn");
  if (!btn) return;
  playTouchSound();

  const rect = btn.getBoundingClientRect();
  const circle = document.createElement("span");
  const size = Math.max(rect.width, rect.height);
  circle.style.width = circle.style.height = `${size}px`;
  circle.style.left = `${e.clientX - rect.left - size / 2}px`;
  circle.style.top = `${e.clientY - rect.top - size / 2}px`;
  circle.className = "ripple-circle";
  btn.appendChild(circle);
  setTimeout(() => circle.remove(), 550);
});

// ================= JAMENDO API FETCH =================
async function fetchJamendoTracks({ tags = "pop", search = "", limit = 15 } = {}) {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    format: "json",
    limit: String(limit),
    audioformat: "mp32",
    order: "popularity_week"
  });

  if (search.trim()) {
    params.append("namesearch", search.trim());
  } else if (tags) {
    params.append("tags", tags);
  }

  const res = await fetch(`${JAMENDO_BASE}?${params.toString()}`);
  if (!res.ok) throw new Error("Gagal memuat API Jamendo");
  const data = await res.json();
  return (data.results || []).filter((t) => t.audio);
}

// Load Home Tracks
async function loadHomeTracks(tag = "pop") {
  homeTrackList.innerHTML = `<div class="loading-text">Memuat lagu ${tag} dari Jamendo...</div>`;
  try {
    const tracks = await fetchJamendoTracks({ tags: tag, limit: 16 });
    state.tracks = tracks;
    homeTrackCount.textContent = `${tracks.length} lagu`;

    if (tracks.length > 0) {
      document.getElementById("heroTitle").textContent = tracks[0].name;
      document.getElementById("heroArtist").textContent = `${tracks[0].artist_name} • Genre ${tag.toUpperCase()}`;
      document.getElementById("heroCover").src = tracks[0].image || tracks[0].album_image;
    }

    renderQuickCards(tracks.slice(0, 6));
    renderTrackList(tracks, homeTrackList, "home");
  } catch (err) {
    homeTrackList.innerHTML = `<div class="loading-text">Koneksi bermasalah. Coba muat ulang.</div>`;
    showToast("Gagal mengambil lagu Jamendo");
  }
}

// Render Horizontal Quick Cards
function renderQuickCards(tracks) {
  quickCards.innerHTML = "";
  tracks.forEach((track, idx) => {
    const card = document.createElement("div");
    card.className = "quick-card";
    const cover = track.image || track.album_image || "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&q=80";
    card.innerHTML = `
      <img src="${cover}" alt="${escapeHtml(track.name)}" loading="lazy" />
      <h4>${escapeHtml(track.name)}</h4>
      <p>${escapeHtml(track.artist_name)}</p>
    `;
    card.addEventListener("click", () => {
      playFromQueue(state.tracks, idx);
    });
    quickCards.appendChild(card);
  });
}

// Render Track List Universal
function renderTrackList(tracks, container, sourceType) {
  container.innerHTML = "";
  if (!tracks.length) {
    container.innerHTML = `<div class="loading-text">Belum ada lagu di daftar ini.</div>`;
    return;
  }

  const currentTrack = state.currentQueue[state.currentIndex];

  tracks.forEach((track, idx) => {
    const isCurrent = currentTrack && currentTrack.id === track.id;
    const isLiked = state.likedTracks.some((item) => item.id === track.id);
    const cover = track.image || track.album_image || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=150&q=80";

    const row = document.createElement("div");
    row.className = `track-item ${isCurrent ? "playing" : ""}`;
    row.style.animationDelay = `${Math.min(idx * 0.04, 0.4)}s`;

    row.innerHTML = `
      <img class="track-cover" src="${cover}" alt="${escapeHtml(track.name)}" loading="lazy" />
      <div class="track-info">
        <div class="track-title">${escapeHtml(track.name)}</div>
        <div class="track-artist">${escapeHtml(track.artist_name)} • ${formatTime(track.duration || 0)}</div>
      </div>
      <div class="track-actions">
        <button class="pill-btn icon-white-btn like-row-btn ${isLiked ? "liked-active" : ""}" aria-label="Suka">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="${isLiked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.2">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
          </svg>
        </button>
        <button class="pill-btn play-white-btn play-row-btn" aria-label="Putar">
          ${
            isCurrent && state.isPlaying
              ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
              : `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>`
          }
        </button>
      </div>
    `;

    row.querySelector(".track-info").addEventListener("click", () => {
      playFromQueue(tracks, idx);
    });

    row.querySelector(".play-row-btn").addEventListener("click", () => {
      if (isCurrent) {
        togglePlayPause();
      } else {
        playFromQueue(tracks, idx);
      }
    });

    row.querySelector(".like-row-btn").addEventListener("click", () => {
      toggleLikeTrack(track);
      refreshAllLists();
    });

    container.appendChild(row);
  });
}

// ================= AUDIO PLAYBACK ENGINE =================
function playFromQueue(queue, index) {
  if (!queue || !queue.length) return;
  state.currentQueue = [...queue];
  state.currentIndex = index;
  const track = state.currentQueue[state.currentIndex];

  audio.src = track.audio;
  audio.play().then(() => {
    state.isPlaying = true;
    state.playedCount += 1;
    localStorage.setItem("halomusify_played", String(state.playedCount));
    updateStatsUI();
    updatePlayerUI();
    refreshAllLists();
  }).catch(() => {
    showToast("Gagal memutar audio, mencoba lagu lain...");
  });
}

function togglePlayPause() {
  if (!audio.src) {
    if (state.tracks.length > 0) playFromQueue(state.tracks, 0);
    return;
  }
  if (audio.paused) {
    audio.play();
    state.isPlaying = true;
  } else {
    audio.pause();
    state.isPlaying = false;
  }
  updatePlayerUI();
  refreshAllLists();
}

function playNext() {
  if (!state.currentQueue.length) return;
  if (state.isShuffle) {
    const rand = Math.floor(Math.random() * state.currentQueue.length);
    playFromQueue(state.currentQueue, rand);
    return;
  }
  const nextIdx = (state.currentIndex + 1) % state.currentQueue.length;
  playFromQueue(state.currentQueue, nextIdx);
}

function playPrev() {
  if (!state.currentQueue.length) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const prevIdx = (state.currentIndex - 1 + state.currentQueue.length) % state.currentQueue.length;
  playFromQueue(state.currentQueue, prevIdx);
}

function updatePlayerUI() {
  const track = state.currentQueue[state.currentIndex];
  if (!track) return;

  const cover = track.image || track.album_image || "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&q=80";
  miniCover.src = cover;
  miniTitle.textContent = track.name;
  miniArtist.textContent = track.artist_name;

  fullCover.src = cover;
  fullTitle.textContent = track.name;
  fullArtist.textContent = track.artist_name;

  const pauseSvg = `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`;
  const playSvg = `<path d="M8 5v14l11-7z"/>`;

  miniPlayIcon.innerHTML = state.isPlaying ? pauseSvg : playSvg;
  fullPlayIcon.innerHTML = state.isPlaying ? pauseSvg : playSvg;

  const isLiked = state.likedTracks.some((t) => t.id === track.id);
  miniLikeBtn.classList.toggle("liked-active", isLiked);
  fullLikeBtn.classList.toggle("liked-active", isLiked);
}

// Audio Events
audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  miniProgressFill.style.width = `${pct}%`;
  seekSlider.value = String(Math.floor(pct));
  currentTimeText.textContent = formatTime(audio.currentTime);
  durationTimeText.textContent = formatTime(audio.duration);
});

audio.addEventListener("ended", () => {
  if (state.isRepeat) {
    audio.currentTime = 0;
    audio.play();
  } else {
    playNext();
  }
});

seekSlider.addEventListener("input", () => {
  if (!audio.duration) return;
  audio.currentTime = (Number(seekSlider.value) / 100) * audio.duration;
});

// Player Button Bindings
document.getElementById("miniPlayBtn").addEventListener("click", togglePlayPause);
document.getElementById("fullPlayBtn").addEventListener("click", togglePlayPause);
document.getElementById("miniNextBtn").addEventListener("click", playNext);
document.getElementById("nextBtn").addEventListener("click", playNext);
document.getElementById("prevBtn").addEventListener("click", playPrev);

document.getElementById("openFullPlayerBtn").addEventListener("click", () => {
  fullPlayerModal.classList.add("open");
});
document.getElementById("closeFullPlayerBtn").addEventListener("click", () => {
  fullPlayerModal.classList.remove("open");
});

document.getElementById("shuffleToggleBtn").addEventListener("click", (e) => {
  state.isShuffle = !state.isShuffle;
  e.currentTarget.classList.toggle("toggle-on", state.isShuffle);
  showToast(state.isShuffle ? "Mode Acak Aktif" : "Mode Acak Nonaktif");
});

document.getElementById("repeatToggleBtn").addEventListener("click", (e) => {
  state.isRepeat = !state.isRepeat;
  e.currentTarget.classList.toggle("toggle-on", state.isRepeat);
  showToast(state.isRepeat ? "Ulangi Lagu Aktif" : "Ulangi Lagu Nonaktif");
});

// Like / Library Functions
function toggleLikeTrack(track) {
  if (!track) return;
  const idx = state.likedTracks.findIndex((t) => t.id === track.id);
  if (idx >= 0) {
    state.likedTracks.splice(idx, 1);
    showToast("Dihapus dari Koleksi");
  } else {
    state.likedTracks.unshift(track);
    showToast("Disimpan ke Koleksi");
  }
  localStorage.setItem("halomusify_liked", JSON.stringify(state.likedTracks));
  updatePlayerUI();
  updateStatsUI();
}

document.getElementById("miniLikeBtn").addEventListener("click", () => {
  const track = state.currentQueue[state.currentIndex];
  if (track) {
    toggleLikeTrack(track);
    refreshAllLists();
  }
});

document.getElementById("fullLikeBtn").addEventListener("click", () => {
  const track = state.currentQueue[state.currentIndex];
  if (track) {
    toggleLikeTrack(track);
    refreshAllLists();
  }
});

// ================= SEARCH & FILTER INTERACTIONS =================
document.querySelectorAll(".chip-btn").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip-btn").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    loadHomeTracks(chip.dataset.tag);
  });
});

document.getElementById("refreshHomeBtn").addEventListener("click", () => {
  const activeChip = document.querySelector(".chip-btn.active");
  loadHomeTracks(activeChip ? activeChip.dataset.tag : "pop");
});

document.getElementById("heroPlayAllBtn").addEventListener("click", () => {
  if (state.tracks.length) playFromQueue(state.tracks, 0);
});

document.getElementById("heroShuffleBtn").addEventListener("click", () => {
  if (!state.tracks.length) return;
  state.isShuffle = true;
  const rand = Math.floor(Math.random() * state.tracks.length);
  playFromQueue(state.tracks, rand);
  showToast("Memutar acak dari daftar");
});

// Search Input Debounce
let searchTimeout = null;
const searchInput = document.getElementById("searchInput");

async function performSearch(query) {
  searchTrackList.innerHTML = `<div class="loading-text">Mencari "${escapeHtml(query)}"...</div>`;
  try {
    const results = await fetchJamendoTracks({ search: query, limit: 16 });
    state.searchTracks = results;
    searchCount.textContent = `${results.length} lagu`;
    renderTrackList(results, searchTrackList, "search");
  } catch (e) {
    searchTrackList.innerHTML = `<div class="loading-text">Gagal mencari lagu.</div>`;
  }
}

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimeout);
  const q = searchInput.value.trim();
  if (!q) return;
  searchTimeout = setTimeout(() => performSearch(q), 450);
});

document.getElementById("clearSearchBtn").addEventListener("click", () => {
  searchInput.value = "";
  searchTrackList.innerHTML = "";
  searchCount.textContent = "0 lagu";
});

document.querySelectorAll(".cat-card").forEach((card) => {
  card.addEventListener("click", () => {
    const q = card.dataset.query;
    searchInput.value = q;
    performSearch(q);
  });
});

// Library & Profile Controls
document.getElementById("playLikedAllBtn").addEventListener("click", () => {
  if (!state.likedTracks.length) {
    showToast("Belum ada lagu disukai");
    return;
  }
  playFromQueue(state.likedTracks, 0);
});

document.getElementById("resetLikedBtn").addEventListener("click", () => {
  state.likedTracks = [];
  localStorage.setItem("halomusify_liked", "[]");
  refreshAllLists();
  updateStatsUI();
  showToast("Koleksi disukai telah direset");
});

document.getElementById("logoBtn").addEventListener("click", () => {
  showToast("halomusify • Hijau & Putih Edition");
});

function refreshAllLists() {
  renderTrackList(state.tracks, homeTrackList, "home");
  if (state.searchTracks.length) {
    renderTrackList(state.searchTracks, searchTrackList, "search");
  }
  likedCount.textContent = `${state.likedTracks.length} lagu`;
  renderTrackList(state.likedTracks, likedTrackList, "liked");
}

function updateStatsUI() {
  document.getElementById("statLiked").textContent = String(state.likedTracks.length);
  document.getElementById("statPlayed").textContent = String(state.playedCount);
}

// ================= LIQUID GLASS DRAGGABLE & TOUCH NAVIGATOR =================
const liquidNav = document.getElementById("liquidNav");
const liquidIndicator = document.getElementById("liquidIndicator");
const navItems = Array.from(document.querySelectorAll(".nav-item"));
const pages = Array.from(document.querySelectorAll(".page"));

function switchTab(index) {
  const clamped = Math.max(0, Math.min(navItems.length - 1, index));
  state.activeTabIndex = clamped;

  const stepPercent = clamped * 100;
  liquidIndicator.style.transform = `translateX(${stepPercent}%)`;

  navItems.forEach((btn, i) => btn.classList.toggle("active", i === clamped));
  pages.forEach((pg, i) => pg.classList.toggle("active", i === clamped));

  if (clamped === 2) {
    refreshAllLists();
  }
}

// Klik Tab
navItems.forEach((item, idx) => {
  item.addEventListener("click", () => {
    playTouchSound();
    switchTab(idx);
  });
});

// Geser Tangan / Touch Drag pada Liquid Glass Navigator
let isDraggingNav = false;
let navRect = null;

function handleNavPointerDown(clientX) {
  isDraggingNav = true;
  navRect = liquidNav.getBoundingClientRect();
  liquidIndicator.classList.add("dragging");
  updateDragPosition(clientX);
}

function updateDragPosition(clientX) {
  if (!isDraggingNav || !navRect) return;
  const innerWidth = navRect.width - 12;
  const pillWidth = innerWidth / 4;
  let relX = clientX - navRect.left - 6 - pillWidth / 2;
  relX = Math.max(0, Math.min(innerWidth - pillWidth, relX));

  const percent = (relX / pillWidth) * 100;
  liquidIndicator.style.transform = `translateX(${percent}%) scale(1.06)`;

  const hoveredIndex = Math.round(relX / pillWidth);
  navItems.forEach((btn, i) => btn.classList.toggle("active", i === hoveredIndex));
}

function handleNavPointerUp(clientX) {
  if (!isDraggingNav || !navRect) return;
  isDraggingNav = false;
  liquidIndicator.classList.remove("dragging");

  const innerWidth = navRect.width - 12;
  const pillWidth = innerWidth / 4;
  let relX = clientX - navRect.left - 6 - pillWidth / 2;
  relX = Math.max(0, Math.min(innerWidth - pillWidth, relX));
  const targetIndex = Math.round(relX / pillWidth);

  playTouchSound();
  switchTab(targetIndex);
}

liquidNav.addEventListener("touchstart", (e) => {
  handleNavPointerDown(e.touches[0].clientX);
}, { passive: true });

liquidNav.addEventListener("touchmove", (e) => {
  updateDragPosition(e.touches[0].clientX);
}, { passive: true });

liquidNav.addEventListener("touchend", (e) => {
  const touch = e.changedTouches[0];
  handleNavPointerUp(touch.clientX);
});

// Support Mouse Drag di Desktop juga
liquidNav.addEventListener("mousedown", (e) => {
  handleNavPointerDown(e.clientX);
});
window.addEventListener("mousemove", (e) => {
  if (isDraggingNav) updateDragPosition(e.clientX);
});
window.addEventListener("mouseup", (e) => {
  if (isDraggingNav) handleNavPointerUp(e.clientX);
});

// ================= HELPERS =================
function formatTime(sec) {
  const s = Math.floor(sec || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Init App
updateStatsUI();
refreshAllLists();
loadHomeTracks("pop");
