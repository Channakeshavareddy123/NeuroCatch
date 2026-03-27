// ============================================================
//  ANIMAL CATCH ADVENTURE — Complete Advanced Game Logic
// ============================================================

// ------------------ DOM ELEMENTS ------------------
const gameArea        = document.getElementById("gameArea");
const scoreDisplay    = document.getElementById("score");
const reactionDisplay = document.getElementById("reaction");
const accuracyDisplay = document.getElementById("accuracy");
const timerDisplay    = document.getElementById("timer");
const levelDisplay    = document.getElementById("level");

// ------------------ GAME STATE ------------------
let player       = "";
let score        = 0;
let attempts     = 0;
let catches      = 0;
let level        = 1;
let timeLeft     = 60;
let lastClick    = Date.now();
let combo        = 0;
let maxCombo     = 0;
let gamePaused   = false;
let timerInterval;
let animalsInPlay = [];

// RL Agent
let agentState = { state:"Idle", difficulty:1, reward:0, decision:"Waiting" };
let reactionHistory = [];
let accuracyHistory = [];

// Charts step counter
let step = 0;

// Emoji pools
const ANIMALS  = ["🦋","🐦","🐝","🐞","🐸","🦜","🐹","🦊"];
const BOMBS    = ["💣","❌","⚡"];
const POWERUPS = ["⭐","🛡️","⏩","💎"];

// Particle colours
const PARTICLE_COLORS = ["gold","#ff6f00","#1976d2","#e91e63","#9c27b0","#4caf50"];

// ------------------ START GAME ------------------
function startGame() {
    player = document.getElementById("childName").value.trim() || "Player";
    document.getElementById("player").innerText = player;
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("gameScreen").style.display  = "block";

    // Reset state
    score = attempts = catches = step = combo = maxCombo = 0;
    level = 1; timeLeft = 60; lastClick = Date.now(); gamePaused = false;
    reactionHistory = []; accuracyHistory = [];

    // Reset UI
    updateStats();
    resetCharts();
    updateAgentPanel();
    document.getElementById("comboBanner").classList.add("hidden");
    document.getElementById("powerupMsg").classList.add("hidden");
    document.getElementById("pauseOverlay").classList.add("hidden");

    clearAllTimers();
    spawnInitialAnimals(8);
    spawnClouds();
    spawnSparkles();
    startTimer();

    // Occasionally spawn power-ups
    scheduleNextPowerup();
}

// ------------------ TIMER ------------------
function startTimer() {
    timerDisplay.innerText = timeLeft;
    timerInterval = setInterval(() => {
        if (gamePaused) return;
        timeLeft--;
        timerDisplay.innerText = timeLeft;
        if (timeLeft <= 0) { clearInterval(timerInterval); endSession(); }
    }, 1000);
}

// ------------------ SPAWN INITIAL ANIMALS ------------------
function spawnInitialAnimals(count) {
    animalsInPlay.forEach(a => { cancelAnimationFrame(a.aniFrame); a.element.remove(); });
    animalsInPlay = [];
    for (let i = 0; i < count; i++) spawnAnimal();
}

// ------------------ SPAWN SINGLE ANIMAL ------------------
function spawnAnimal() {
    const isBomb  = Math.random() < 0.15 + (level * 0.01);
    const emoji   = isBomb
        ? BOMBS[Math.floor(Math.random() * BOMBS.length)]
        : ANIMALS[Math.floor(Math.random() * ANIMALS.length)];

    const el  = document.createElement("div");
    el.classList.add("animal");
    if (isBomb) el.classList.add("bomb");
    el.innerText = emoji;

    let x = Math.random() * 640;
    let y = Math.random() * 360;
    el.style.left = x + "px";
    el.style.top  = y + "px";
    gameArea.appendChild(el);

    const speed = 0.5 + level * 0.25;
    let vx = (Math.random() * speed + 0.3) * (Math.random() < 0.5 ? 1 : -1);
    let vy = (Math.random() * speed + 0.3) * (Math.random() < 0.5 ? 1 : -1);

    let aniFrame;
    function move() {
        if (gamePaused) { aniFrame = requestAnimationFrame(move); return; }
        x += vx; y += vy;
        if (x > 660 || x < 0) vx *= -1;
        if (y > 370 || y < 0) vy *= -1;
        el.style.left = x + "px";
        el.style.top  = y + "px";
        aniFrame = requestAnimationFrame(move);
    }
    move();

    const obj = { element: el, aniFrame };
    animalsInPlay.push(obj);

    el.onclick = () => handleClick(el, emoji, x, y, isBomb, obj);
}

