(() => {
  window.__gameError = null;
  window.addEventListener("error", (event) => {
    window.__gameError = `${event.message} at ${event.filename}:${event.lineno}`;
  });

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const pHealthEl = document.getElementById("p-health");
  const eHealthEl = document.getElementById("e-health");
  const pNameEl = document.getElementById("p-name");
  const eNameEl = document.getElementById("e-name");
  const timerEl = document.getElementById("timer");
  const roundEl = document.getElementById("round");
  const bannerTitleEl = document.getElementById("banner-title");
  const bannerSubEl = document.getElementById("banner-sub");
  const bannerEl = document.getElementById("banner");
  const battleUI = document.getElementById("battle-ui");
  const menuUI = document.getElementById("menu-ui");
  const titleScreen = document.getElementById("title-screen");
  const selectScreen = document.getElementById("select-screen");
  const selectGrid = document.getElementById("select-grid");
  const startButton = document.getElementById("start-button");
  const backButton = document.getElementById("back-button");
  const controlButtons = Array.from(document.querySelectorAll("#controls button"));

  const W = 960;
  const H = 540;
  const GROUND_Y = 430;
  const FLOOR_H = 26;
  const GRAVITY = 2000;
  const MAX_HEALTH = 100;
  const ROUND_TIME = 99;
  const GENERATED_SPRITE_SRC = "assets/ninja-sprite-sheet-gpt-image-2-alpha.png";
  const BACKGROUND_SRC = "assets/edo-castle-town-night.png";
  const TITLE_SRC = "assets/title-screen.png";
  const SELECT_ROSTER_SRC = "assets/select-roster-sheet.png";
  const AUDIO = {
    bgm: "assets/BGM.mp3",
    attackHit: "assets/ATTACK1.mp3",
    attackPress: "assets/ATTACK2.mp3",
    jinAttack: "assets/JIN-ATTACK.mp3",
    jinDamage: "assets/JIN-DAMEGE.mp3",
    shaoranAttack: "assets/SHAORAN-ATTACK.mp3",
    shaoranDamage: "assets/SHAORAN-DAMEGE.mp3",
    victory: "assets/勝利サウンド.mp3",
  };

  const spriteSheet = new Image();
  const backgroundImage = new Image();
  const titleImage = new Image();
  const bgmAudio = new Audio(AUDIO.bgm);
  const attackHitAudio = new Audio(AUDIO.attackHit);
  const attackPressAudio = new Audio(AUDIO.attackPress);
  const jinAttackAudio = new Audio(AUDIO.jinAttack);
  const jinDamageAudio = new Audio(AUDIO.jinDamage);
  const shaoranAttackAudio = new Audio(AUDIO.shaoranAttack);
  const shaoranDamageAudio = new Audio(AUDIO.shaoranDamage);
  const victoryAudio = new Audio(AUDIO.victory);
  const selectCards = [];
  const generatedSpriteBanks = [{}, {}];
  let generatedSpritesReady = false;
  let backgroundReady = false;
  let audioUnlocked = false;
  let scene = "title";
  let currentSelection = 0;
  let menuTime = 0;

  bgmAudio.loop = true;
  bgmAudio.preload = "auto";
  bgmAudio.volume = 0.21;
  [attackHitAudio, attackPressAudio, jinAttackAudio, jinDamageAudio, shaoranAttackAudio, shaoranDamageAudio, victoryAudio].forEach((audio) => {
    audio.preload = "auto";
    audio.volume = 0.75;
  });
  victoryAudio.volume = 0.9;

  const attackConfig = {
    weak: { damage: 5, startup: 2, active: 2, recovery: 5, range: 38, height: 30, push: 7, stun: 0.12 },
    strong: { damage: 16, startup: 7, active: 5, recovery: 22, range: 60, height: 42, push: 14, stun: 0.22 },
  };

  const keyMap = new Map([
    ["ArrowLeft", "left"],
    ["KeyA", "left"],
    ["ArrowRight", "right"],
    ["KeyD", "right"],
    ["ArrowUp", "jump"],
    ["KeyW", "jump"],
    ["Space", "jump"],
    ["ArrowDown", "down"],
    ["KeyS", "down"],
    ["KeyJ", "weak"],
    ["KeyL", "strong"],
  ]);

  const input = {
    left: false,
    right: false,
    jumpHeld: false,
    down: false,
    weakQueued: false,
    strongQueued: false,
  };

  const pointerState = {
    left: false,
    right: false,
    down: false,
  };

  const characters = [
    {
      name: "JIN",
      hair: "#1e2730",
      hairAlt: "#313b46",
      top: "#1f2a33",
      topAlt: "#38434c",
      bottom: "#151d25",
      skin: "#ffd9c5",
      accent: "#c8c8c8",
    },
    {
      name: "SHAORAN",
      hair: "#f47f4f",
      hairAlt: "#ffb06b",
      top: "#dfad23",
      topAlt: "#f2cf4b",
      bottom: "#333638",
      skin: "#ffd2c0",
      accent: "#ffffff",
    },
  ];

  const spriteColumns = {
    idle: [0],
    walk: [2, 3],
    jump: [4],
    crouch: [5],
    weak: [6],
    mid: [7],
    strong: [8],
    hit: [9],
    ko: [9],
  };

  const world = {
    time: 0,
    round: 1,
    roundClock: ROUND_TIME,
    startDelay: 1.2,
    over: false,
    overDelay: 0,
    message: "FIGHT",
    messageSub: "移動: A/D または ←/→　ジャンプ: W/↑/Space　しゃがみ: S/↓　攻撃: J弱 L強",
    shake: 0,
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function shouldPlayRandom() {
    return Math.random() < 0.1;
  }

  function playOneShot(audio) {
    const clip = audio.cloneNode();
    clip.volume = audio.volume;
    clip.play().catch(() => {});
  }

  function playRandomCharacterSound(fighter, kind) {
    if (!shouldPlayRandom()) return;
    const audio = fighter.index === 0
      ? kind === "attack" ? jinAttackAudio : jinDamageAudio
      : kind === "attack" ? shaoranAttackAudio : shaoranDamageAudio;
    playOneShot(audio);
  }

  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
  }

  function requestMobileImmersiveMode() {
    const isTouchDevice = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
    if (!isTouchDevice) return;

    const root = document.documentElement;
    if (!document.fullscreenElement && root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    }

    if (screen.orientation && screen.orientation.lock) {
      screen.orientation.lock("landscape").catch(() => {});
    }
  }

  function startBattleBgm() {
    unlockAudio();
    bgmAudio.currentTime = 0;
    bgmAudio.play().catch(() => {});
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function setScene(nextScene) {
    scene = nextScene;
    titleScreen.classList.toggle("hidden", nextScene !== "title");
    selectScreen.classList.toggle("hidden", nextScene !== "select");
    battleUI.classList.toggle("hidden", nextScene === "title" || nextScene === "select");
    menuUI.classList.toggle("hidden", nextScene === "fight");
    if (nextScene === "fight") {
      bannerEl.style.display = "block";
    }
  }

  function buildSelectRoster() {
    if (!selectGrid) return;
    selectGrid.innerHTML = "";
    selectCards.length = 0;

    const roster = [
      { index: 0, label: "JIN", locked: false, row: 0, col: 0 },
      { index: 1, label: "SHAORAN", locked: false, row: 0, col: 1 },
      { index: 2, label: "LOCKED", locked: true, row: 0, col: 2 },
      { index: 3, label: "LOCKED", locked: true, row: 0, col: 3 },
      { index: 4, label: "LOCKED", locked: true, row: 1, col: 0 },
      { index: 5, label: "LOCKED", locked: true, row: 1, col: 1 },
      { index: 6, label: "LOCKED", locked: true, row: 1, col: 2 },
      { index: 7, label: "LOCKED", locked: true, row: 1, col: 3 },
    ];

    roster.forEach((entry, slot) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `select-entry ${entry.locked ? "locked" : "enabled"}`;
      card.dataset.character = String(entry.index);
      card.dataset.row = String(entry.row);
      card.dataset.col = String(entry.col);
      card.dataset.slot = String(slot);
      const hue = (entry.index * 62 + slot * 23) % 360;
      card.style.background = `
        radial-gradient(circle at 50% 25%, hsla(${hue}, 90%, 68%, 0.22), transparent 40%),
        linear-gradient(180deg, hsla(${hue}, 65%, 22%, 0.92), hsla(${(hue + 18) % 360}, 52%, 12%, 0.9))
      `;
      card.innerHTML = `
        <span class="portrait" aria-hidden="true"></span>
        <span class="label">${entry.label}</span>
        <span class="sub">${entry.locked ? "not selectable" : "press to fight"}</span>
      `;
      if (entry.locked) {
        card.disabled = true;
        card.setAttribute("aria-disabled", "true");
      } else {
        card.addEventListener("click", () => {
          unlockAudio();
          startFightFromSelection(entry.index);
        });
      }
      selectGrid.appendChild(card);
      selectCards.push(card);
    });

    refreshSelectRoster();
  }

  function refreshSelectRoster() {
    selectCards.forEach((card) => {
      const row = Number(card.dataset.row);
      const col = Number(card.dataset.col);
      const portraitEl = card.querySelector(".portrait");
      portraitEl.style.backgroundImage = `url("${SELECT_ROSTER_SRC}")`;
      portraitEl.style.backgroundSize = "400% 200%";
      portraitEl.style.backgroundPosition = `${(col / 3) * 100}% ${(row / 1) * 100}%`;
      portraitEl.style.backgroundRepeat = "no-repeat";

      const labelEl = card.querySelector(".label");
      labelEl.textContent = card.classList.contains("locked") ? "LOCKED" : (col === 0 ? "JIN" : "SHAORAN");
    });
  }

  function openTitleScreen() {
    menuTime = 0;
    setScene("title");
    bannerEl.style.display = "none";
  }

  function openSelectScreen() {
    menuTime = 0;
    requestMobileImmersiveMode();
    buildSelectRoster();
    refreshSelectRoster();
    setScene("select");
  }

  function startFightFromSelection(index) {
    currentSelection = index;
    ensureGeneratedSprites();
    requestMobileImmersiveMode();
    setScene("fight");
    resetFight({ instant: true });
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function removeGreenBackground(targetCanvas) {
    const g = targetCanvas.getContext("2d");
    const image = g.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const green = data[i + 1];
      const b = data[i + 2];
      if (green > 145 && r < 85 && b < 95) {
        data[i + 3] = 0;
      }
    }
    g.putImageData(image, 0, 0);
  }

  function cropGeneratedFrame(row, column) {
    const sheetW = spriteSheet.naturalWidth || spriteSheet.width;
    const cellW = sheetW / 10;
    const sx = Math.max(0, Math.round(column * cellW + 2));
    const sw = Math.round(cellW - 4);
    const sy = row === 0 ? 84 : 465;
    const sh = row === 0 ? 325 : 330;
    const frame = makeCanvas(sw, sh);
    const g = frame.getContext("2d");
    g.drawImage(spriteSheet, sx, sy, sw, sh, 0, 0, sw, sh);
    return frame;
  }

  function buildGeneratedSprites() {
    for (let row = 0; row < 2; row += 1) {
      for (const [state, columns] of Object.entries(spriteColumns)) {
        generatedSpriteBanks[row][state] = columns.map((column) => cropGeneratedFrame(row, column));
      }
    }
    generatedSpritesReady = true;
  }

  function ensureGeneratedSprites() {
    if (generatedSpritesReady) return true;
    if (!spriteSheet.complete || !spriteSheet.naturalWidth) return false;
    try {
      buildGeneratedSprites();
    } catch (error) {
      window.__gameError = error && error.stack ? error.stack : String(error);
      return false;
    }
    return generatedSpritesReady;
  }

  window.__gameDebug = () => ({
    scene,
    currentSelection,
    generatedSpritesReady,
    sheetWidth: spriteSheet.naturalWidth || spriteSheet.width || 0,
    sheetHeight: spriteSheet.naturalHeight || spriteSheet.height || 0,
    audioUnlocked,
    bgmPaused: bgmAudio.paused,
    bgmTime: Number.isFinite(bgmAudio.currentTime) ? bgmAudio.currentTime : 0,
    jinIdleFrames: generatedSpriteBanks[0].idle ? generatedSpriteBanks[0].idle.length : 0,
    shaoranIdleFrames: generatedSpriteBanks[1].idle ? generatedSpriteBanks[1].idle.length : 0,
    timer: Math.ceil(world.roundClock),
    playerName: player.name,
    cpuName: cpu.name,
    player: { x: player.x, y: player.y, state: fighterState(player) },
    cpu: { x: cpu.x, y: cpu.y, state: fighterState(cpu) },
  });

  function drawLimb(g, x1, y1, x2, y2, width, color) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  function drawCircle(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  function drawRoundRect(g, x, y, w, h, r, color) {
    g.fillStyle = color;
    g.beginPath();
    const radius = Math.min(r, w / 2, h / 2);
    g.moveTo(x + radius, y);
    g.lineTo(x + w - radius, y);
    g.arcTo(x + w, y, x + w, y + radius, radius);
    g.lineTo(x + w, y + h - radius);
    g.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    g.lineTo(x + radius, y + h);
    g.arcTo(x, y + h, x, y + h - radius, radius);
    g.lineTo(x, y + radius);
    g.arcTo(x, y, x + radius, y, radius);
    g.fill();
  }

  function poseFor(action, t) {
    const frames = {
      idle: [
        { bob: 0, lean: -0.03, arm: -0.15, armBack: 0.18, leg: 0.1, legBack: -0.16, hair: 0, crouch: 0 },
        { bob: 1, lean: 0, arm: -0.1, armBack: 0.12, leg: 0.05, legBack: -0.08, hair: 0.04, crouch: 0 },
        { bob: 0, lean: 0.03, arm: -0.12, armBack: 0.15, leg: 0.12, legBack: -0.12, hair: 0, crouch: 0 },
        { bob: -1, lean: 0, arm: -0.08, armBack: 0.1, leg: 0.04, legBack: -0.06, hair: -0.03, crouch: 0 },
      ],
      walk: [
        { bob: 0, lean: 0.02, arm: -0.55, armBack: 0.45, leg: 0.56, legBack: -0.5, hair: 0.02, crouch: 0 },
        { bob: 1, lean: 0.06, arm: -0.35, armBack: 0.28, leg: 0.3, legBack: -0.25, hair: 0.06, crouch: 0 },
        { bob: 0, lean: 0.02, arm: -0.05, armBack: 0.08, leg: 0.03, legBack: -0.03, hair: 0.02, crouch: 0 },
        { bob: -1, lean: -0.05, arm: 0.22, armBack: -0.25, leg: -0.24, legBack: 0.26, hair: -0.03, crouch: 0 },
        { bob: 0, lean: -0.07, arm: 0.48, armBack: -0.5, leg: -0.45, legBack: 0.52, hair: -0.06, crouch: 0 },
        { bob: 1, lean: -0.03, arm: 0.2, armBack: -0.22, leg: -0.18, legBack: 0.2, hair: 0, crouch: 0 },
      ],
      jump: [
        { bob: -5, lean: -0.04, arm: -0.62, armBack: -0.42, leg: 0.72, legBack: 0.48, hair: -0.03, crouch: 0 },
        { bob: -7, lean: 0.03, arm: -0.5, armBack: -0.3, leg: 0.82, legBack: 0.58, hair: 0.05, crouch: 0 },
      ],
      crouch: [
        { bob: 8, lean: 0.02, arm: -0.3, armBack: 0.08, leg: 0.12, legBack: -0.04, hair: 0.02, crouch: 1 },
        { bob: 7, lean: 0.03, arm: -0.24, armBack: 0.12, leg: 0.06, legBack: -0.02, hair: -0.02, crouch: 1 },
      ],
      weak: [
        { bob: 0, lean: -0.05, arm: 0.2, armBack: -0.1, leg: 0.02, legBack: -0.12, hair: 0, crouch: 0 },
        { bob: 0, lean: -0.02, arm: 0.62, armBack: -0.2, leg: -0.02, legBack: -0.14, hair: 0.03, crouch: 0 },
        { bob: 0, lean: 0.06, arm: 0.88, armBack: -0.28, leg: 0.06, legBack: -0.1, hair: 0.06, crouch: 0 },
        { bob: 0, lean: 0.02, arm: 0.24, armBack: -0.12, leg: 0.02, legBack: -0.08, hair: 0, crouch: 0 },
      ],
      mid: [
        { bob: 0, lean: -0.04, arm: 0.3, armBack: -0.18, leg: 0.05, legBack: -0.14, hair: 0, crouch: 0 },
        { bob: 0, lean: 0.03, arm: 0.75, armBack: -0.26, leg: 0.1, legBack: -0.12, hair: 0.04, crouch: 0 },
        { bob: 0, lean: 0.08, arm: 1.06, armBack: -0.34, leg: 0.12, legBack: -0.08, hair: 0.1, crouch: 0 },
        { bob: 0, lean: 0.03, arm: 0.5, armBack: -0.2, leg: 0.06, legBack: -0.1, hair: 0.03, crouch: 0 },
        { bob: 0, lean: 0, arm: 0.16, armBack: -0.12, leg: 0.02, legBack: -0.08, hair: 0, crouch: 0 },
      ],
      strong: [
        { bob: 0, lean: -0.1, arm: 0.5, armBack: -0.3, leg: 0.1, legBack: -0.12, hair: 0, crouch: 0 },
        { bob: 0, lean: -0.02, arm: 0.98, armBack: -0.34, leg: 0.18, legBack: -0.08, hair: 0.08, crouch: 0 },
        { bob: 0, lean: 0.12, arm: 1.22, armBack: -0.42, leg: 0.22, legBack: -0.06, hair: 0.14, crouch: 0 },
        { bob: 0, lean: 0.18, arm: 1.0, armBack: -0.18, leg: 0.2, legBack: -0.1, hair: 0.14, crouch: 0 },
        { bob: 0, lean: 0.08, arm: 0.56, armBack: -0.14, leg: 0.08, legBack: -0.1, hair: 0.04, crouch: 0 },
        { bob: 0, lean: 0.02, arm: 0.18, armBack: -0.08, leg: 0.02, legBack: -0.08, hair: 0, crouch: 0 },
      ],
      hit: [
        { bob: -1, lean: -0.15, arm: -0.6, armBack: -0.5, leg: 0.35, legBack: 0.1, hair: -0.08, crouch: 0 },
        { bob: 0, lean: -0.2, arm: -0.3, armBack: -0.2, leg: 0.18, legBack: 0.05, hair: -0.03, crouch: 0 },
      ],
      ko: [
        { bob: 10, lean: 0.62, arm: -0.8, armBack: 0.6, leg: 0.9, legBack: -0.4, hair: -0.25, crouch: 0 },
        { bob: 12, lean: 0.72, arm: -0.9, armBack: 0.7, leg: 1.0, legBack: -0.5, hair: -0.32, crouch: 0 },
        { bob: 13, lean: 0.74, arm: -1.0, armBack: 0.8, leg: 1.08, legBack: -0.6, hair: -0.35, crouch: 0 },
        { bob: 13, lean: 0.75, arm: -1.0, armBack: 0.8, leg: 1.08, legBack: -0.6, hair: -0.35, crouch: 0 },
      ],
    }[action];

    const idx = Math.floor(t) % frames.length;
    const next = (idx + 1) % frames.length;
    const f = t - Math.floor(t);
    return {
      bob: lerp(frames[idx].bob, frames[next].bob, f),
      lean: lerp(frames[idx].lean, frames[next].lean, f),
      arm: lerp(frames[idx].arm, frames[next].arm, f),
      armBack: lerp(frames[idx].armBack, frames[next].armBack, f),
      leg: lerp(frames[idx].leg, frames[next].leg, f),
      legBack: lerp(frames[idx].legBack, frames[next].legBack, f),
      hair: lerp(frames[idx].hair, frames[next].hair, f),
      crouch: lerp(frames[idx].crouch, frames[next].crouch, f),
    };
  }

  function renderCharacter(g, cfg, action, frameIndex) {
    const pose = poseFor(action, frameIndex + (action === "walk" ? 0.25 : 0));
    const bob = pose.bob + (action === "walk" ? Math.sin(frameIndex * 0.9) * 1.5 : 0);
    const crouch = pose.crouch;
    const lean = pose.lean;
    const armF = pose.arm;
    const armB = pose.armBack;
    const legF = pose.leg;
    const legB = pose.legBack;

    g.save();
    g.translate(0, bob);
    g.rotate(lean);

    // shadow
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.ellipse(0, 15, 24, 7, 0, 0, Math.PI * 2);
    g.fill();

    // legs
    const hipY = crouch ? -16 : -10;
    const kneeY = crouch ? 11 : 18;
    drawLimb(g, -4, hipY, -14 - legB * 14, kneeY, 8, cfg.bottom);
    drawLimb(g, 4, hipY, 15 + legF * 14, kneeY, 8, cfg.bottom);
    drawCircle(g, -14 - legB * 14, kneeY, 4, cfg.bottom);
    drawCircle(g, 15 + legF * 14, kneeY, 4, cfg.bottom);

    // hips and torso
    drawRoundRect(g, -15, crouch ? -36 : -50, 30, crouch ? 28 : 38, 10, cfg.bottom);
    drawRoundRect(g, -14, crouch ? -62 : -74, 28, crouch ? 22 : 30, 9, cfg.top);
    drawRoundRect(g, -12, crouch ? -58 : -70, 24, crouch ? 12 : 16, 7, cfg.topAlt);

    // neck and head
    drawCircle(g, 0, crouch ? -74 : -88, 13, cfg.skin);
    drawCircle(g, 0, crouch ? -86 : -98, 18, cfg.skin);

    // hair back
    g.fillStyle = cfg.hair;
    g.beginPath();
    g.moveTo(-16, crouch ? -94 : -108);
    g.quadraticCurveTo(-26, crouch ? -70 : -82, -10, crouch ? -38 : -52);
    g.quadraticCurveTo(0, crouch ? -32 : -46, 10, crouch ? -38 : -52);
    g.quadraticCurveTo(26, crouch ? -70 : -84, 16, crouch ? -96 : -110);
    g.closePath();
    g.fill();

    // hair front fringe
    g.fillStyle = cfg.hairAlt;
    g.beginPath();
    g.ellipse(-4, crouch ? -92 : -101, 14, 10, -0.2, 0, Math.PI * 2);
    g.ellipse(10, crouch ? -90 : -100, 10, 8, 0.3, 0, Math.PI * 2);
    g.fill();

    // face
    drawCircle(g, -4, crouch ? -86 : -97, 1.8, "#1b2230");
    drawCircle(g, 6, crouch ? -86 : -97, 1.8, "#1b2230");
    g.strokeStyle = "#7a4f5c";
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(1, crouch ? -82 : -94, 4.2, 0.05 * Math.PI, 0.95 * Math.PI);
    g.stroke();

    // arms
    const shoulderY = crouch ? -60 : -66;
    drawLimb(g, -10, shoulderY, -24 - armB * 18, shoulderY + 18, 6, cfg.skin);
    drawLimb(g, 10, shoulderY, 22 + armF * 20, shoulderY + 16, 6, cfg.skin);
    drawCircle(g, -24 - armB * 18, shoulderY + 18, 3.5, cfg.skin);
    drawCircle(g, 22 + armF * 20, shoulderY + 16, 3.5, cfg.skin);

    // hand glow for attacks
    if (action === "weak" || action === "mid" || action === "strong") {
      const reach = action === "weak" ? 8 : action === "mid" ? 15 : 22;
      const size = action === "weak" ? 3.5 : action === "mid" ? 4.5 : 5.5;
      drawCircle(g, 22 + armF * 20 + reach, shoulderY + 16, size, cfg.accent);
    }

    g.restore();
  }

  function makeSpriteFrame(cfg, action, frameIndex) {
    const canvas = makeCanvas(128, 160);
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, 128, 160);
    g.translate(64, 124);
    renderCharacter(g, cfg, action, frameIndex);
    return canvas;
  }

  function buildSpriteBank(cfg) {
    const framesPerAction = {
      idle: 1,
      walk: 6,
      jump: 2,
      crouch: 2,
      weak: 4,
      mid: 5,
      strong: 6,
      hit: 2,
      ko: 4,
    };
    const bank = {};
    for (const [action, count] of Object.entries(framesPerAction)) {
      bank[action] = Array.from({ length: count }, (_, i) => makeSpriteFrame(cfg, action, i));
    }
    return bank;
  }

  const spriteBanks = characters.map((cfg) => buildSpriteBank(cfg));

  function makeFighter(index, side) {
    const leftSide = side === "left";
    return {
      index,
      name: characters[index].name,
      x: leftSide ? 248 : 710,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      w: 52,
      h: 100,
      facing: leftSide ? 1 : -1,
      health: MAX_HEALTH,
      grounded: true,
      crouching: false,
      jumping: false,
      animTime: 0,
      moveTime: 0,
      attack: null,
      attackFrame: 0,
      attackCooldown: 0,
      hitstun: 0,
      invuln: 0,
      flash: 0,
      ko: false,
      airControl: 0,
      queued: null,
      aiThink: 0,
      aiJump: 0,
      walkAnim: 0,
    };
  }

  let player = makeFighter(0, "left");
  let cpu = makeFighter(1, "right");

  function resetFight(options = {}) {
    const instant = !!options.instant;
    ensureGeneratedSprites();
    const playerIndex = currentSelection;
    const cpuIndex = playerIndex === 0 ? 1 : 0;
    player = makeFighter(playerIndex, "left");
    cpu = makeFighter(cpuIndex, "right");
    world.time = 0;
    world.roundClock = ROUND_TIME;
    world.startDelay = instant ? 0 : 1.2;
    world.over = false;
    world.overDelay = 0;
    world.message = "FIGHT";
    world.messageSub = "移動: A/D または ←/→　ジャンプ: W/↑/Space　しゃがみ: S/↓　攻撃: J弱 L強";
    world.shake = 0;
    timerEl.textContent = String(ROUND_TIME);
    roundEl.textContent = "ROUND 1";
    pNameEl.textContent = player.name;
    eNameEl.textContent = cpu.name;
    bannerTitleEl.textContent = "FIGHT";
    bannerSubEl.textContent = world.messageSub;
    bannerEl.style.display = instant ? "none" : "block";
    Object.assign(input, {
      left: false,
      right: false,
      jumpHeld: false,
      down: false,
      weakQueued: false,
      strongQueued: false,
    });
    pointerState.left = false;
    pointerState.right = false;
    pointerState.down = false;
    if (scene === "fight") {
      startBattleBgm();
    }
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }

  function syncMeters() {
    pHealthEl.style.transform = `scaleX(${clamp(player.health / MAX_HEALTH, 0, 1)})`;
    eHealthEl.style.transform = `scaleX(${clamp(cpu.health / MAX_HEALTH, 0, 1)})`;
  }

  function setMessage(title, sub) {
    world.message = title;
    world.messageSub = sub;
    bannerTitleEl.textContent = title;
    bannerSubEl.textContent = sub;
    bannerEl.style.display = "block";
  }

  function hideBannerIfReady() {
    if (!world.over && world.startDelay <= 0) {
      bannerEl.style.display = "none";
    }
  }

  function canAct(fighter) {
    return !fighter.ko && fighter.hitstun <= 0 && fighter.attackCooldown <= 0;
  }

  function startAttack(fighter, type) {
    const cfg = attackConfig[type];
    if (!cfg || !canAct(fighter)) {
      return false;
    }
    fighter.attack = {
      type,
      frame: 0,
      startup: cfg.startup,
      active: cfg.active,
      recovery: cfg.recovery,
      range: cfg.range,
      height: cfg.height,
      damage: cfg.damage,
      push: cfg.push,
      stun: cfg.stun,
      hitOnce: false,
    };
    playRandomCharacterSound(fighter, "attack");
    return true;
  }

  function fighterRect(fighter) {
    const bodyW = fighter.crouching ? 48 : 52;
    const bodyH = fighter.crouching ? 74 : 100;
    return {
      x: fighter.x - bodyW / 2,
      y: fighter.y - bodyH,
      w: bodyW,
      h: bodyH,
    };
  }

  function attackHitbox(attacker) {
    const cfg = attacker.attack;
    const reach = cfg.range;
    const boxW = reach;
    const boxH = cfg.height;
    const x = attacker.facing === 1 ? attacker.x + 22 : attacker.x - 22 - boxW;
    const y = attacker.y - (attacker.crouching ? 64 : 88);
    return { x, y, w: boxW, h: boxH };
  }

  function intersects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function applyHit(attacker, defender) {
    const cfg = attacker.attack;
    if (!cfg || cfg.hitOnce) return;
    const hitbox = attackHitbox(attacker);
    const target = fighterRect(defender);
    if (!intersects(hitbox, target)) return;

    cfg.hitOnce = true;
    defender.health = Math.max(0, defender.health - cfg.damage);
    defender.hitstun = cfg.stun;
    defender.invuln = 0.08;
    defender.flash = 0.2;
    defender.vx += attacker.facing * cfg.push * 5;
    defender.vy -= cfg.damage * 18;
    world.shake = Math.min(10, world.shake + cfg.damage * 0.35);
    playOneShot(attackHitAudio);
    playRandomCharacterSound(defender, "damage");

    if (defender.health <= 0) {
      defender.ko = true;
      defender.attack = null;
      defender.vx = 0;
      defender.vy = -120;
      world.over = true;
      world.overDelay = 2.5;
      playOneShot(victoryAudio);
      setMessage(attacker === player ? "あなたの勝ち！" : "あなたの負け", "Round resetting...");
    }
  }

  function queueAttack(type) {
    unlockAudio();
    playOneShot(attackPressAudio);
    if (type === "weak") input.weakQueued = true;
    if (type === "strong") input.strongQueued = true;
  }

  function updateFacing() {
    player.facing = player.x <= cpu.x ? 1 : -1;
    cpu.facing = cpu.x <= player.x ? 1 : -1;
  }

  function updateAI(dt) {
    const distance = player.x - cpu.x;
    const abs = Math.abs(distance);
    cpu.aiThink -= dt;
    cpu.aiJump -= dt;

    if (cpu.aiThink <= 0) {
      cpu.aiThink = 0.18 + Math.random() * 0.2;
      cpu.inputLeft = false;
      cpu.inputRight = false;
      cpu.inputJump = false;
      cpu.inputDown = false;

      if (!cpu.attack && cpu.hitstun <= 0) {
        if (abs > 180) {
          if (distance > 0) cpu.inputRight = true;
          else cpu.inputLeft = true;
        } else if (abs < 80) {
          if (distance > 0) cpu.inputLeft = true;
          else cpu.inputRight = true;
        }

      if (abs < 135 && cpu.attackCooldown <= 0) {
        const r = Math.random();
        if (r < 0.7) startAttack(cpu, "weak");
        else startAttack(cpu, "strong");
      }

        if (cpu.grounded && cpu.aiJump <= 0 && abs > 100 && abs < 220 && Math.random() < 0.1) {
          cpu.inputJump = true;
          cpu.aiJump = 1.1 + Math.random() * 1.1;
        }
      }
    }
  }

  function updateFighter(fighter, opponent, dt, control) {
    fighter.flash = Math.max(0, fighter.flash - dt);
    fighter.invuln = Math.max(0, fighter.invuln - dt);
    fighter.attackCooldown = Math.max(0, fighter.attackCooldown - dt);
    fighter.moveTime += dt;

    if (fighter.ko) {
      fighter.vy += GRAVITY * dt;
      fighter.x += fighter.vx * dt;
      fighter.y += fighter.vy * dt;
      fighter.y = Math.min(fighter.y, GROUND_Y);
      if (fighter.y >= GROUND_Y) fighter.vy = 0;
      fighter.vx *= 0.96;
      return;
    }

    if (fighter.hitstun > 0) {
      fighter.hitstun -= dt;
      fighter.attack = null;
    }

    if (fighter.attack) {
      fighter.attack.frame += dt * 60;
      if (fighter.attack.frame >= fighter.attack.startup && fighter.attack.frame <= fighter.attack.startup + fighter.attack.active) {
        applyHit(fighter, opponent);
      }
      if (fighter.attack.frame >= fighter.attack.startup + fighter.attack.active + fighter.attack.recovery) {
        fighter.attack = null;
        fighter.attackCooldown = 0.08;
      }
    }

    fighter.crouching = !!control.down && fighter.grounded && !fighter.attack;

    const canMove = !fighter.attack && fighter.hitstun <= 0;
    let move = 0;

    if (canMove) {
      if (control.left) move -= 1;
      if (control.right) move += 1;
      if (fighter === player) {
        if (input.jumpHeld) {
          fighter.jumping = true;
        }
      } else {
        if (fighter.inputJump) fighter.jumping = true;
      }
    }

    fighter.moveDir = move;

    if (fighter.jumping && fighter.grounded && canMove) {
      fighter.vy = -720;
      fighter.grounded = false;
    }
    fighter.jumping = false;

    const speed = fighter.crouching ? 130 : 240;
    const accel = fighter.crouching ? 1200 : 1600;
    const friction = fighter.grounded ? (fighter.crouching ? 18 : 12) : 2;

    if (move !== 0 && canMove) {
      fighter.vx = clamp(fighter.vx + move * accel * dt, -speed, speed);
      fighter.walkAnim += dt;
    } else if (fighter.grounded) {
      fighter.vx = lerp(fighter.vx, 0, clamp(friction * dt, 0, 1));
    }

    if (!fighter.grounded) {
      fighter.vy += GRAVITY * dt;
    }

    fighter.x += fighter.vx * dt;
    fighter.y += fighter.vy * dt;

    fighter.x = clamp(fighter.x, 56, W - 56);
    if (fighter.y >= GROUND_Y) {
      fighter.y = GROUND_Y;
      fighter.vy = 0;
      fighter.grounded = true;
    } else {
      fighter.grounded = false;
    }

    // keep distance from the other fighter
    const minGap = 40;
    const delta = fighter.x - opponent.x;
    if (Math.abs(delta) < minGap && !fighter.ko && !opponent.ko) {
      const push = (minGap - Math.abs(delta)) / 2;
      fighter.x += delta > 0 ? push : -push;
    }

    if (fighter.attack) {
      fighter.animTime += dt * 12;
    } else if (move !== 0 && fighter.grounded) {
      fighter.animTime += dt * 10;
    } else {
      fighter.animTime += dt * 4;
    }
  }

  function fighterState(fighter) {
    if (fighter.ko) return "ko";
    if (fighter.attack) return fighter.attack.type;
    if (fighter.hitstun > 0) return "hit";
    if (!fighter.grounded) return "jump";
    if (fighter.crouching) return "crouch";
    if (Math.abs(fighter.vx) > 25) return "walk";
    return "idle";
  }

  function drawBackground() {
    if (backgroundReady) {
      ctx.drawImage(backgroundImage, 0, 0, W, H);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#0d2d52");
      sky.addColorStop(0.45, "#081933");
      sky.addColorStop(1, "#04070d");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.fillStyle = "rgba(5, 10, 18, 0.18)";
    ctx.fillRect(0, 0, W, H);
  }

  function drawFighter(fighter) {
    ensureGeneratedSprites();
    const state = fighterState(fighter);
    const generatedBank = generatedSpritesReady ? generatedSpriteBanks[fighter.index] : null;
    const bank = generatedBank || spriteBanks[fighter.index];
    const frames = bank[state] || bank.idle;
    const speed = state === "walk" ? 4 : state === "idle" ? 4 : state === "jump" ? 5 : state === "ko" ? 4 : 10;
    const frameClock = state === "walk" ? fighter.walkAnim : fighter.animTime;
    const frameIndex = Math.floor(frameClock * speed) % frames.length;
    const generatedFrame = generatedBank ? frames[frameIndex] : null;
    const x = fighter.x;
    const y = fighter.y + (state === "jump" ? -22 : 0);
    const idleBob = state === "idle" ? Math.sin(world.time * 2.1 + fighter.index * 0.6) * 2 : 0;
    const walkingBack = state === "walk" && fighter.moveDir && fighter.moveDir !== fighter.facing;
    const visualFacing = walkingBack ? -fighter.facing : fighter.facing;

    ctx.save();
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake * 0.5);
    }

    ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
    ctx.beginPath();
    ctx.ellipse(x, fighter.y + 6, fighter.crouching ? 30 : 36, fighter.crouching ? 7 : 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y + idleBob);
    ctx.scale(visualFacing, 1);
    if (fighter.flash > 0) {
      ctx.globalAlpha = 0.9;
      ctx.filter = "brightness(1.25)";
    }
    if (fighter.invuln > 0 && Math.floor(world.time * 20) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    if (generatedFrame) {
      const spriteH = fighter.index === 0 ? 150 : 156;
      const spriteW = generatedFrame.width * (spriteH / generatedFrame.height);
      ctx.drawImage(generatedFrame, -spriteW / 2, -spriteH + 6, spriteW, spriteH);
    } else {
      ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
      ctx.fillRect(-44, -142, 88, 124);
      ctx.fillStyle = "#ffd36b";
      ctx.font = "12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SPRITE", 0, -86);
    }

    ctx.restore();
  }

  function drawOverlayText() {
    if (world.startDelay > 0) {
      const alpha = clamp(1 - (world.startDelay / 1.2), 0, 1);
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(0,0,0,${0.15 * alpha})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  function drawMenuSprite(index, state, x, y, scale, facing, alpha = 1, frameOffset = 0) {
    ensureGeneratedSprites();
    const bank = generatedSpritesReady ? generatedSpriteBanks[index] : null;
    if (!bank) return;
    const frames = bank[state] || bank.idle;
    if (!frames || frames.length === 0) return;
    const frameIndex = Math.floor((menuTime * 8 + frameOffset) % frames.length);
    const frame = frames[frameIndex];

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(facing * scale, scale);
    ctx.drawImage(frame, -frame.width / 2, -frame.height + 6, frame.width, frame.height);
    ctx.restore();
  }

  function drawMenuBackdrop() {
    drawBackground();
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.fillRect(0, 0, W, H);

    const spotlight = ctx.createRadialGradient(W * 0.5, H * 0.35, 40, W * 0.5, H * 0.35, 430);
    spotlight.addColorStop(0, "rgba(255, 230, 170, 0.16)");
    spotlight.addColorStop(0.45, "rgba(255, 180, 40, 0.08)");
    spotlight.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = spotlight;
    ctx.fillRect(0, 0, W, H);

    ctx.restore();
  }

  function drawTitleScene() {
    ctx.save();
    if (titleImage.complete && titleImage.naturalWidth > 0) {
      ctx.drawImage(titleImage, 0, 0, W, H);
    } else {
      drawMenuBackdrop();
      ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.font = "900 48px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("大決戦！", W * 0.5, H * 0.5);
    }
    ctx.restore();
  }

  function drawSelectScene() {
    drawMenuBackdrop();

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
    ctx.fillRect(0, 0, W, H);

    drawMenuSprite(currentSelection, "idle", W * 0.33, H * 0.78, 2.05, 1, 0.6, 0.2);
    drawMenuSprite(currentSelection === 0 ? 1 : 0, "idle", W * 0.67, H * 0.78, 2.05, -1, 0.35, 0.8);

    ctx.restore();
  }

  function drawMenuScene() {
    if (scene === "title") {
      drawTitleScene();
    } else {
      drawSelectScene();
    }
  }

  function updateFight(dt) {
    world.time += dt;
    world.shake = Math.max(0, world.shake - dt * 20);

    if (world.startDelay > 0) {
      world.startDelay -= dt;
      if (world.startDelay <= 0) {
        hideBannerIfReady();
      }
    }

    if (!world.over && world.roundClock > 0) {
      world.roundClock = Math.max(0, world.roundClock - dt);
      timerEl.textContent = String(Math.ceil(world.roundClock)).padStart(2, "0");
    }

    if (world.over) {
      world.overDelay -= dt;
      if (world.overDelay <= 0) {
        resetFight();
      }
      return;
    }

    updateFacing();
    updateAI(dt);

    const playerControl = {
      left: input.left || pointerState.left,
      right: input.right || pointerState.right,
      down: input.down || pointerState.down,
    };
    const cpuControl = {
      left: cpu.inputLeft || false,
      right: cpu.inputRight || false,
      down: cpu.inputDown || false,
    };

    if (!player.attack && canAct(player)) {
      if (input.weakQueued) startAttack(player, "weak");
      if (input.strongQueued) startAttack(player, "strong");
    }
    input.weakQueued = false;
    input.strongQueued = false;

    updateFighter(player, cpu, dt, playerControl);
    updateFighter(cpu, player, dt, cpuControl);

    // restore CPU command flags after consuming them
    cpu.inputLeft = false;
    cpu.inputRight = false;
    cpu.inputDown = false;
    cpu.inputJump = false;

    // keep fighters separated
    const gap = 42;
    const dist = cpu.x - player.x;
    if (Math.abs(dist) < gap) {
      const fix = (gap - Math.abs(dist)) / 2;
      player.x -= dist > 0 ? fix : -fix;
      cpu.x += dist > 0 ? fix : -fix;
    }

    // clamp to stage
    player.x = clamp(player.x, 64, W - 64);
    cpu.x = clamp(cpu.x, 64, W - 64);

    // hit resolution if attacks are live
    if (player.attack && player.attack.frame >= player.attack.startup && player.attack.frame <= player.attack.startup + player.attack.active) {
      applyHit(player, cpu);
    }
    if (cpu.attack && cpu.attack.frame >= cpu.attack.startup && cpu.attack.frame <= cpu.attack.startup + cpu.attack.active) {
      applyHit(cpu, player);
    }

    // player jump state
    player.jumping = false;
    cpu.jumping = false;

    syncMeters();
  }

  function drawBattle() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawFighter(player);
    drawFighter(cpu);
    drawOverlayText();
  }

  function frame(now) {
    try {
      const dt = Math.min(0.033, (now - lastTime) / 1000 || 0);
      lastTime = now;
      if (scene === "fight") {
        updateFight(dt);
        drawBattle();
      } else {
        menuTime += dt;
        ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        ctx.clearRect(0, 0, W, H);
        drawMenuScene();
      }
    } catch (error) {
      window.__gameError = error && error.stack ? error.stack : String(error);
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#ffb4b4";
      ctx.font = "20px monospace";
      ctx.textBaseline = "top";
      const lines = String(window.__gameError || "unknown error").split("\n").slice(0, 12);
      lines.forEach((line, i) => ctx.fillText(line, 20, 20 + i * 24));
    }
    requestAnimationFrame(frame);
  }

  function setHeld(action, pressed) {
    if (action === "left") input.left = pressed;
    if (action === "right") input.right = pressed;
    if (action === "down") {
      input.down = pressed;
      pointerState.down = pressed;
    }
    if (action === "jump") {
      input.jumpHeld = pressed;
      if (pressed) player.jumping = true;
    }
  }

  function setPointerMove(action, pressed) {
    pointerState[action] = pressed;
    if (action === "down") input.down = pressed;
    if (action === "left") input.left = pressed;
    if (action === "right") input.right = pressed;
    if (action === "jump" && pressed) input.jumpHeld = true;
  }

  function handleKeyDown(event) {
    if (scene !== "fight") {
      if (scene === "title") {
        event.preventDefault();
        unlockAudio();
        openSelectScreen();
        return;
      }
      if (scene === "select") {
        if (event.code === "Escape" || event.code === "Backspace") {
          event.preventDefault();
          openTitleScreen();
        } else if (event.code === "Enter" || event.code === "Space") {
          event.preventDefault();
          unlockAudio();
          startFightFromSelection(currentSelection);
        }
        return;
      }
      return;
    }

    const action = keyMap.get(event.code);
    if (!action) return;
    event.preventDefault();
    unlockAudio();
    if (action === "left" || action === "right" || action === "down") {
      input[action] = true;
    } else if (action === "jump") {
      input.jumpHeld = true;
      if (!event.repeat) player.jumping = true;
    } else if (!event.repeat) {
      queueAttack(action);
    }
  }

  function handleKeyUp(event) {
    const action = keyMap.get(event.code);
    if (!action) return;
    event.preventDefault();
    if (action === "left" || action === "right" || action === "down") {
      input[action] = false;
    } else if (action === "jump") {
      input.jumpHeld = false;
    }
  }

  window.addEventListener("keydown", handleKeyDown, { passive: false });
  window.addEventListener("keyup", handleKeyUp, { passive: false });

  startButton.addEventListener("click", () => {
    unlockAudio();
    openSelectScreen();
  });

  backButton.addEventListener("click", () => {
    openTitleScreen();
  });

  titleScreen.addEventListener("pointerdown", (event) => {
    if (event.target === startButton) return;
    unlockAudio();
    openSelectScreen();
  });

  controlButtons.forEach((button) => {
    const move = button.dataset.move;
    const attack = button.dataset.attack;

    if (move) {
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        if (scene !== "fight") return;
        unlockAudio();
        button.classList.add("active");
        if (move === "jump") {
          player.jumping = true;
        } else {
          setPointerMove(move, true);
        }
      });
      button.addEventListener("pointerup", (event) => {
        event.preventDefault();
        if (move !== "jump") {
          setPointerMove(move, false);
        }
        button.classList.remove("active");
      });
      button.addEventListener("pointercancel", () => {
        if (move !== "jump") {
          setPointerMove(move, false);
        }
        button.classList.remove("active");
      });
      button.addEventListener("lostpointercapture", () => {
        if (move !== "jump") {
          setPointerMove(move, false);
        }
        button.classList.remove("active");
      });
    }

    if (attack) {
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        if (scene !== "fight") return;
        button.classList.add("active");
        queueAttack(attack);
        window.setTimeout(() => button.classList.remove("active"), 120);
      });
      button.addEventListener("pointerup", () => button.classList.remove("active"));
      button.addEventListener("pointercancel", () => button.classList.remove("active"));
      button.addEventListener("lostpointercapture", () => button.classList.remove("active"));
    }
  });

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("orientationchange", resizeCanvas);

  let lastTime = performance.now();
  resizeCanvas();
  syncMeters();
  buildSelectRoster();
  openTitleScreen();
  backgroundImage.addEventListener("load", () => {
    backgroundReady = true;
  });
  backgroundImage.src = BACKGROUND_SRC;
  titleImage.addEventListener("load", () => {
    if (scene === "title") {
      menuTime = 0;
    }
  });
  titleImage.src = TITLE_SRC;
  spriteSheet.addEventListener("load", () => {
    buildGeneratedSprites();
    refreshSelectRoster();
  });
  spriteSheet.src = GENERATED_SPRITE_SRC;
  ensureGeneratedSprites();
  requestAnimationFrame(frame);
})();
