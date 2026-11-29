const bgCanvas = (function initBg() {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return { setMode: () => {}, setDensity: () => {}, pulse: () => {} };
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, mode = "repel", targetCount = 84, pulseBoost = 0;
  const pointer = { x: -9999, y: -9999, active: false };
  const pts = [];

  function spawn() {
    const a = Math.random() * Math.PI * 2;
    const s = 0.35 + Math.random() * 0.8;
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      r: 1.4 + Math.random() * 2,
      gold: Math.random() < 0.2
    };
  }

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
    if (!pts.length) {
      for (let i = 0; i < targetCount; i++) pts.push(spawn());
    }
  }

  function setDensity(n) {
    targetCount = Math.max(20, Math.min(160, parseInt(n, 10) || 84));
    while (pts.length < targetCount) pts.push(spawn());
    while (pts.length > targetCount) pts.pop();
  }

  window.addEventListener("resize", resize);
  window.addEventListener("mousemove", e => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  });
  window.addEventListener("mousedown", () => { pulseBoost = Math.min(1.5, pulseBoost + 0.6); });
  window.addEventListener("mouseleave", () => { pointer.active = false; });

  function frame(now) {
    const t = (now || 0) * 0.001;
    ctx.clearRect(0, 0, w, h);
    pulseBoost *= 0.95;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (pointer.active) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 170 && d > 1) {
          const f = (1 - d / 170) * 0.14;
          if (mode === "attract") {
            p.vx += (dx / d) * f;
            p.vy += (dy / d) * f;
          } else if (mode === "pulse") {
            const wave = Math.sin(d * 0.04 - t * 5) * f;
            p.vx += (dx / d) * wave;
            p.vy += (dy / d) * wave;
          } else {
            p.vx -= (dx / d) * f;
            p.vy -= (dy / d) * f;
          }
        }
      }
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x = (p.x + p.vx + w) % w;
      p.y = (p.y + p.vy + h) % h;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + pulseBoost * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = p.gold ? "rgba(212,175,55,0.75)" : "rgba(255,0,34,0.68)";
      ctx.fill();

      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < 118) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = (p.gold || q.gold)
            ? `rgba(212,175,55,${(1 - dist / 118) * 0.15})`
            : `rgba(255,0,34,${(1 - dist / 118) * 0.16})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);
  return {
    setMode(m) { if (["repel", "attract", "pulse"].includes(m)) mode = m; },
    setDensity,
    pulse() { pulseBoost = Math.min(1.5, pulseBoost + 0.6); }
  };
})();

let allGames = [];
let featuredGames = [];
let verifiedName = "";
let toastTimer = null;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[m]));

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function showView(name) {
  $("view-login").classList.toggle("hidden", name !== "login");
  $("view-maintenance").classList.toggle("hidden", name !== "maintenance");
  $("view-app").classList.toggle("hidden", name !== "app");
}

function switchTab(tab) {
  document.querySelectorAll(".nav-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-view").forEach(v => v.classList.toggle("hidden", v.id !== "tab-" + tab));
  bgCanvas.pulse();
  if (tab === "home") renderFeatured();
  if (tab === "games") renderGames();
  if (tab === "library") loadLibrary();
  if (tab === "activity") loadActivity();
  if (tab === "stats") loadStats();
}

document.querySelectorAll(".nav-tab").forEach(btn => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

window.addEventListener("keydown", e => {
  const tag = (e.target && e.target.tagName || "").toLowerCase();
  const inField = tag === "input" || tag === "textarea" || tag === "select";
  if (e.key === "/" && !inField && !$("view-app").classList.contains("hidden")) {
    e.preventDefault();
    switchTab("games");
    $("search-box").focus();
  }
});

// Two-step login flow
$("btn-next-name").addEventListener("click", async () => {
  $("login-error").textContent = "";
  const rawName = $("input-name").value.trim();
  if (!rawName) {
    $("login-error").textContent = "Enter your registered name.";
    return;
  }
  const res = await window.pywebview.api.check_user_name(rawName);
  if (!res || !res.ok) {
    $("login-error").textContent = res?.error || "Name not found.";
    return;
  }
  verifiedName = res.name;
  $("hello-greeting").textContent = `Hello ${verifiedName}!`;
  $("step-name").classList.add("hidden");
  $("step-password").classList.remove("hidden");
  $("input-password").value = "";
  $("input-password").focus();
});

$("btn-back-name").addEventListener("click", () => {
  $("login-error").textContent = "";
  verifiedName = "";
  $("step-password").classList.add("hidden");
  $("step-name").classList.remove("hidden");
  $("input-name").focus();
});

$("btn-login").addEventListener("click", async () => {
  $("login-error").textContent = "";
  const pw = $("input-password").value;
  const res = await window.pywebview.api.verify_login(verifiedName || $("input-name").value.trim(), pw);
  if (!res || !res.ok) {
    $("login-error").textContent = res?.error || "Login failed.";
    return;
  }
  const u = res.user;
  const m = res.maintenance || {};
  $("user-greeting").textContent = `Hello ${u.name}!`;
  $("user-badge").textContent = `${u.role || "member"}${u.badge ? " · " + u.badge : ""}`.toUpperCase();

  if (m.enabled && !(m.allow_admin_bypass && u.role === "admin")) {
    $("maint-message").textContent = m.message || "Maintenance in progress.";
    $("maint-eta").textContent = m.eta ? `ETA: ${m.eta}` : "";
    $("btn-bypass-maint").classList.toggle("hidden", u.role !== "admin");
    showView("maintenance");
    return;
  }
  showView("app");
  switchTab("home");
  await refreshGames(false);
});

$("input-name").addEventListener("keydown", e => { if (e.key === "Enter") $("btn-next-name").click(); });
$("input-password").addEventListener("keydown", e => { if (e.key === "Enter") $("btn-login").click(); });

$("btn-bypass-maint").addEventListener("click", async () => {
  showView("app");
  switchTab("home");
  await refreshGames(false);
});

async function signOut() {
  await window.pywebview.api.logout();
  verifiedName = "";
  $("input-name").value = "";
  $("input-password").value = "";
  $("step-password").classList.add("hidden");
  $("step-name").classList.remove("hidden");
  $("login-error").textContent = "";
  showView("login");
  $("input-name").focus();
}

$("btn-logout").addEventListener("click", signOut);
$("btn-maint-logout").addEventListener("click", signOut);

function renderPorts(servers) {
  const bar = $("ports-bar");
  if (!servers || !servers.length) {
    bar.innerHTML = '<span class="muted">No active game servers.</span>';
    return;
  }
  bar.innerHTML = servers.map(s =>
    `<span class="port-tag"><strong>:${esc(s.port)}</strong> #${esc(s.number)} ${esc(s.name)} (${esc(s.elapsed_label || "0s")})</span>`
  ).join("");
}