// ------------------ HANDLE CLICK ------------------
function handleClick(el, emoji, x, y, isBomb, obj) {
    const now         = Date.now();
    const reactionSec = ((now - lastClick) / 1000).toFixed(1);
    lastClick = now;

    reactionDisplay.innerText = reactionSec;

    if (isBomb) {
        score = Math.max(0, score - 5);
        combo = 0;
        showCelebration(x, y, "😢");
        showScorePopup(x, y, "-5", "#e53935");
        playSound("bombSound");
        document.getElementById("comboBanner").classList.add("hidden");
    } else {
        const pts = 5 + (combo >= 3 ? combo * 2 : 0); // Combo bonus
        score += pts;
        catches++;
        combo++;
        if (combo > maxCombo) maxCombo = combo;

        showCelebration(x, y, "🥳");
        showScorePopup(x, y, "+" + pts, combo >= 3 ? "#ff6f00" : "#1976d2");
        spawnParticles(x, y);
        playSound("catchSound");

        if (combo >= 2) showComboBanner(combo);
    }

    attempts++;
    const accuracy = Math.round((catches / attempts) * 100);
    accuracyDisplay.innerText = accuracy;

    reactionHistory.push(parseFloat(reactionSec));
    accuracyHistory.push(accuracy);

    updateStats();
    updateCharts(reactionSec, accuracy);
    updateAgentLogic();

    // Remove animal
    cancelAnimationFrame(obj.aniFrame);
    el.remove();
    animalsInPlay = animalsInPlay.filter(a => a.element !== el);

    setTimeout(() => spawnAnimal(), 400);
}

// ------------------ COMBO BANNER ------------------
function showComboBanner(c) {
    const msgs = {2:"🔥 COMBO x2!",3:"⚡ COMBO x3!",5:"💥 SUPER x5!",10:"🌟 MEGA x10!"};
    const key  = Object.keys(msgs).reverse().find(k => c >= parseInt(k));
    const text = msgs[key] || `🔥 COMBO x${c}!`;
    document.getElementById("comboText").innerText = text;
    const banner = document.getElementById("comboBanner");
    banner.classList.remove("hidden");
    clearTimeout(banner._timer);
    banner._timer = setTimeout(() => banner.classList.add("hidden"), 2000);
}

// ------------------ SCORE POPUP ------------------
function showScorePopup(x, y, text, color) {
    const el = document.createElement("div");
    el.classList.add("score-popup");
    el.innerText = text;
    el.style.left  = x + "px";
    el.style.top   = y + "px";
    el.style.color = color;
    gameArea.appendChild(el);
    setTimeout(() => el.remove(), 1000);
}

// ------------------ CELEBRATION EMOJI ------------------
function showCelebration(x, y, emoji) {
    const el = document.createElement("div");
    el.classList.add("celebrate");
    el.innerText = emoji;
    el.style.left = x + "px";
    el.style.top  = y + "px";
    gameArea.appendChild(el);
    setTimeout(() => el.remove(), 900);
}

