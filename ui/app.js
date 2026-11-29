const bgCanvas = (function initBg() {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return { setMode: () => {}, setDensity: () => {}, pulse: () => {} };
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0, mode = "repel", targetCount = 115, pulseBoost = 0;
  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
  const ripples = [];
  const pts = [];

  function spawn(nearX, nearY) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.45 + Math.random() * 1.1;
    const hasPos = typeof nearX === "number" && typeof nearY === "number";
    return {
      x: hasPos ? nearX + (Math.random() - 0.5) * 36 : Math.random() * w,
      y: hasPos ? nearY + (Math.random() - 0.5) * 36 : Math.random() * h,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      r: 1.5 + Math.random() * 2.4,
      accent: Math.random() < 0.28 ? "gold" : (Math.random() < 0.82 ? "crimson" : "emerald")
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
    targetCount = Math.max(40, Math.min(180, parseInt(n, 10) || 115));
    while (pts.length < targetCount) pts.push(spawn());
    while (pts.length > targetCount) pts.pop();
  }

  window.addEventListener("resize", resize);
  window.addEventListener("mousemove", e => {
    pointer.vx = (e.clientX - pointer.x) * 0.35;
    pointer.vy = (e.clientY - pointer.y) * 0.35;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  });
  window.addEventListener("mousedown", e => {
    pulseBoost = Math.min(2.2, pulseBoost + 0.9);
    ripples.push({ x: e.clientX, y: e.clientY, r: 8, alpha: 0.65 });
  });
  window.addEventListener("mouseleave", () => { pointer.active = false; });

  function frame(now) {
    const t = (now || 0) * 0.001;
    ctx.clearRect(0, 0, w, h);
    pulseBoost *= 0.94;
    pointer.vx *= 0.85;
    pointer.vy *= 0.85;

    // Cursor wake aura
    if (pointer.active) {
      const grad = ctx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, 195);
      grad.addColorStop(0, "rgba(225, 29, 72, 0.16)");
      grad.addColorStop(0.55, "rgba(234, 179, 8, 0.06)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 195, 0, Math.PI * 2);
      ctx.fill();
    }

    // Expanding click shockwaves
    for (let k = ripples.length - 1; k >= 0; k--) {
      const rp = ripples[k];
      rp.r += 5.5;
      rp.alpha *= 0.94;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(234, 179, 8, ${rp.alpha * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (rp.alpha < 0.02) ripples.splice(k, 1);
    }

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (pointer.active) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const d = Math.hypot(dx, dy);
        const radius = 225;
        if (d < radius && d > 1) {
          const strength = Math.pow(1 - d / radius, 1.35) * 0.34;
          const nx = dx / d;
          const ny = dy / d;
          if (mode === "attract") {
            p.vx += nx * strength - ny * strength * 0.45 + pointer.vx * 0.02;
            p.vy += ny * strength + nx * strength * 0.45 + pointer.vy * 0.02;
          } else if (mode === "pulse") {
            const wave = Math.sin(d * 0.045 - t * 6.5) * strength * 1.4;
            p.vx += nx * wave + pointer.vx * 0.025;
            p.vy += ny * wave + pointer.vy * 0.025;
          } else {
            p.vx -= nx * strength * 1.35 - pointer.vx * 0.03;
            p.vy -= ny * strength * 1.35 - pointer.vy * 0.03;
          }
        }
      }

      // Ripple push
      for (let k = 0; k < ripples.length; k++) {
        const rp = ripples[k];
        const rx = p.x - rp.x;
        const ry = p.y - rp.y;
        const rd = Math.hypot(rx, ry);
        if (rd > 1 && Math.abs(rd - rp.r) < 36) {
          p.vx += (rx / rd) * 0.45 * rp.alpha;
          p.vy += (ry / rd) * 0.45 * rp.alpha;
        }
      }

      p.vx *= 0.982;
      p.vy *= 0.982;
      p.x = (p.x + p.vx + w) % w;
      p.y = (p.y + p.vy + h) % h;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + pulseBoost * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = p.accent === "gold"
        ? "rgba(234, 179, 8, 0.72)"
        : (p.accent === "emerald" ? "rgba(52, 211, 153, 0.58)" : "rgba(244, 63, 94, 0.68)");
      ctx.fill();

      for (let j = i + 1; j < pts.length; j++) {
        const q = pts[j];
        const dist = Math.hypot(p.x - q.x, p.y - q.y);
        if (dist < 135) {
          const factor = 1 - dist / 135;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = (p.accent === "gold" || q.accent === "gold")
            ? `rgba(234, 179, 8, ${factor * 0.18})`
            : `rgba(244, 63, 94, ${factor * 0.16})`;
          ctx.lineWidth = 1.1;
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
    pulse() { pulseBoost = Math.min(2.2, pulseBoost + 0.9); }
  };
})();

let allGames = [];
let featuredGames = [];
let verifiedName = "";
let toastTimer = null;
let bootDismissed = false;
let welcomingName = false;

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

/* ==========================================================================
   STARTUP CONSOLE SPLASH SEQUENCE
   ========================================================================== */
function finishBootSplash() {
  if (bootDismissed) return;
  bootDismissed = true;
  const splash = $("boot-splash");
  splash.classList.add("fade-out");
  setTimeout(() => {
    splash.classList.add("hidden");
    if (!$("view-login").classList.contains("hidden")) {
      $("input-name").focus();
    }
  }, 440);
}

function runBootSplash() {
  const linesEl = $("console-lines");
  const fillEl = $("boot-bar-fill");
  const statusEl = $("boot-status-text");
  const pctEl = $("boot-pct-text");

  const sequence = [
    { delay: 90, pct: 22, status: "Mounting local cache...", html: '<span class="ok">[  OK  ]</span> Mounted .cache/assets &amp; .cache/games directories' },
    { delay: 260, pct: 48, status: "Loading crypto engine...", html: '<span class="ok">[  OK  ]</span> Initialized PBKDF2-HMAC-SHA256 session verifier' },
    { delay: 440, pct: 74, status: "Binding local loopback...", html: '<span class="ok">[  OK  ]</span> Loopback HTTP server pool ready on 127.0.0.1' },
    { delay: 620, pct: 92, status: "Syncing GitHub assets...", html: '<span class="ok">[  OK  ]</span> Remote asset tree scanner online' },
    { delay: 800, pct: 100, status: "Ready", html: '<span class="gold">[READY ]</span> Ali\'s Productions Presents CODEX-RETURNS' }
  ];

  $("boot-splash").addEventListener("click", finishBootSplash, { once: true });

  sequence.forEach(step => {
    setTimeout(() => {
      if (bootDismissed) return;
      const row = document.createElement("div");
      row.className = "console-line";
      row.innerHTML = step.html;
      linesEl.appendChild(row);
      fillEl.style.width = `${step.pct}%`;
      statusEl.textContent = step.status;
      pctEl.textContent = `${step.pct}%`;
    }, step.delay);
  });

  setTimeout(finishBootSplash, 1350);
}

/* ==========================================================================
   WELCOME <NAME>! TRANSITION INTO PASSWORD STEP
   ========================================================================== */
function playWelcomeNameTransition(name) {
  return new Promise(resolve => {
    welcomingName = true;
    bgCanvas.pulse();

    const overlay = $("welcome-overlay");
    const headline = $("welcome-overlay-text");
    const fill = $("welcome-bar-fill");

    headline.innerHTML = `Welcome <span>${esc(name)}!</span>`;
    fill.style.transition = "none";
    fill.style.width = "0%";
    overlay.classList.remove("hidden", "leaving", "visible");

    requestAnimationFrame(() => {
      fill.style.transition = "width 0.72s cubic-bezier(0.16, 1, 0.3, 1)";
      overlay.classList.add("visible");
      requestAnimationFrame(() => {
        fill.style.width = "100%";
      });
    });

    setTimeout(() => {
      $("hello-greeting").textContent = `Welcome ${name}!`;
      $("step-name").classList.add("hidden");
      $("step-password").classList.remove("hidden");
      overlay.classList.add("leaving");

      setTimeout(() => {
        overlay.classList.add("hidden");
        overlay.classList.remove("visible", "leaving");
        welcomingName = false;
        $("input-password").value = "";
        $("input-password").focus();
        resolve();
      }, 340);
    }, 820);
  });
}

/* ==========================================================================
   SMOOTH VIEW & TAB NAVIGATION
   ========================================================================== */
function showView(name) {
  ["login", "maintenance", "app"].forEach(v => {
    const el = $("view-" + v);
    if (v === name) {
      el.classList.remove("hidden");
    } else {
      el.classList.add("hidden");
    }
  });
}

function switchTab(tab) {
  document.querySelectorAll(".nav-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-view").forEach(v => {
    v.classList.toggle("hidden", v.id !== "tab-" + tab);
  });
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

/* ==========================================================================
   TWO-STEP LOGIN & SESSION FLOW
   ========================================================================== */
$("btn-next-name").addEventListener("click", async () => {
  if (welcomingName) return;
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
  await playWelcomeNameTransition(verifiedName);
});

$("btn-back-name").addEventListener("click", () => {
  if (welcomingName) return;
  $("login-error").textContent = "";
  verifiedName = "";
  $("step-password").classList.add("hidden");
  $("step-name").classList.remove("hidden");
  $("input-name").focus();
});

$("btn-login").addEventListener("click", async () => {
  if (welcomingName) return;
  $("login-error").textContent = "";
  const pw = $("input-password").value;
  const res = await window.pywebview.api.verify_login(verifiedName || $("input-name").value.trim(), pw);
  if (!res || !res.ok) {
    $("login-error").textContent = res?.error || "Login failed.";
    return;
  }
  const u = res.user;
  const m = res.maintenance || {};
  $("user-greeting").textContent = `Welcome ${u.name}!`;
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

/* ==========================================================================
   PORTS, QUOTES, FEATURED & CATALOG
   ========================================================================== */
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
          <span class="game-num">#${String(g.number).padStart(2, "0")}</span>
          ${g.cached ? '<span class="cached-tag">CACHED</span>' : ""}
        </div>
        <div class="game-title" style="margin-top:0.35rem;">${esc(g.title || g.name)}</div>
        <div class="muted" style="margin-top:0.2rem;">${g.plays || 0} plays · ${esc(g.playtime_label || "0s")}</div>
      </div>
      <button type="button" class="btn-primary compact" style="width:100%;" onclick="openGame(${g.number})">Launch</button>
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
            <span class="game-num">#${String(g.number).padStart(2, "0")}</span>
            ${g.cached ? '<span class="cached-tag">CACHED</span>' : ""}
          </div>
          <div class="game-title" style="margin-top:0.35rem;">${esc(g.title || g.name)}</div>
          <div class="muted" style="margin-top:0.2rem;">${g.plays || 0} plays · ${esc(g.playtime_label || "0s")}</div>
          ${tagsHtml ? `<div class="tags-row" style="margin-top:0.5rem;">${tagsHtml}</div>` : ""}
        </div>
        <button type="button" class="btn-primary compact" style="width:100%;" onclick="openGame(${g.number})">Launch</button>
      </div>
    `;
  }).join("") || '<p class="muted">No matching games found.</p>';
}

$("search-box").addEventListener("input", renderGames);
$("sort-select").addEventListener("change", renderGames);

/* ==========================================================================
   GREEN GAME PROGRESS BAR WITH REAL STATS
   ========================================================================== */
function setTelemetryBar(percent, stageText, metricsText, fileText) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  $("launch-progress-fill").style.width = `${clamped}%`;
  if (stageText != null) $("launch-stage").textContent = stageText;
  if (metricsText != null) $("launch-metrics").textContent = metricsText;
  if (fileText != null) $("launch-file-info").textContent = fileText;
}

window.updateLaunchProgress = function(p) {
  if (!p) return;
  const pct = typeof p.percent === "number" ? Math.round(p.percent) : 0;
  const gameTag = p.game_name ? `[#${p.game_number} ${p.game_name}] ` : "";
  const stage = `${gameTag}${p.stage || "Syncing game files..."}`;
  const fileInfo = p.current_file ? `Active file: ${p.current_file}` : "Verifying SHA-256 manifest...";
  setTelemetryBar(pct, stage, `${pct}%`, fileInfo);
};

async function openGame(num) {
  switchTab("games");
  const target = allGames.find(g => Number(g.number) === Number(num));
  const fileCount = target?.files?.length || 0;
  const totalBytes = (target?.files || []).reduce((acc, f) => acc + (Number(f.size) || 0), 0);
  const sizeLabel = totalBytes > 0 ? `${(totalBytes / (1024 * 1024)).toFixed(2)} MB` : "streaming";

  setTelemetryBar(
    8,
    `Preparing #${num} ${target?.title || target?.name || ""}...`,
    "8%",
    `Inspecting ${fileCount} file(s) · Package size: ${sizeLabel}`
  );

  const res = await window.pywebview.api.launch_game_by_number(num, false);
  renderPorts(res?.servers || []);
  if (!res || !res.ok) {
    setTelemetryBar(0, `Error: ${res?.error || "Unable to launch game."}`, "ERR", "Launch aborted");
    return;
  }

  setTelemetryBar(
    100,
    `Running #${res.number} ${res.name} on 127.0.0.1:${res.port}`,
    "100% READY",
    `${fileCount} file(s) verified · ${sizeLabel} · URL ${res.url}`
  );
  toast(`Launched #${res.number} ${res.name}`);
  await refreshGames(false);
}

async function refreshGames(force) {
  if (force) {
    setTelemetryBar(25, "Syncing catalog tree from GitHub...", "SYNC", "Fetching repository file index...");
  }
  const res = await window.pywebview.api.get_games_list(Boolean(force));
  renderPorts(res?.servers || []);
  if (res && res.ok) {
    allGames = res.games || [];
    if (!featuredGames.length || force) featuredGames = pickFeatured(allGames);
    const cachedCount = allGames.filter(g => g.cached).length;
    setTelemetryBar(
      100,
      `Catalog ready — ${allGames.length} games available (${cachedCount} cached locally).`,
      `${cachedCount}/${allGames.length} CACHED`,
      "Select any game below to verify cache or stream"
    );
    renderFeatured();
    renderGames();
  } else {
    setTelemetryBar(0, res?.error || "Could not load games.", "OFFLINE", "Check network or repository URL");
  }
}

$("btn-refresh-games").addEventListener("click", () => refreshGames(true));
$("btn-random-game").addEventListener("click", () => {
  if (!allGames.length) return;
  const pick = allGames[Math.floor(Math.random() * allGames.length)];
  openGame(pick.number);
});

/* ==========================================================================
   LIBRARY, ACTIVITY, STATS & SETTINGS
   ========================================================================== */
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
      <button type="button" class="btn-ghost compact" onclick="removeCached('${esc(it.name)}')">Remove</button>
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
    ["CPU Load", s.cpu_percent != null ? `${s.cpu_percent}%` : "N/A", `Cores: ${s.cpu_cores}`],
    ["Memory", s.ram_percent != null ? `${s.ram_percent}%` : "N/A", `${s.ram_used} / ${s.ram_total}`],
    ["Total Playtime", s.total_playtime_label || "0s", `Launches: ${s.total_launches || 0}`],
    ["Local Cache", s.cache_size || "0 B", `${s.cached_games || 0} games · Uptime ${s.uptime}`]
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
  const density = parseInt($("cfg-bg-density").value, 10) || 115;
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

/* ==========================================================================
   INITIALIZATION
   ========================================================================== */
window.addEventListener("DOMContentLoaded", () => {
  runBootSplash();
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
  if (bootDismissed && !welcomingName) {
    $("input-name").focus();
  }
});