$("btn-stop-all").addEventListener("click", async () => {
  const res = await window.pywebview.api.stop_all_servers();
  renderPorts(res?.servers || []);
  toast("Stopped all active game servers");
});

function applyQuote(q) {
  if (!q) return;
  $("quote-text").textContent = (q.lines || []).join("\n");
  $("quote-author").textContent = `— ${q.author || "CODEX"}`;
}

$("btn-next-quote").addEventListener("click", async () => {
  applyQuote(await window.pywebview.api.cycle_quote());
});

function pickFeatured(list) {
  const copy = [...(list || [])];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 6);
}

function renderFeatured() {
  const grid = $("featured-grid");
  if (!featuredGames.length) {
    grid.innerHTML = '<p class="muted">Sign in and load the catalog to see featured games.</p>';
    return;
  }
  grid.innerHTML = featuredGames.map(g => `
    <div class="game-card">
      <div>
        <div class="card-top">
          <span class="game-num">FEATURED #${g.number}</span>
          ${g.cached ? '<span class="cached-tag">CACHED</span>' : ""}
        </div>
        <div class="game-title" style="margin-top:0.3rem;">${esc(g.title || g.name)}</div>
        <div class="muted" style="margin-top:0.2rem;">${g.plays || 0} plays · ${esc(g.playtime_label || "0s")}</div>
      </div>
      <button type="button" class="btn-primary compact" style="width:100%;" onclick="openGame(${g.number})">PLAY</button>
    </div>
  `).join("");
}

$("btn-shuffle-featured").addEventListener("click", () => {
  featuredGames = pickFeatured(allGames);
  renderFeatured();
});
$("btn-go-games").addEventListener("click", () => switchTab("games"));