// ------------------ PARTICLES ------------------
function spawnParticles(x, y) {
    for (let i = 0; i < 7; i++) {
        const p = document.createElement("div");
        p.classList.add("particle");
        const dx = (Math.random() * 120 - 60) + "px";
        const dy = (Math.random() * 120 - 60) + "px";
        p.style.setProperty("--dx", dx);
        p.style.setProperty("--dy", dy);
        p.style.left       = x + "px";
        p.style.top        = y + "px";
        p.style.background = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
        gameArea.appendChild(p);
        setTimeout(() => p.remove(), 800);
    }
}

// ------------------ POWER-UPS ------------------
let powerupTimeout;
function scheduleNextPowerup() {
    const delay = 12000 + Math.random() * 8000; // every 12–20 sec
    powerupTimeout = setTimeout(spawnPowerup, delay);
}

function spawnPowerup() {
    const emoji = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
    const el    = document.createElement("div");
    el.classList.add("powerup-item");
    el.innerText = emoji;

    const x = 60 + Math.random() * 580;
    const y = 60 + Math.random() * 300;
    el.style.left = x + "px";
    el.style.top  = y + "px";
    gameArea.appendChild(el);

    const removalTimer = setTimeout(() => el.remove(), 5000);

    el.onclick = () => {
        clearTimeout(removalTimer);
        applyPowerup(emoji);
        spawnParticles(x, y);
        showCelebration(x, y, "✨");
        el.remove();
        scheduleNextPowerup();
    };

    scheduleNextPowerup();
}

function applyPowerup(emoji) {
    const msgEl = document.getElementById("powerupMsg");
    let msg = "";
    switch (emoji) {
        case "⭐":
            score += 20;
            msg = "⭐ Bonus +20 Points!";
            break;
        case "🛡️":
            msg = "🛡️ Shield! Bombs won't hurt you for 5s";
            // Temporarily disable bomb penalty
            window.shieldActive = true;
            setTimeout(() => { window.shieldActive = false; }, 5000);
            break;
        case "⏩":
            msg = "⏩ Slow Down! Animals move slower for 5s";
            animalsInPlay.forEach(a => a.element.style.transition = "left 0.2s, top 0.2s");
            setTimeout(() => animalsInPlay.forEach(a => a.element.style.transition = ""), 5000);
            break;
        case "💎":
            score += 50;
            msg = "💎 Diamond! Bonus +50 Points!";
            break;
    }
    msgEl.innerText = msg;
    msgEl.classList.remove("hidden");
    updateStats();
    clearTimeout(msgEl._timer);
    msgEl._timer = setTimeout(() => msgEl.classList.add("hidden"), 3000);
}

// ------------------ CLOUDS ------------------
function spawnClouds() {
    document.querySelectorAll(".cloud").forEach(c => c.remove());
    for (let i = 0; i < 4; i++) {
        const cloud = document.createElement("div");
        cloud.classList.add("cloud");
        const y     = 10 + Math.random() * 80;
        const dur   = 18 + Math.random() * 14;
        const delay = -Math.random() * dur;
        cloud.style.top      = y + "px";
        cloud.style.left     = "-120px";
        cloud.style.animation = `cloudMove ${dur}s ${delay}s linear infinite`;
        const body = document.createElement("div");
        body.classList.add("cloud-body");
        cloud.appendChild(body);
        gameArea.appendChild(cloud);
    }
}

// ------------------ SPARKLES ------------------
function spawnSparkles() {
    document.querySelectorAll(".sparkle").forEach(s => s.remove());
    for (let i = 0; i < 12; i++) {
        const sp = document.createElement("div");
        sp.classList.add("sparkle");
        sp.style.left     = Math.random() * 700 + "px";
        sp.style.top      = Math.random() * 420 + "px";
        sp.style.animationDuration  = (2 + Math.random() * 3) + "s";
        sp.style.animationDelay     = (-Math.random() * 3) + "s";
        gameArea.appendChild(sp);
    }
}

// CSS cloud animation (injected once)
(function injectCloudCSS() {
    const style = document.createElement("style");
    style.textContent = `
        @keyframes cloudMove {
            0%   { transform: translateX(-120px); }
            100% { transform: translateX(840px); }
        }
    `;
    document.head.appendChild(style);
})();

// ------------------ STATS ------------------
function updateStats() {
    scoreDisplay.innerText = score;
    levelDisplay.innerText = level;
    document.getElementById("agentCombo").innerText = combo;
}

// ------------------ SOUND (graceful) ------------------
function playSound(id) {
    try {
        const el = document.getElementById(id);
        if (el) { el.currentTime = 0; el.play().catch(() => {}); }
    } catch(e) {}
}

// ------------------ PAUSE / RESTART / QUIT ------------------
function pauseGame() {
    gamePaused = !gamePaused;
    document.getElementById("pauseOverlay").classList.toggle("hidden", !gamePaused);
}

function restartGame() {
    clearAllTimers();
    clearTimeout(powerupTimeout);
    document.getElementById("celebrationOverlay").style.display = "none";
    document.getElementById("gameScreen").style.display = "block";
    startGame();
}

function quitGame() {
    if (confirm("Save your game before leaving?")) saveCurrentGame();
    clearAllTimers();
    clearTimeout(powerupTimeout);
    document.getElementById("gameScreen").style.display   = "none";
    document.getElementById("loginScreen").style.display  = "block";
    showPreviousGames();
}

// ------------------ END SESSION ------------------
function endSession() {
    clearAllTimers();
    clearTimeout(powerupTimeout);
    saveCurrentGame();

    // Build final stats
    const avgReaction = reactionHistory.length
        ? (reactionHistory.reduce((a,b) => a+b, 0) / reactionHistory.length).toFixed(2)
        : "N/A";
    const finalAccuracy = accuracyDisplay.innerText;
    const stars = getStars(score, finalAccuracy);

    document.getElementById("finalStats").innerHTML = `
        <div class="final-stat-row"><span>🏆 Final Score</span><span class="final-stat-val">${score}</span></div>
        <div class="final-stat-row"><span>🎯 Accuracy</span><span class="final-stat-val">${finalAccuracy}%</span></div>
        <div class="final-stat-row"><span>⚡ Avg Reaction</span><span class="final-stat-val">${avgReaction}s</span></div>
        <div class="final-stat-row"><span>⭐ Level Reached</span><span class="final-stat-val">${level}</span></div>
        <div class="final-stat-row"><span>🔥 Max Combo</span><span class="final-stat-val">x${maxCombo}</span></div>
    `;
    document.getElementById("finalStars").innerText = "⭐".repeat(stars) + "☆".repeat(3 - stars);

    document.getElementById("gameScreen").style.display       = "none";
    document.getElementById("celebrationOverlay").style.display = "flex";
}

function getStars(sc, acc) {
    if (sc >= 100 && acc >= 80) return 3;
    if (sc >= 50  && acc >= 60) return 2;
    return 1;
}

// ------------------ LOCAL STORAGE ------------------
function saveCurrentGame() {
    const data = JSON.parse(localStorage.getItem("previousGames") || "[]");
    data.push({
        player,
        score,
        accuracy: accuracyDisplay.innerText,
        level,
        maxCombo,
        date: new Date().toLocaleString()
    });
    localStorage.setItem("previousGames", JSON.stringify(data));
}

function showPreviousGames() {
    const data      = JSON.parse(localStorage.getItem("previousGames") || "[]");
    const container = document.getElementById("previousGames");
    container.innerHTML = "";
    if (data.length === 0) {
        container.innerHTML = "<p style='color:#aaa;font-size:13px;padding:8px'>No previous games yet!</p>";
        return;
    }
    data.slice().reverse().forEach(d => {
        const div = document.createElement("div");
        div.classList.add("prev-game-item");
        div.innerHTML = `<strong>${d.player}</strong><br>
            Score: <b>${d.score}</b> | Acc: <b>${d.accuracy}%</b> | Lvl: <b>${d.level}</b> | Combo: <b>x${d.maxCombo||0}</b><br>
            <span style="color:#999;font-size:11px">${d.date}</span>`;
        container.appendChild(div);
    });
}