function getSortedGames(list) {
  const mode = $("sort-select").value;
  const arr = [...list];
  if (mode === "name-asc") arr.sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name));
  else if (mode === "cached-first") arr.sort((a, b) => (b.cached ? 1 : 0) - (a.cached ? 1 : 0) || a.number - b.number);
  else if (mode === "most-played") arr.sort((a, b) => (b.plays || 0) - (a.plays || 0) || a.number - b.number);
  else if (mode === "most-time") arr.sort((a, b) => (b.playtime_sec || 0) - (a.playtime_sec || 0) || a.number - b.number);
  else arr.sort((a, b) => a.number - b.number);
  return arr;
}

function renderGames() {
  const q = ($("search-box").value || "").trim().toLowerCase().replace(/^#/, "");
  const filtered = getSortedGames(allGames).filter(g => {
    if (!q) return true;
    const tagsText = (g.tags || []).join(" ").toLowerCase();
    return (
      String(g.name || "").toLowerCase().includes(q) ||
      String(g.title || "").toLowerCase().includes(q) ||
      tagsText.includes(q) ||
      String(g.number).includes(q)
    );
  });

  $("games-grid").innerHTML = filtered.map(g => {
    const tagsHtml = (g.tags || []).slice(0, 3).map(t => `<span class="tag-pill">${esc(t)}</span>`).join("");
    return `
      <div class="game-card">
        <div>
          <div class="card-top">
            <span class="game-num">GAME #${g.number}</span>
            ${g.cached ? '<span class="cached-tag">CACHED</span>' : ""}
          </div>
          <div class="game-title" style="margin-top:0.3rem;">${esc(g.title || g.name)}</div>
          <div class="muted" style="margin-top:0.2rem;">${g.plays || 0} plays · ${esc(g.playtime_label || "0s")}</div>
          ${tagsHtml ? `<div class="tags-row" style="margin-top:0.45rem;">${tagsHtml}</div>` : ""}
        </div>
        <button type="button" class="btn-primary compact" style="width:100%;" onclick="openGame(${g.number})">PLAY</button>
      </div>
    `;
  }).join("") || '<p class="muted">No matching games found.</p>';
}

$("search-box").addEventListener("input", renderGames);
$("sort-select").addEventListener("change", renderGames);

window.updateLaunchProgress = function(p) {
  if (!p) return;
  const pct = typeof p.percent === "number" ? ` (${p.percent}%)` : "";
  const file = p.current_file ? ` — ${p.current_file}` : "";
  $("launch-status").textContent = `${p.stage || "Working..."}${pct}${file}`;
};

async function openGame(num) {
  switchTab("games");
  $("launch-status").textContent = `Launching game #${num}...`;
  const res = await window.pywebview.api.launch_game_by_number(num, false);
  renderPorts(res?.servers || []);
  if (!res || !res.ok) {
    $("launch-status").textContent = `Error: ${res?.error || "Unable to launch game."}`;
    return;
  }
  $("launch-status").textContent = `Running #${res.number} ${res.name} at ${res.url}`;
  toast(`Launched #${res.number} ${res.name}`);
  await refreshGames(false);
}

async function refreshGames(force) {
  $("launch-status").textContent = force ? "Syncing game catalog from GitHub..." : "Loading catalog...";
  const res = await window.pywebview.api.get_games_list(Boolean(force));
  renderPorts(res?.servers || []);
  if (res && res.ok) {
    allGames = res.games || [];
    if (!featuredGames.length || force) featuredGames = pickFeatured(allGames);
    $("launch-status").textContent = `${allGames.length} games ready.`;
    renderFeatured();
    renderGames();
  } else {
    $("launch-status").textContent = res?.error || "Could not load games.";
  }
}

$("btn-refresh-games").addEventListener("click", () => refreshGames(true));
$("btn-random-game").addEventListener("click", () => {
  if (!allGames.length) return;
  const pick = allGames[Math.floor(Math.random() * allGames.length)];
  openGame(pick.number);
});

async function loadLibrary() {
  const res = await window.pywebview.api.get_library_details();
  const items = res?.items || [];
  $("lib-summary").textContent = `${items.length} CACHED | ${res?.total_size_label || "0 B"}`;
  $("library-grid").innerHTML = items.map(it => `
    <div class="game-card">
      <div>
        <div class="game-title">${esc(it.name)}</div>
        <div class="muted" style="margin-top:0.25rem;">${esc(it.size_label)} · ${it.file_count} files</div>
      </div>
      <button type="button" class="btn-ghost compact" onclick="removeCached('${esc(it.name)}')">REMOVE</button>
    </div>
  `).join("") || '<p class="muted">No cached games on disk.</p>';
}

async function removeCached(name) {
  await window.pywebview.api.delete_game_cache(name);
  toast(`Removed ${name} cache`);
  await loadLibrary();
  await refreshGames(false);
}

$("btn-clear-cache").addEventListener("click", async () => {
  await window.pywebview.api.clear_all_game_cache();
  toast("Cleared all cached games");
  await loadLibrary();
  await refreshGames(false);
});

async function loadActivity() {
  const res = await window.pywebview.api.get_activity();
  const rows = res?.items || [];
  $("activity-body").innerHTML = rows.map(a => `
    <tr>
      <td>${esc(a.timestamp)}</td>
      <td>${esc(a.user || "User")}</td>
      <td>#${esc(a.number)} ${esc(a.name)}</td>
      <td>:${esc(a.port)}</td>
      <td>${esc(a.duration_label || "0s")}</td>
      <td>${esc(a.source)}</td>
    </tr>
  `).join("") || '<tr><td colspan="6" class="muted">No play activity yet.</td></tr>';
}

async function loadStats() {
  const s = await window.pywebview.api.get_system_telemetry();
  const cards = [
    ["CPU LOAD", s.cpu_percent != null ? `${s.cpu_percent}%` : "N/A", `Cores: ${s.cpu_cores}`],
    ["MEMORY", s.ram_percent != null ? `${s.ram_percent}%` : "N/A", `${s.ram_used} / ${s.ram_total}`],
    ["TOTAL PLAYTIME", s.total_playtime_label || "0s", `Launches: ${s.total_launches || 0}`],
    ["LOCAL CACHE", s.cache_size || "0 B", `${s.cached_games || 0} games · Uptime ${s.uptime}`]
  ];
  $("stats-grid").innerHTML = cards.map(([k, v, sub]) => `
    <div class="stat-card">
      <div class="stat-label">${esc(k)}</div>
      <div class="stat-val" style="margin-top:0.25rem;">${esc(v)}</div>
      <div class="muted" style="margin-top:0.2rem;">${esc(sub)}</div>
    </div>
  `).join("");
}

$("btn-refresh-stats").addEventListener("click", loadStats);

$("btn-save-cfg").addEventListener("click", async () => {
  const mode = $("cfg-bg-mode").value;
  const density = parseInt($("cfg-bg-density").value, 10) || 84;
  bgCanvas.setMode(mode);
  bgCanvas.setDensity(density);

  const res = await window.pywebview.api.save_settings({
    assets_repo_url: $("cfg-assets-repo").value.trim(),
    games_repo_url: $("cfg-games-repo").value.trim(),
    max_workers: parseInt($("cfg-workers").value, 10) || 24,
    show_boot_overlay: $("cfg-boot-overlay").checked
  });
  if (res && res.ok) {
    toast("Settings saved");
    await window.pywebview.api.sync_assets(true);
    await refreshGames(true);
  } else {
    toast(res?.error || "Failed to save settings");
  }
});

window.addEventListener("pywebviewready", async () => {
  showView("login");
  const boot = await window.pywebview.api.bootstrap_client();
  if (boot && boot.config) {
    $("cfg-assets-repo").value = boot.config.assets_repo_url || "";
    $("cfg-games-repo").value = boot.config.games_repo_url || "";
    $("cfg-workers").value = boot.config.max_workers || 24;
    $("cfg-boot-overlay").checked = boot.config.show_boot_overlay !== false;
  }
  if (boot && boot.quote) applyQuote(boot.quote);
  if (boot && boot.announcement) {
    $("announcement-box").textContent = boot.announcement;
    $("announcement-box").classList.remove("hidden");
  }
  renderPorts(boot?.servers || []);
  $("login-sync-status").textContent = boot?.sync_message || "Ready to sign in.";
  $("input-name").focus();
});