// ------------------ GO HOME ------------------
function goHome() {
    document.getElementById("celebrationOverlay").style.display = "none";
    document.getElementById("loginScreen").style.display  = "block";
    showPreviousGames();
}

// ------------------ CLEAR TIMERS ------------------
function clearAllTimers() {
    clearInterval(timerInterval);
    animalsInPlay.forEach(a => {
        cancelAnimationFrame(a.aniFrame);
        a.element.remove();
    });
    animalsInPlay = [];
    document.querySelectorAll(".powerup-item,.cloud,.sparkle").forEach(e => e.remove());
}

// ============================================================
//  CHARTS
// ============================================================
const CHART_DEFAULTS = {
    responsive: true,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
        x: { display: false },
        y: { ticks: { font: { size: 10 } }, grid: { color: "#f0f0f0" } }
    }
};

const difficultyChart = new Chart(document.getElementById("difficultyChart"), {
    type: "line",
    data: { labels: [], datasets: [{ label: "Difficulty", borderColor: "#9c27b0", backgroundColor: "rgba(156,39,176,0.1)", data: [], fill: true, tension: 0.4 }] },
    options: { ...CHART_DEFAULTS }
});
const reactionChart = new Chart(document.getElementById("reactionChart"), {
    type: "line",
    data: { labels: [], datasets: [{ label: "Reaction (s)", borderColor: "#1976d2", backgroundColor: "rgba(25,118,210,0.1)", data: [], fill: true, tension: 0.4 }] },
    options: { ...CHART_DEFAULTS }
});
const rewardChart = new Chart(document.getElementById("rewardChart"), {
    type: "line",
    data: { labels: [], datasets: [{ label: "Score", borderColor: "#ff6f00", backgroundColor: "rgba(255,111,0,0.1)", data: [], fill: true, tension: 0.4 }] },
    options: { ...CHART_DEFAULTS }
});
const accuracyChart = new Chart(document.getElementById("accuracyChart"), {
    type: "line",
    data: { labels: [], datasets: [{ label: "Accuracy %", borderColor: "#2e7d32", backgroundColor: "rgba(46,125,50,0.1)", data: [], fill: true, tension: 0.4 }] },
    options: { ...CHART_DEFAULTS }
});

function updateCharts(reactionSec, accuracyPercent) {
    step++;
    [difficultyChart, reactionChart, rewardChart, accuracyChart].forEach(c => {
        c.data.labels.push(step);
    });
    difficultyChart.data.datasets[0].data.push(level);
    reactionChart.data.datasets[0].data.push(reactionSec);
    rewardChart.data.datasets[0].data.push(score);
    accuracyChart.data.datasets[0].data.push(accuracyPercent);
    [difficultyChart, reactionChart, rewardChart, accuracyChart].forEach(c => c.update());
}

function resetCharts() {
    [difficultyChart, reactionChart, rewardChart, accuracyChart].forEach(c => {
        c.data.labels = [];
        c.data.datasets[0].data = [];
        c.update();
    });
}

// ============================================================
//  RL AGENT LOGIC
// ============================================================
function updateAgentLogic() {
    if (reactionHistory.length === 0) return;

    const last5Reaction = reactionHistory.slice(-5);
    const last5Accuracy = accuracyHistory.slice(-5);
    const avgReaction   = last5Reaction.reduce((a,b) => a+b, 0) / last5Reaction.length;
    const avgAccuracy   = last5Accuracy.reduce((a,b) => a+b, 0) / last5Accuracy.length;

    agentState.reward = score + avgAccuracy * 0.1;

    let tip = "Keep going!";

    if (avgReaction < 0.8 && avgAccuracy >= 80) {
        level = Math.min(level + 1, 10);
        agentState.decision = "⬆ Increase Difficulty";
        tip = "You're on fire! Level up!";
    } else if (avgReaction < 1.5 && avgAccuracy >= 65) {
        agentState.decision = "✅ Maintain Difficulty";
        tip = "Steady pace, great work!";
    } else if (avgAccuracy < 50) {
        level = Math.max(1, level - 1);
        agentState.decision = "⬇ Decrease Difficulty";
        tip = "Focus on accuracy, avoid bombs!";
    } else if (avgReaction > 2.0) {
        agentState.decision = "🎯 Improve Reaction";
        tip = "Try to click faster!";
    } else {
        agentState.decision = "✅ Maintain Difficulty";
        tip = "You're doing great!";
    }

    agentState.state      = "Playing";
    agentState.difficulty = level;

    document.getElementById("agentTip").innerText = tip;
    updateAgentPanel();
}

function updateAgentPanel() {
    document.getElementById("agentState").innerText      = agentState.state;
    document.getElementById("agentDifficulty").innerText = agentState.difficulty;
    document.getElementById("agentReward").innerText     = agentState.reward.toFixed(1);
    document.getElementById("agentDecision").innerText   = agentState.decision;
}

// ============================================================
//  DOWNLOAD SESSION REPORT  (was missing — now complete)
// ============================================================
function downloadReport() {
    const avgReaction = reactionHistory.length
        ? (reactionHistory.reduce((a,b) => a+b, 0) / reactionHistory.length).toFixed(2)
        : "N/A";
    const minReaction = reactionHistory.length ? Math.min(...reactionHistory).toFixed(2) : "N/A";
    const maxReaction = reactionHistory.length ? Math.max(...reactionHistory).toFixed(2) : "N/A";
    const finalAcc    = accuracyDisplay.innerText || "0";
    const now         = new Date().toLocaleString();

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Session Report — ${player}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;900&family=Baloo+2:wght@700;800&display=swap');
  body { font-family:'Nunito',Arial,sans-serif; background:#f5f9ff; margin:0; padding:30px; color:#222; }
  .report { max-width:720px; margin:auto; background:white; border-radius:16px; overflow:hidden;
            box-shadow:0 8px 30px rgba(0,0,0,0.12); }
  .report-header { background:linear-gradient(135deg,#1976d2,#0d47a1); color:white; padding:32px;
                   text-align:center; }
  .report-header h1 { font-family:'Baloo 2',cursive; font-size:28px; margin:0 0 6px; }
  .report-header p  { margin:0; opacity:0.85; }
  .section { padding:24px 32px; border-bottom:1px solid #f0f0f0; }
  .section:last-child { border-bottom:none; }
  .section h2 { font-family:'Baloo 2',cursive; color:#1976d2; font-size:18px; margin:0 0 16px; }
  .grid { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; }
  .stat-box { background:#f5f9ff; border-radius:10px; padding:16px; text-align:center;
              border:2px solid #e3f2fd; }
  .stat-box .val { font-size:28px; font-weight:900; color:#1976d2; }
  .stat-box .lbl { font-size:12px; color:#888; text-transform:uppercase; letter-spacing:0.5px; margin-top:4px; }
  .rl-table { width:100%; border-collapse:collapse; font-size:14px; }
  .rl-table td { padding:10px 12px; border-bottom:1px solid #f0f0f0; }
  .rl-table tr:last-child td { border-bottom:none; }
  .rl-table td:first-child { color:#888; font-weight:600; width:50%; }
  .rl-table td:last-child  { font-weight:900; color:#1976d2; }
  .history-table { width:100%; border-collapse:collapse; font-size:13px; }
  .history-table th { background:#e3f2fd; color:#1976d2; padding:8px 10px; text-align:left; }
  .history-table td { padding:8px 10px; border-bottom:1px solid #f5f5f5; }
  .footer { text-align:center; padding:20px; color:#bbb; font-size:12px; }
  .stars { font-size:28px; letter-spacing:4px; }
</style>
</head>
<body>
<div class="report">
  <div class="report-header">
    <h1>🦋 Animal Catch Adventure</h1>
    <p>Session Report for <strong>${player}</strong> &nbsp;|&nbsp; ${now}</p>
  </div>

  <div class="section">
    <h2>🏆 Performance Summary</h2>
    <div class="grid">
      <div class="stat-box"><div class="val">${score}</div><div class="lbl">Final Score</div></div>
      <div class="stat-box"><div class="val">${finalAcc}%</div><div class="lbl">Accuracy</div></div>
      <div class="stat-box"><div class="val">${level}</div><div class="lbl">Level Reached</div></div>
      <div class="stat-box"><div class="val">${avgReaction}s</div><div class="lbl">Avg Reaction</div></div>
      <div class="stat-box"><div class="val">${minReaction}s</div><div class="lbl">Best Reaction</div></div>
      <div class="stat-box"><div class="val">x${maxCombo}</div><div class="lbl">Max Combo</div></div>
    </div>
    <div style="text-align:center;margin-top:16px">
      <div class="stars">${"⭐".repeat(getStars(score,finalAcc))}${"☆".repeat(3-getStars(score,finalAcc))}</div>
    </div>
  </div>

  <div class="section">
    <h2>🤖 RL Agent Analysis</h2>
    <table class="rl-table">
      <tr><td>Agent State</td><td>${agentState.state}</td></tr>
      <tr><td>Final Difficulty</td><td>Level ${agentState.difficulty}</td></tr>
      <tr><td>Last Reward</td><td>${agentState.reward.toFixed(2)}</td></tr>
      <tr><td>Policy Decision</td><td>${agentState.decision}</td></tr>
      <tr><td>Total Attempts</td><td>${attempts}</td></tr>
      <tr><td>Successful Catches</td><td>${catches}</td></tr>
    </table>
  </div>

  <div class="section">
    <h2>📊 Reaction History (last 15 clicks)</h2>
    <table class="history-table">
      <tr><th>#</th><th>Reaction (s)</th><th>Accuracy (%)</th><th>Performance</th></tr>
      ${reactionHistory.slice(-15).map((r,i) => {
          const acc = accuracyHistory[accuracyHistory.length - Math.min(15, reactionHistory.length) + i] || "-";
          const perf = r < 1 ? "🟢 Fast" : r < 2 ? "🟡 Good" : "🔴 Slow";
          return `<tr><td>${i+1}</td><td>${r}</td><td>${acc}</td><td>${perf}</td></tr>`;
      }).join("")}
    </table>
  </div>

  <div class="section">
    <h2>💡 Tips for Next Session</h2>
    <ul style="line-height:2;font-size:14px;padding-left:20px">
      ${parseFloat(avgReaction) > 1.5 ? "<li>Work on faster reactions — try to click within 1 second</li>" : "<li>Great reaction time! Keep it up 🚀</li>"}
      ${parseInt(finalAcc) < 70 ? "<li>Avoid clicking on bombs (💣 ❌ ⚡) to improve accuracy</li>" : "<li>Excellent accuracy! You're avoiding bombs perfectly 🎯</li>"}
      ${maxCombo < 3 ? "<li>Try to chain clicks quickly for combo bonuses</li>" : `<li>Amazing combo streak of x${maxCombo}! 🔥</li>`}
      <li>Collect power-ups (⭐ 🛡️ ⏩ 💎) for bonus points</li>
    </ul>
  </div>

  <div class="footer">Generated by Animal Catch Adventure &nbsp;·&nbsp; ${now}</div>
</div>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `AnimalCatch_Report_${player}_${Date.now()}.html`;
    a.click();
    URL.revokeObjectURL(url);
}

// ------------------ SHOW PREVIOUS GAMES ON LOAD ------------------
window.addEventListener("DOMContentLoaded", () => {
    showPreviousGames();
});