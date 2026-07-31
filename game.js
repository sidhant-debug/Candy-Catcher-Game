// --- GAME CONSTANTS ---
const WIDTH = 600;
const HEIGHT = 700;
const FPS = 60;

// --- SAVE SYSTEM ---
const SAVE_KEY = "candy_catcher_save_data";
function loadSaveData() {
    const defaultData = {
        coins: 0,
        high_score: 0,
        unlocked_baskets: ["classic"],
        unlocked_characters: ["bunny"],
        unlocked_themes: ["classic"],
        equipped_basket: "classic",
        equipped_character: "bunny",
        equipped_theme: "classic"
    };
    try {
        const saved = localStorage.getItem(SAVE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            // Merge defaults
            for (let k in defaultData) {
                if (parsed[k] === undefined) {
                    parsed[k] = defaultData[k];
                }
            }
            return parsed;
        }
    } catch (e) {
        console.error("Failed to load save data", e);
    }
    return defaultData;
}

function saveSaveData(data) {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) {
        console.error("Failed to save data", e);
    }
}

// --- SHOP DATA ---
const SHOP_ITEMS = {
    baskets: [
        {id: "classic", name: "Wicker Basket", price: 0, desc: "A classic woven basket."},
        {id: "kitty", name: "Cute Kitty Box", price: 50, desc: "Meow! A pink box with cute ears."},
        {id: "gold", name: "Golden Bowl", price: 150, desc: "Gleaming luxury for expert catchers."},
        {id: "cyber", name: "Cyber Pod", price: 300, desc: "Sci-Fi pod with neon glowing core."}
    ],
    characters: [
        {id: "bunny", name: "Happy Bunny", price: 0, desc: "A white floppy-eared companion."},
        {id: "bear", name: "Chubby Bear", price: 80, desc: "Brown bear with cute round ears."},
        {id: "robot", name: "Robo-Buddy", price: 200, desc: "A metallic buddy with neon eyes."},
        {id: "monkey", name: "Cheeky Monkey", price: 350, desc: "He loves to pull cute faces."}
    ],
    themes: [
        {id: "classic", name: "Classic Treats", price: 0, desc: "Peppermints & wrapped candies."},
        {id: "spooky", name: "Spooky Treats", price: 100, desc: "Candy corn & pumpkin gummies."},
        {id: "space", name: "Space Candies", price: 250, desc: "Cosmic star treats & space rocks."}
    ]
};

// --- AUDIO SYSTEM (Web Audio API) ---
let audioCtx = null;
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function playBeep(freqStart, freqEnd, duration) {
    try {
        initAudio();
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        const now = audioCtx.currentTime;
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
        }

        gainNode.gain.setValueAtTime(0.08, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.start(now);
        osc.stop(now + duration);
    } catch (e) {
        console.warn("Audio failed", e);
    }
}

function playCatch() {
    playBeep(523, 880, 0.08); // C5 to A5
}

function playGoldenCatch() {
    playBeep(659, 1318, 0.15); // E5 to E6
}

function playBomb() {
    playBeep(150, 60, 0.25);
}

function playBuy() {
    try {
        initAudio();
        const now = audioCtx.currentTime;
        const notes = [523, 659, 784, 1046]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            
            const start = now + idx * 0.08;
            const dur = idx === 3 ? 0.12 : 0.08;
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.08, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
            osc.start(start);
            osc.stop(start + dur);
        });
    } catch (e) {}
}

function playGameOverSound() {
    try {
        initAudio();
        const now = audioCtx.currentTime;
        const notes = [440, 349, 294]; // A4, F4, D4
        let timeOffset = 0;
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            
            const start = now + timeOffset;
            const dur = idx === 2 ? 0.25 : 0.15;
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.08, start);
            gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
            osc.start(start);
            osc.stop(start + dur);
            timeOffset += dur;
        });
    } catch (e) {}
}

// --- ENGINE VARIABLES ---
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const menuCharCanvas = document.getElementById("menu-char-canvas");
const menuCharCtx = menuCharCanvas.getContext("2d");

let save_data = loadSaveData();
let gameState = "MENU"; // MENU, PLAY, PAUSE, GAMEOVER, SHOP

// Physics state
let basketX = WIDTH / 2;
let basketWidth = 120;
let basketHeight = 40;
let basketY = HEIGHT - 90;
let basketTargetX = WIDTH / 2;

let items = []; // {x, y, type, radius, speed, theme_type, angle}
let particles = []; // {x, y, vx, vy, color, radius, alpha, life, max_life}
let floatingTexts = []; // {x, y, text, color, vel_y, alpha, scale}
let stars = [];

// Game state variables
let score = 0;
let lives = 3;
let comboStreak = 0;
let difficultyTimer = 0;
let spawnTimer = 0;
let spawnRate = 60;
let shakeIntensity = 0;
let flashTimer = 0;
let flashColor = "";
let charExpression = "NORMAL";
let expressionTimer = 0;
let activeShopCategory = "baskets";

// Setup background stars
for (let i = 0; i < 35; i++) {
    stars.push({
        x: Math.random() * WIDTH,
        y: Math.random() * (HEIGHT - 150),
        size: Math.random() * 2.5 + 1,
        twinkleSpeed: Math.random() * 0.06 + 0.02,
        phase: Math.random() * Math.PI * 2
    });
}

// --- CONTROLS & EVENTS ---
function getCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    if (event.touches && event.touches.length > 0) {
        clientX = event.touches[0].clientX;
        clientY = event.touches[0].clientY;
    } else {
        clientX = event.clientX;
        clientY = event.clientY;
    }
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
}

// Mouse controls
canvas.addEventListener("mousemove", (e) => {
    if (gameState === "PLAY") {
        const coords = getCanvasCoords(e);
        basketTargetX = Math.max(basketWidth / 2, Math.min(WIDTH - basketWidth / 2, coords.x));
    }
});

// Touch controls for Mobile/Tablet
canvas.addEventListener("touchstart", (e) => {
    initAudio();
    if (gameState === "PLAY") {
        e.preventDefault();
        const coords = getCanvasCoords(e);
        basketTargetX = Math.max(basketWidth / 2, Math.min(WIDTH - basketWidth / 2, coords.x));
    }
}, { passive: false });

canvas.addEventListener("touchmove", (e) => {
    if (gameState === "PLAY") {
        e.preventDefault();
        const coords = getCanvasCoords(e);
        basketTargetX = Math.max(basketWidth / 2, Math.min(WIDTH - basketWidth / 2, coords.x));
    }
}, { passive: false });

// Keyboard controls
window.addEventListener("keydown", (e) => {
    if (gameState === "PLAY") {
        if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
            basketTargetX = Math.max(basketWidth / 2, basketTargetX - 25);
        } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
            basketTargetX = Math.min(WIDTH - basketWidth / 2, basketTargetX + 25);
        } else if (e.key === "Escape") {
            togglePause();
        }
    }
});

// --- HTML SCREEN TRANSITIONS ---
const screens = {
    MENU: document.getElementById("menu-screen"),
    SHOP: document.getElementById("shop-screen"),
    PAUSE: document.getElementById("pause-screen"),
    GAMEOVER: document.getElementById("gameover-screen"),
    HUD: document.getElementById("hud")
};

function showScreen(screenKey) {
    for (let key in screens) {
        if (key === screenKey || (screenKey === "PLAY" && key === "HUD")) {
            screens[key].classList.remove("hidden");
        } else if (screenKey !== "PAUSE" || key !== "HUD") { // Keep HUD visible during PAUSE
            screens[key].classList.add("hidden");
        }
    }
}

// Button Hooks
document.getElementById("play-btn").addEventListener("click", () => {
    initAudio();
    startNewGame();
});

document.getElementById("shop-btn").addEventListener("click", () => {
    initAudio();
    gameState = "SHOP";
    activeShopCategory = "baskets";
    renderShopList();
    showScreen("SHOP");
});

document.getElementById("shop-back-btn").addEventListener("click", () => {
    gameState = "MENU";
    updateMenuScreen();
    showScreen("MENU");
});

document.getElementById("pause-btn").addEventListener("click", () => {
    togglePause();
});

document.getElementById("resume-btn").addEventListener("click", () => {
    togglePause();
});

document.getElementById("exit-to-menu-btn").addEventListener("click", () => {
    saveSaveData(save_data);
    gameState = "MENU";
    updateMenuScreen();
    showScreen("MENU");
});

document.getElementById("restart-btn").addEventListener("click", () => {
    startNewGame();
});

document.getElementById("gameover-menu-btn").addEventListener("click", () => {
    gameState = "MENU";
    updateMenuScreen();
    showScreen("MENU");
});

// Shop Tabs Category Selectors
document.querySelectorAll(".shop-tab").forEach(tab => {
    tab.addEventListener("click", (e) => {
        document.querySelectorAll(".shop-tab").forEach(t => t.classList.remove("active"));
        e.target.classList.add("active");
        activeShopCategory = e.target.getAttribute("data-category");
        renderShopList();
    });
});

function togglePause() {
    if (gameState === "PLAY") {
        gameState = "PAUSE";
        showScreen("PAUSE");
    } else if (gameState === "PAUSE") {
        gameState = "PLAY";
        showScreen("PLAY");
    }
}

// --- GAME TRIGGERS ---
function startNewGame() {
    score = 0;
    lives = 3;
    comboStreak = 0;
    difficultyTimer = 0;
    spawnTimer = 0;
    spawnRate = 60;
    items = [];
    particles = [];
    floatingTexts = [];
    charExpression = "NORMAL";
    expressionTimer = 0;
    gameState = "PLAY";
    
    // Update HTML HUD
    document.getElementById("score-display").innerText = `SCORE: ${score}`;
    document.getElementById("coins-display").innerText = `COINS: ${score}`;
    updateHeartsHUD();
    document.getElementById("combo-display").classList.add("hidden");
    
    showScreen("PLAY");
}

function triggerGameOver() {
    gameState = "GAMEOVER";
    
    const earnedCoins = score;
    save_data.coins += earnedCoins;
    
    const isNewHigh = score > save_data.high_score;
    if (isNewHigh) {
        save_data.high_score = score;
        document.getElementById("new-high-score-banner").classList.remove("hidden");
    } else {
        document.getElementById("new-high-score-banner").classList.add("hidden");
    }
    
    saveSaveData(save_data);
    playGameOverSound();
    
    // Update gameover overlay text
    document.getElementById("gameover-final-score").innerText = `FINAL SCORE: ${score}`;
    document.getElementById("gameover-high-score").innerText = `HIGH SCORE: ${save_data.high_score}`;
    document.getElementById("gameover-coins-earned").innerText = `Earned +${earnedCoins} Coins!`;
    document.getElementById("gameover-total-balance").innerText = `Total Balance: ${save_data.coins} Coins`;
    
    showScreen("GAMEOVER");
}

function updateHeartsHUD() {
    const container = document.getElementById("hearts-display");
    container.innerHTML = "";
    for (let i = 0; i < 3; i++) {
        const heart = document.createElement("div");
        heart.className = `heart-icon ${i >= lives ? 'lost' : ''}`;
        heart.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
        </svg>`;
        container.appendChild(heart);
    }
}

function updateMenuScreen() {
    document.getElementById("menu-high-score").innerText = `HIGH SCORE: ${save_data.high_score}`;
    document.getElementById("menu-coin-balance").innerText = `💰 ${save_data.coins} Coins`;
}

function addFloatingText(x, y, text, color, scale = 1.0) {
    floatingTexts.push({
        x: x,
        y: y,
        text: text,
        color: color,
        vel_y: -1.5,
        alpha: 1.0,
        scale: scale
    });
}

function addParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
        let angle = Math.random() * Math.PI * 2;
        let speed = Math.random() * 4 + 2;
        particles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: color,
            radius: Math.random() * 3.5 + 2.5,
            alpha: 1.0,
            life: 0,
            max_life: Math.floor(Math.random() * 20) + 20
        });
    }
}

function triggerShake(intensity = 10) {
    shakeIntensity = intensity;
}

function triggerFlash(color, duration = 8) {
    flashColor = color;
    flashTimer = duration;
    const gc = document.getElementById("game-container");
    if (color === "#ff3333") {
        gc.classList.add("flash-red");
    } else if (color === "#ffe066") {
        gc.classList.add("flash-gold");
    }
}

function setExpression(expr, duration = 60) {
    charExpression = expr;
    expressionTimer = duration;
}

// --- SHOP RENDERING ---
function renderShopList() {
    document.getElementById("shop-coins").innerText = `💰 ${save_data.coins} Coins`;
    const container = document.getElementById("shop-items-container");
    container.innerHTML = "";
    
    const itemsList = SHOP_ITEMS[activeShopCategory];
    const unlockedKey = `unlocked_${activeShopCategory}`;
    const equippedKey = `equipped_${activeShopCategory}`;
    
    itemsList.forEach(item => {
        const isUnlocked = save_data[unlockedKey].includes(item.id);
        const isEquipped = save_data[equippedKey] === item.id;
        
        const card = document.createElement("div");
        card.className = `shop-card ${isEquipped ? 'equipped' : ''}`;
        
        // Construct thumbnail canvas
        const thumbCanvasId = `thumb-${activeShopCategory}-${item.id}`;
        card.innerHTML = `
            <div class="shop-card-thumb">
                <canvas id="${thumbCanvasId}" width="70" height="70"></canvas>
            </div>
            <div class="shop-card-info">
                <div class="shop-card-title">${item.name}</div>
                <div class="shop-card-desc">${item.desc}</div>
                <div class="${isUnlocked ? 'shop-card-unlocked' : 'shop-card-price'}">
                    ${isUnlocked ? 'UNLOCKED' : `Price: ${item.price} coins`}
                </div>
            </div>
        `;
        
        // Add buy/equip action button
        const btn = document.createElement("button");
        if (isEquipped) {
            btn.className = "btn-shop-action equipped-btn";
            btn.innerText = "EQUIPPED";
        } else if (isUnlocked) {
            btn.className = "btn-shop-action equip-btn";
            btn.innerText = "EQUIP";
            btn.addEventListener("click", () => {
                save_data[equippedKey] = item.id;
                playCatch();
                saveSaveData(save_data);
                renderShopList();
            });
        } else {
            const canBuy = save_data.coins >= item.price;
            btn.className = `btn-shop-action buy-btn ${canBuy ? '' : 'disabled'}`;
            btn.innerText = "BUY";
            if (canBuy) {
                btn.addEventListener("click", () => {
                    save_data.coins -= item.price;
                    save_data[unlockedKey].push(item.id);
                    save_data[equippedKey] = item.id;
                    playBuy();
                    saveSaveData(save_data);
                    renderShopList();
                });
            } else {
                btn.addEventListener("click", () => {
                    // Not enough coins
                    addFloatingText(WIDTH / 2, 80, "Not enough coins!", "#ff4a4a", 1.2);
                    playBomb();
                });
            }
        }
        card.appendChild(btn);
        container.appendChild(card);
        
        // Draw the visual preview on thumbnail canvas
        const tCanvas = document.getElementById(thumbCanvasId);
        const tCtx = tCanvas.getContext("2d");
        tCtx.clearRect(0,0,70,70);
        
        if (activeShopCategory === "baskets") {
            drawBasketSprite(tCtx, 35, 42, item.id, 65, 22);
        } else if (activeShopCategory === "characters") {
            drawCharacterSprite(tCtx, 35, 42, item.id, "HAPPY", 15);
        } else if (activeShopCategory === "themes") {
            drawThemeCandy(tCtx, 35, 35, 15, 0, 0, item.id);
        }
    });
}

// --- PHYSICS & LOGIC UPDATE (Delta Time Independent) ---
function updatePhysics(dt) {
    // 1. Decay shake intensity
    if (shakeIntensity > 0) {
        shakeIntensity = Math.max(0, shakeIntensity - 0.7 * (dt * 60));
    }
    
    // 2. Decrement screen flashes
    if (flashTimer > 0) {
        flashTimer -= 1 * (dt * 60);
        if (flashTimer <= 0) {
            const gc = document.getElementById("game-container");
            gc.classList.remove("flash-red", "flash-gold");
        }
    }
    
    // 3. Decrement expression timer
    if (expressionTimer > 0) {
        expressionTimer -= 1 * (dt * 60);
        if (expressionTimer <= 0) {
            charExpression = "NORMAL";
        }
    }
    
    if (gameState !== "PLAY") return;
    
    // 4. Smooth Basket Movement
    let dx = basketTargetX - basketX;
    basketX += dx * 0.25 * (dt * 60);
    
    // 5. Difficulty Progression
    difficultyTimer += 1 * (dt * 60);
    // Decay spawn rate every 5 seconds (300 frames equivalent)
    if (Math.floor(difficultyTimer) % 300 < Math.floor(difficultyTimer - dt * 60) % 300) {
        spawnRate = Math.max(25, spawnRate - 3);
    }
    
    // 6. Spawn items
    spawnTimer += 1 * (dt * 60);
    if (spawnTimer >= spawnRate) {
        spawnTimer = 0;
        spawnItem();
    }
    
    // 7. Update Falling Candies
    let speedMultiplier = 1.0 + (difficultyTimer / 1800) * 0.15;
    for (let i = items.length - 1; i >= 0; i--) {
        let item = items[i];
        item.y += item.speed * speedMultiplier * (dt * 60);
        item.angle += 2.0 * (dt * 60);
        
        // Bounds checking for basket catch
        let basketTop = basketY;
        let basketBottom = basketY + basketHeight;
        let basketLeft = basketX - basketWidth / 2;
        let basketRight = basketX + basketWidth / 2;
        
        if (item.y + item.radius >= basketTop &&
            item.y - item.radius <= basketBottom &&
            item.x + item.radius >= basketLeft &&
            item.x - item.radius <= basketRight) {
            
            catchItem(item);
            items.splice(i, 1);
            continue;
        }
        
        // Drop past screen
        if (item.y - item.radius > HEIGHT) {
            if (item.type !== "bomb") {
                comboStreak = 0;
                document.getElementById("combo-display").classList.add("hidden");
                if (charExpression === "NORMAL") {
                    setExpression("SAD", 30);
                }
            }
            items.splice(i, 1);
        }
    }
    
    // 8. Game over condition
    if (lives <= 0) {
        triggerGameOver();
    }
}

function spawnItem() {
    let rand = Math.random();
    let difficultyFactor = Math.min(0.15, difficultyTimer / 5400);
    let bombChance = 0.20 + difficultyFactor;
    
    let itype = "candy";
    if (rand < bombChance) {
        itype = "bomb";
    } else if (rand < bombChance + 0.08) {
        itype = "golden";
    }
    
    let radius = itype === "candy" ? 18 : (itype === "golden" ? 22 : 20);
    let speed = itype === "bomb" ? (Math.random() * 2.5 + 3.5) : (Math.random() * 2.0 + 3.0);
    
    let theme = save_data.equipped_theme;
    let themeType = Math.floor(Math.random() * 3); // 3 candies per theme
    
    items.push({
        x: Math.random() * (WIDTH - 60) + 30,
        y: -30,
        type: itype,
        radius: radius,
        speed: speed,
        theme_type: themeType,
        angle: Math.random() * 360
    });
}

function catchItem(item) {
    let dist = Math.abs(item.x - basketX);
    let perfect = dist < 25;
    
    if (item.type === "candy") {
        score += 1;
        comboStreak += 1;
        
        const colors = ["#ff4a68", "#ff9d42", "#a04aff", "#4affbb"];
        const pCol = colors[Math.floor(Math.random() * colors.length)];
        addParticles(item.x, item.y, pCol, 8);
        
        let txt = "+1";
        if (perfect) {
            txt = "Perfect! +1";
        }
        addFloatingText(item.x, item.y - 15, txt, "#80ff80");
        setExpression("HAPPY", 35);
        playCatch();
        
    } else if (item.type === "golden") {
        score += 5;
        comboStreak += 2;
        
        addParticles(item.x, item.y, "#ffd700", 20);
        addFloatingText(item.x, item.y - 20, "GOLDEN! +5", "#ffd700", 1.3);
        setExpression("HAPPY", 50);
        triggerFlash("#ffe066", 5);
        playGoldenCatch();
        
    } else if (item.type === "bomb") {
        lives -= 1;
        comboStreak = 0;
        
        addParticles(item.x, item.y, "#ff3333", 25);
        addParticles(item.x, item.y, "#ffaa00", 15);
        addFloatingText(item.x, item.y - 15, "Ouch! -1 Life", "#ff4d4d", 1.25);
        
        setExpression("SAD", 50);
        triggerShake(12);
        triggerFlash("#ff3333", 10);
        playBomb();
    }
    
    // Update HTML HUD Displays
    document.getElementById("score-display").innerText = `SCORE: ${score}`;
    document.getElementById("coins-display").innerText = `COINS: ${score}`;
    updateHeartsHUD();
    
    if (comboStreak >= 5) {
        const cd = document.getElementById("combo-display");
        cd.innerText = `${comboStreak}x Combo!`;
        cd.classList.remove("hidden");
    }
}

// --- UPDATE EFFECTS (Particles & Float Texts) ---
function updateEffects(dt) {
    // 1. Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx * (dt * 60);
        p.y += p.vy * (dt * 60);
        p.vy += 0.08 * (dt * 60); // gravity
        p.life += 1 * (dt * 60);
        p.alpha = 1.0 - (p.life / p.max_life);
        p.radius = Math.max(0.5, p.radius * 0.96);
        
        if (p.life >= p.max_life) {
            particles.splice(i, 1);
        }
    }
    
    // 2. Update Floating text bubbles
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
        let ft = floatingTexts[i];
        ft.y += ft.vel_y * (dt * 60);
        ft.alpha -= 0.02 * (dt * 60);
        if (ft.alpha <= 0) {
            floatingTexts.splice(i, 1);
        }
    }
}

// --- VECTOR GRAPHICS RENDERING PIPELINE ---
function renderGame(ox, oy) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    
    // 1. Draw Space background
    ctx.fillStyle = "#121224";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    
    // 2. Draw stars
    stars.forEach(star => {
        // Twinkle update
        star.phase += star.twinkleSpeed;
        let alpha = (Math.sin(star.phase) + 1) / 2;
        let size = star.size * (0.6 + 0.4 * alpha);
        
        ctx.fillStyle = star.size < 2 ? "rgba(77, 77, 128, 0.7)" : "rgba(160, 160, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(star.x + ox, star.y + oy, size, 0, Math.PI * 2);
        ctx.fill();
    });
    
    if (gameState === "PLAY" || gameState === "PAUSE") {
        // 3. Draw Particles
        particles.forEach(p => {
            ctx.fillStyle = p.color;
            ctx.globalAlpha = p.alpha;
            ctx.beginPath();
            ctx.arc(p.x + ox, p.y + oy, p.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1.0;
        });
        
        // 4. Draw Falling Items
        let theme = save_data.equipped_theme;
        items.forEach(item => {
            drawFallingItem(ctx, item, ox, oy, theme);
        });
        
        // 5. Draw Character sitting in the basket
        let charX = basketX + ox;
        let charY = basketY - 12 + oy;
        
        // Scared state detection (bomb close)
        let bombClose = false;
        items.forEach(item => {
            if (item.type === "bomb" && Math.abs(item.x - basketX) < 90 && (basketY - item.y) < 180) {
                bombClose = true;
            }
        });
        
        let expr = charExpression;
        if (expr === "NORMAL" && bombClose) {
            expr = "SCARED";
        }
        
        drawCharacterSprite(ctx, charX, charY, save_data.equipped_character, expr, 22);
        
        // 6. Draw Basket
        drawBasketSprite(ctx, basketX + ox, basketY + oy, save_data.equipped_basket, basketWidth, basketHeight);
        
        // 7. Draw Floating HUD Texts
        floatingTexts.forEach(ft => {
            ctx.globalAlpha = ft.alpha;
            let fSize = Math.floor(12 * ft.scale);
            ctx.font = `800 ${fSize}px 'Outfit'`;
            ctx.textAlign = "center";
            
            // Text shadow
            ctx.fillStyle = "#111122";
            ctx.fillText(ft.text, ft.x + ox + 1, ft.y + oy + 1);
            
            // Text foreground
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x + ox, ft.y + oy);
            ctx.globalAlpha = 1.0;
        });
    }
}

// Draw star shape helper
function drawStarShape(gCtx, cx, cy, radius, numPoints, fillCol, strokeCol = "", rotation = 0) {
    gCtx.beginPath();
    for (let i = 0; i < numPoints * 2; i++) {
        let angle = i * Math.PI / numPoints + rotation;
        let r = i % 2 === 0 ? radius : radius * 0.45;
        gCtx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    }
    gCtx.closePath();
    gCtx.fillStyle = fillCol;
    gCtx.fill();
    if (strokeCol) {
        gCtx.strokeStyle = strokeCol;
        gCtx.lineWidth = 1.5;
        gCtx.stroke();
    }
}

// Theme Candy Graphics
function drawThemeCandy(gCtx, cx, cy, rad, ctype, angle, theme) {
    let angleRad = angle * Math.PI / 180;
    gCtx.save();
    
    if (theme === "classic") {
        if (ctype === 0) {
            // Peppermint
            gCtx.beginPath();
            gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
            gCtx.fillStyle = "#ffffff";
            gCtx.fill();
            gCtx.strokeStyle = "#cc0022";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            for (let a = 0; a < 360; a += 60) {
                let startAngle = (a + angle) * Math.PI / 180;
                let endAngle = (a + 30 + angle) * Math.PI / 180;
                gCtx.beginPath();
                gCtx.moveTo(cx, cy);
                gCtx.arc(cx, cy, rad, startAngle, endAngle);
                gCtx.closePath();
                gCtx.fillStyle = "#ff3355";
                gCtx.fill();
            }
        } else if (ctype === 1) {
            // Orange Wrapped
            // Wrappers
            let xOff = Math.cos(angleRad) * rad * 1.2;
            let yOff = Math.sin(angleRad) * rad * 1.2;
            let rot90 = angleRad + Math.PI / 2;
            
            // Left Triangle
            gCtx.beginPath();
            gCtx.moveTo(cx, cy);
            gCtx.lineTo(cx - xOff + Math.cos(rot90) * rad * 0.7, cy - yOff + Math.sin(rot90) * rad * 0.7);
            gCtx.lineTo(cx - xOff - Math.cos(rot90) * rad * 0.7, cy - yOff - Math.sin(rot90) * rad * 0.7);
            gCtx.closePath();
            gCtx.fillStyle = "#ff9933";
            gCtx.fill();
            gCtx.strokeStyle = "#994d00";
            gCtx.stroke();
            
            // Right Triangle
            gCtx.beginPath();
            gCtx.moveTo(cx, cy);
            gCtx.lineTo(cx + xOff + Math.cos(rot90) * rad * 0.7, cy + yOff + Math.sin(rot90) * rad * 0.7);
            gCtx.lineTo(cx + xOff - Math.cos(rot90) * rad * 0.7, cy + yOff - Math.sin(rot90) * rad * 0.7);
            gCtx.closePath();
            gCtx.fillStyle = "#ff9933";
            gCtx.fill();
            gCtx.strokeStyle = "#994d00";
            gCtx.stroke();
            
            // Center Sweet
            gCtx.beginPath();
            gCtx.arc(cx, cy, rad * 0.8, 0, Math.PI * 2);
            gCtx.fillStyle = "#ffa64d";
            gCtx.fill();
            gCtx.strokeStyle = "#e65c00";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            
            // Gloss
            gCtx.beginPath();
            gCtx.arc(cx - rad * 0.25, cy - rad * 0.25, rad * 0.15, 0, Math.PI * 2);
            gCtx.fillStyle = "#ffffff";
            gCtx.fill();
        } else {
            // Jelly bean
            gCtx.translate(cx, cy);
            gCtx.rotate(angleRad);
            gCtx.beginPath();
            gCtx.ellipse(0, 0, rad * 0.9, rad * 0.65, 0, 0, Math.PI * 2);
            gCtx.fillStyle = "#ff66cc";
            gCtx.fill();
            gCtx.strokeStyle = "#b30077";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            
            gCtx.beginPath();
            gCtx.ellipse(-rad * 0.15, -rad * 0.1, rad * 0.35, 0.2 * rad, 0, 0, Math.PI * 2);
            gCtx.fillStyle = "#ff99dd";
            gCtx.fill();
        }
    } else if (theme === "spooky") {
        if (ctype === 0) {
            // Candy corn
            gCtx.translate(cx, cy);
            gCtx.rotate(angleRad);
            
            // Draw candy corn triangle polygon
            // Bottom yellow
            gCtx.beginPath();
            gCtx.moveTo(0, -rad);
            gCtx.lineTo(-rad, rad);
            gCtx.lineTo(rad, rad);
            gCtx.closePath();
            gCtx.strokeStyle = "#995c00";
            gCtx.lineWidth = 1.5;
            
            // Fill with strips manually
            // White tip
            gCtx.beginPath();
            gCtx.moveTo(0, -rad);
            gCtx.lineTo(-rad * 0.35, -rad * 0.3);
            gCtx.lineTo(rad * 0.35, -rad * 0.3);
            gCtx.closePath();
            gCtx.fillStyle = "#ffffff";
            gCtx.fill();
            
            // Orange middle
            gCtx.beginPath();
            gCtx.moveTo(-rad * 0.35, -rad * 0.3);
            gCtx.lineTo(rad * 0.35, -rad * 0.3);
            gCtx.lineTo(rad * 0.7, rad * 0.3);
            gCtx.lineTo(-rad * 0.7, rad * 0.3);
            gCtx.closePath();
            gCtx.fillStyle = "#ff8000";
            gCtx.fill();
            
            // Yellow base
            gCtx.beginPath();
            gCtx.moveTo(-rad * 0.7, rad * 0.3);
            gCtx.lineTo(rad * 0.7, rad * 0.3);
            gCtx.lineTo(rad, rad);
            gCtx.lineTo(-rad, rad);
            gCtx.closePath();
            gCtx.fillStyle = "#ffea00";
            gCtx.fill();
            
            // Outline
            gCtx.beginPath();
            gCtx.moveTo(0, -rad);
            gCtx.lineTo(-rad, rad);
            gCtx.lineTo(rad, rad);
            gCtx.closePath();
            gCtx.stroke();
        } else if (ctype === 1) {
            // Pumpkin
            gCtx.beginPath();
            gCtx.ellipse(cx, cy, rad, rad * 0.9, 0, 0, Math.PI * 2);
            gCtx.fillStyle = "#ff7700";
            gCtx.fill();
            gCtx.strokeStyle = "#662200";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            
            // Stem
            gCtx.fillStyle = "#47a347";
            gCtx.fillRect(cx - 3, cy - rad - 2, 6, 5);
            
            // Eyes
            gCtx.fillStyle = "#3d0066";
            gCtx.beginPath();
            gCtx.moveTo(cx - 7, cy - 3);
            gCtx.lineTo(cx - 2, cy - 3);
            gCtx.lineTo(cx - 4, cy);
            gCtx.closePath();
            gCtx.fill();
            
            gCtx.beginPath();
            gCtx.moveTo(cx + 7, cy - 3);
            gCtx.lineTo(cx + 2, cy - 3);
            gCtx.lineTo(cx + 4, cy);
            gCtx.closePath();
            gCtx.fill();
            
            // Smile
            gCtx.beginPath();
            gCtx.arc(cx, cy + 1, 8, 0, Math.PI, false);
            gCtx.fill();
        } else {
            // Ghost gummy
            gCtx.beginPath();
            gCtx.ellipse(cx, cy - rad*0.25, rad * 0.8, rad * 0.75, 0, 0, Math.PI * 2);
            gCtx.fillStyle = "#ececff";
            gCtx.fill();
            gCtx.strokeStyle = "#7c7c94";
            gCtx.lineWidth = 1.5;
            
            // Bottom curves
            gCtx.beginPath();
            gCtx.arc(cx - rad*0.45, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.arc(cx, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.arc(cx + rad*0.45, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.fillStyle = "#ececff";
            gCtx.fill();
            
            // Redraw body outline
            gCtx.beginPath();
            gCtx.moveTo(cx - rad*0.8, cy - rad*0.25);
            gCtx.bezierCurveTo(cx - rad*0.8, cy - rad, cx + rad*0.8, cy - rad, cx + rad*0.8, cy - rad*0.25);
            gCtx.lineTo(cx + rad*0.8, cy + rad*0.1);
            gCtx.arc(cx + rad*0.45, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.arc(cx, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.arc(cx - rad*0.45, cy + rad*0.1, rad*0.35, 0, Math.PI);
            gCtx.closePath();
            gCtx.stroke();
            
            // Ghost eyes
            gCtx.fillStyle = "#12121f";
            gCtx.beginPath();
            gCtx.arc(cx - 4, cy - 3, 2, 0, Math.PI * 2);
            gCtx.arc(cx + 4, cy - 3, 2, 0, Math.PI * 2);
            gCtx.fill();
        }
    } else if (theme === "space") {
        if (ctype === 0) {
            // Planet Gummy
            // Planet Ring (Back)
            gCtx.strokeStyle = "#00ffcc";
            gCtx.lineWidth = 4.5;
            gCtx.beginPath();
            gCtx.ellipse(cx, cy, rad * 1.4, rad * 0.35, -Math.PI / 8, 0, Math.PI * 2);
            gCtx.stroke();
            
            // Planet Body
            gCtx.fillStyle = "#8a43ff";
            gCtx.beginPath();
            gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
            gCtx.fill();
            gCtx.strokeStyle = "#3e0a80";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            
            // Swirls
            gCtx.strokeStyle = "#b580ff";
            gCtx.lineWidth = 2.5;
            gCtx.beginPath();
            gCtx.arc(cx, cy, rad * 0.8, Math.PI * 0.8, Math.PI * 1.2);
            gCtx.stroke();
        } else if (ctype === 1) {
            // Nebula star
            drawStarShape(gCtx, cx, cy, rad, 4, "#00ff66", "#006622", angleRad);
            gCtx.fillStyle = "#ffffff";
            gCtx.beginPath();
            gCtx.arc(cx, cy, 3, 0, Math.PI*2);
            gCtx.fill();
        } else {
            // Meteor rock
            gCtx.beginPath();
            gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
            gCtx.fillStyle = "#5c5c8a";
            gCtx.fill();
            gCtx.strokeStyle = "#2e2e4a";
            gCtx.lineWidth = 1.5;
            gCtx.stroke();
            
            // Craters
            gCtx.fillStyle = "#3d3d5c";
            gCtx.beginPath();
            gCtx.arc(cx - 8, cy - 6, 3, 0, Math.PI*2);
            gCtx.arc(cx + 5, cy + 4, 2.5, 0, Math.PI*2);
            gCtx.arc(cx - 3, cy + 6, 2, 0, Math.PI*2);
            gCtx.fill();
        }
    }
    gCtx.restore();
}

function drawFallingItem(gCtx, item, ox, oy, theme) {
    let cx = item.x + ox;
    let cy = item.y + oy;
    let rad = item.radius;
    
    if (item.type === "candy") {
        drawThemeCandy(gCtx, cx, cy, rad, item.theme_type, item.angle, theme);
    } else if (item.type === "golden") {
        // Glowing starburst background
        let angleRad = (item.angle * 0.5) * Math.PI / 180;
        drawStarShape(gCtx, cx, cy, rad * 1.3, 10, "#ffd700", "", angleRad);
        drawStarShape(gCtx, cx, cy, rad, 5, "#ffffff", "#e69d00", -angleRad);
    } else if (item.type === "bomb") {
        // Fuse line
        gCtx.strokeStyle = "#a8a8a8";
        gCtx.lineWidth = 3;
        gCtx.beginPath();
        gCtx.moveTo(cx + 8, cy - 12);
        gCtx.lineTo(cx + 20, cy - 22);
        gCtx.stroke();
        
        // Burning spark star
        let sparkRot = (item.angle * 4.0) * Math.PI / 180;
        drawStarShape(gCtx, cx + 20, cy - 22, 6, 4, "#ffcc00", "#ff3300", sparkRot);
        
        // Bomb body
        gCtx.beginPath();
        gCtx.arc(cx, cy, rad, 0, Math.PI * 2);
        gCtx.fillStyle = "#2b2b3a";
        gCtx.fill();
        gCtx.strokeStyle = "#0f0f15";
        gCtx.lineWidth = 2;
        gCtx.stroke();
        
        // Gloss
        gCtx.fillStyle = "rgba(255, 255, 255, 0.15)";
        gCtx.beginPath();
        gCtx.arc(cx - rad * 0.4, cy - rad * 0.4, rad * 0.3, 0, Math.PI*2);
        gCtx.fill();
        gCtx.fillStyle = "#ffffff";
        gCtx.beginPath();
        gCtx.arc(cx - rad * 0.5, cy - rad * 0.5, rad * 0.15, 0, Math.PI*2);
        gCtx.fill();
        
        // Angry face
        gCtx.strokeStyle = "#ff3333";
        gCtx.lineWidth = 2.5;
        // Left Eye (slanted)
        gCtx.beginPath();
        gCtx.moveTo(cx - 8, cy - 4);
        gCtx.lineTo(cx - 3, cy);
        gCtx.stroke();
        // Right Eye
        gCtx.beginPath();
        gCtx.moveTo(cx + 8, cy - 4);
        gCtx.lineTo(cx + 3, cy);
        gCtx.stroke();
        // Mouth
        gCtx.fillStyle = "#12121c";
        gCtx.beginPath();
        gCtx.moveTo(cx - 4, cy + 6);
        gCtx.lineTo(cx + 4, cy + 6);
        gCtx.lineTo(cx, cy + 10);
        gCtx.closePath();
        gCtx.fill();
        gCtx.stroke();
    }
}

// Basket Sprite Synthesis
function drawBasketSprite(gCtx, bx, by, basketId, w, h) {
    let x1 = bx - w / 2;
    let x2 = bx + w / 2;
    let y1 = by;
    let y2 = by + h;
    
    if (basketId === "classic") {
        // Wicker basket
        gCtx.beginPath();
        gCtx.moveTo(x1, y1);
        gCtx.lineTo(x2, y1);
        gCtx.lineTo(x2 - 12, y2);
        gCtx.lineTo(x1 + 12, y2);
        gCtx.closePath();
        gCtx.fillStyle = "#8b5a2b";
        gCtx.fill();
        gCtx.strokeStyle = "#4a2e16";
        gCtx.lineWidth = 2;
        gCtx.stroke();
        
        // Wicker grids
        gCtx.strokeStyle = "#73471e";
        gCtx.lineWidth = 1.5;
        for (let i = 1; i < 6; i++) {
            let px = x1 + (w / 6) * i;
            gCtx.beginPath();
            gCtx.moveTo(px, y1);
            gCtx.lineTo(px - 6 + i * 0.8, y2);
            gCtx.stroke();
        }
        gCtx.beginPath();
        gCtx.moveTo(x1, y1 + h / 2);
        gCtx.lineTo(x2, y1 + h / 2);
        gCtx.stroke();
        
        // Rim
        gCtx.fillStyle = "#a06d3b";
        gCtx.fillRect(x1 - 4, y1 - 3, w + 8, 6);
        gCtx.strokeRect(x1 - 4, y1 - 3, w + 8, 6);
        
    } else if (basketId === "kitty") {
        gCtx.save();
        // Left Ear
        gCtx.beginPath();
        gCtx.moveTo(x1 + 6, y1 + 5);
        gCtx.lineTo(x1 + 1, y1 - 12);
        gCtx.lineTo(x1 + 25, y1);
        gCtx.closePath();
        gCtx.fillStyle = "#ff99bb";
        gCtx.fill();
        gCtx.strokeStyle = "#b3365e";
        gCtx.lineWidth = 1.5;
        gCtx.stroke();
        
        gCtx.beginPath();
        gCtx.moveTo(x1 + 10, y1 + 3);
        gCtx.lineTo(x1 + 6, y1 - 8);
        gCtx.lineTo(x1 + 20, y1);
        gCtx.closePath();
        gCtx.fillStyle = "#ffccd9";
        gCtx.fill();
        
        // Right Ear
        gCtx.beginPath();
        gCtx.moveTo(x2 - 6, y1 + 5);
        gCtx.lineTo(x2 - 1, y1 - 12);
        gCtx.lineTo(x2 - 25, y1);
        gCtx.closePath();
        gCtx.fillStyle = "#ff99bb";
        gCtx.fill();
        gCtx.strokeStyle = "#b3365e";
        gCtx.stroke();
        
        gCtx.beginPath();
        gCtx.moveTo(x2 - 10, y1 + 3);
        gCtx.lineTo(x2 - 6, y1 - 8);
        gCtx.lineTo(x2 - 20, y1);
        gCtx.closePath();
        gCtx.fillStyle = "#ffccd9";
        gCtx.fill();
        
        // Box Body
        gCtx.fillStyle = "#ffccd9";
        gCtx.fillRect(x1, y1, w, h);
        gCtx.strokeRect(x1, y1, w, h);
        
        // Eyes
        gCtx.fillStyle = "#4a1525";
        let blink = Math.floor(Date.now() / 500) % 4 === 0;
        if (blink) {
            gCtx.lineWidth = 2;
            gCtx.strokeStyle = "#4a1525";
            gCtx.beginPath(); gCtx.moveTo(bx - 28, by + 18); gCtx.lineTo(bx - 18, by + 18); gCtx.stroke();
            gCtx.beginPath(); gCtx.moveTo(bx + 18, by + 18); gCtx.lineTo(bx + 28, by + 18); gCtx.stroke();
        } else {
            gCtx.beginPath(); gCtx.arc(bx - 25, by + 16, 3, 0, Math.PI * 2); gCtx.fill();
            gCtx.beginPath(); gCtx.arc(bx + 25, by + 16, 3, 0, Math.PI * 2); gCtx.fill();
        }
        
        // Nose
        gCtx.fillStyle = "#ff668c";
        gCtx.beginPath();
        gCtx.moveTo(bx - 3, by + 22);
        gCtx.lineTo(bx + 3, by + 22);
        gCtx.lineTo(bx, by + 25);
        gCtx.closePath();
        gCtx.fill();
        
        // Blush
        gCtx.fillStyle = "#ff99bb";
        gCtx.beginPath(); gCtx.ellipse(bx - 33, by + 21, 4, 2, 0, 0, Math.PI*2); gCtx.fill();
        gCtx.beginPath(); gCtx.ellipse(bx + 33, by + 21, 4, 2, 0, 0, Math.PI*2); gCtx.fill();
        
        // Whiskers
        gCtx.strokeStyle = "#ff99bb";
        gCtx.lineWidth = 1.5;
        gCtx.beginPath(); gCtx.moveTo(x1 + 6, by + 18); gCtx.lineTo(x1 + 18, by + 19); gCtx.stroke();
        gCtx.beginPath(); gCtx.moveTo(x1 + 6, by + 22); gCtx.lineTo(x1 + 16, by + 21); gCtx.stroke();
        gCtx.beginPath(); gCtx.moveTo(x2 - 6, by + 18); gCtx.lineTo(x2 - 18, by + 19); gCtx.stroke();
        gCtx.beginPath(); gCtx.moveTo(x2 - 6, by + 22); gCtx.lineTo(x2 - 16, by + 21); gCtx.stroke();
        gCtx.restore();
        
    } else if (basketId === "gold") {
        gCtx.save();
        // Golden Bowl
        gCtx.beginPath();
        let steps = 12;
        for (let i = 0; i <= steps; i++) {
            let ang = Math.PI + (Math.PI * i / steps);
            gCtx.lineTo(bx + Math.cos(ang) * (w / 2), by + Math.sin(ang) * h + h);
        }
        gCtx.closePath();
        gCtx.fillStyle = "#ffd700";
        gCtx.fill();
        gCtx.strokeStyle = "#b38600";
        gCtx.lineWidth = 2;
        gCtx.stroke();
        
        // Rim Top
        gCtx.beginPath();
        gCtx.ellipse(bx, by, w / 2, 6, 0, 0, Math.PI * 2);
        gCtx.fillStyle = "#ffe54d";
        gCtx.fill();
        gCtx.stroke();
        
        // Shiny glints
        if (Math.floor(Date.now() / 250) % 2 === 0) {
            drawStarShape(gCtx, bx - w * 0.35, by + h / 2, 6, 4, "#ffffff");
            drawStarShape(gCtx, bx + w * 0.3, by + h / 4, 4, 4, "#ffffff");
        }
        gCtx.restore();
        
    } else if (basketId === "cyber") {
        // Cyber Pod
        gCtx.beginPath();
        gCtx.moveTo(x1, y1);
        gCtx.lineTo(x2, y1);
        gCtx.lineTo(x2 - 15, y2);
        gCtx.lineTo(x1 + 15, y2);
        gCtx.closePath();
        gCtx.fillStyle = "#1c2030";
        gCtx.fill();
        gCtx.strokeStyle = "#00ffcc";
        gCtx.lineWidth = 2.5;
        gCtx.stroke();
        
        // Neon core
        gCtx.fillStyle = "#00ffcc";
        gCtx.beginPath(); gCtx.arc(bx, by + h / 2, 11, 0, Math.PI*2); gCtx.fill();
        gCtx.fillStyle = "#ffffff";
        gCtx.beginPath(); gCtx.arc(bx, by + h / 2, 5, 0, Math.PI*2); gCtx.fill();
        
        // Tech lines
        gCtx.strokeStyle = "#00ffcc";
        gCtx.lineWidth = 1.5;
        gCtx.beginPath(); gCtx.moveTo(x1 + 15, y1 + 10); gCtx.lineTo(bx - 15, y1 + 10); gCtx.stroke();
        gCtx.beginPath(); gCtx.moveTo(bx + 15, y1 + 10); gCtx.lineTo(x2 - 15, y1 + 10); gCtx.stroke();
    }
}

// Character Graphics Synthesis
function drawCharacterSprite(gCtx, cx, cy, charId, expr, rad) {
    gCtx.save();
    
    // Eyes Configs based on expressions
    let eyeColor = "#1a1a2e";
    let drawEyesAndMouth = () => {
        gCtx.fillStyle = eyeColor;
        gCtx.strokeStyle = eyeColor;
        gCtx.lineWidth = 2;
        
        if (expr === "NORMAL") {
            gCtx.beginPath(); gCtx.arc(cx - 8, cy - 2, 2.5, 0, Math.PI * 2); gCtx.fill();
            gCtx.beginPath(); gCtx.arc(cx + 8, cy - 2, 2.5, 0, Math.PI * 2); gCtx.fill();
            // Cute 'w' mouth
            gCtx.beginPath();
            gCtx.arc(cx - 1.5, cy + 5, 2, 0, Math.PI);
            gCtx.arc(cx + 1.5, cy + 5, 2, 0, Math.PI);
            gCtx.stroke();
        } else if (expr === "HAPPY") {
            // Smile Arcs
            gCtx.lineWidth = 2.5;
            gCtx.beginPath(); gCtx.arc(cx - 9, cy - 2, 3, Math.PI, 0, false); gCtx.stroke();
            gCtx.beginPath(); gCtx.arc(cx + 9, cy - 2, 3, Math.PI, 0, false); gCtx.stroke();
            // Open Mouth
            gCtx.fillStyle = "#ff6666";
            gCtx.beginPath(); gCtx.arc(cx, cy + 4, 5, 0, Math.PI); gCtx.fill();
            gCtx.stroke();
        } else if (expr === "SCARED") {
            // Wide Eyes
            gCtx.fillStyle = "#ffffff";
            gCtx.strokeStyle = "#ff0000";
            gCtx.lineWidth = 1;
            gCtx.beginPath(); gCtx.arc(cx - 8, cy - 3, 4, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
            gCtx.beginPath(); gCtx.arc(cx + 8, cy - 3, 4, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
            gCtx.fillStyle = "#000000";
            gCtx.beginPath(); gCtx.arc(cx - 8, cy - 3, 1.5, 0, Math.PI * 2); gCtx.fill();
            gCtx.beginPath(); gCtx.arc(cx + 8, cy - 3, 1.5, 0, Math.PI * 2); gCtx.fill();
            // Small Oval Mouth
            gCtx.fillStyle = "#1c1c1c";
            gCtx.strokeStyle = eyeColor;
            gCtx.lineWidth = 1.5;
            gCtx.beginPath(); gCtx.ellipse(cx, cy + 6, 3, 4, 0, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        } else if (expr === "SAD") {
            // Slanted teary eyes
            gCtx.lineWidth = 2.5;
            gCtx.beginPath(); gCtx.moveTo(cx - 11, cy - 2); gCtx.lineTo(cx - 5, cy - 4); gCtx.stroke();
            gCtx.beginPath(); gCtx.moveTo(cx + 5, cy - 4); gCtx.lineTo(cx + 11, cy - 2); gCtx.stroke();
            // Frown mouth
            gCtx.beginPath(); gCtx.arc(cx, cy + 9, 4, Math.PI, 0, false); gCtx.stroke();
            
            // Tears
            gCtx.fillStyle = "#00ffff";
            gCtx.beginPath(); gCtx.ellipse(cx - 8, cy + 4, 1.5, 2.5, 0, 0, Math.PI * 2); gCtx.fill();
            gCtx.beginPath(); gCtx.ellipse(cx + 8, cy + 4, 1.5, 2.5, 0, 0, Math.PI * 2); gCtx.fill();
        }
    };
    
    if (charId === "bunny") {
        // Bunny Ears
        let earBounce = Math.sin(Date.now() / 150) * 4;
        gCtx.fillStyle = "#ffffff";
        gCtx.strokeStyle = "#cccccc";
        gCtx.lineWidth = 1;
        // Left Ear
        gCtx.beginPath(); gCtx.ellipse(cx - 11, cy - rad - 8 + earBounce, 6, 12, 0, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#ffccd9";
        gCtx.beginPath(); gCtx.ellipse(cx - 11, cy - rad - 6 + earBounce, 3.5, 8, 0, 0, Math.PI * 2); gCtx.fill();
        // Right Ear
        gCtx.fillStyle = "#ffffff";
        gCtx.beginPath(); gCtx.ellipse(cx + 11, cy - rad - 8 - earBounce, 6, 12, 0, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#ffccd9";
        gCtx.beginPath(); gCtx.ellipse(cx + 11, cy - rad - 6 - earBounce, 3.5, 8, 0, 0, Math.PI * 2); gCtx.fill();
        
        // Bunny Head
        gCtx.fillStyle = "#ffffff";
        gCtx.beginPath(); gCtx.arc(cx, cy, rad, 0, Math.PI * 2); gCtx.fill();
        gCtx.strokeStyle = "#dddddd";
        gCtx.lineWidth = 1.5;
        gCtx.stroke();
        
        // Blush
        gCtx.fillStyle = "rgba(255, 153, 187, 0.6)";
        gCtx.beginPath(); gCtx.ellipse(cx - 13, cy + 3, 3, 2, 0, 0, Math.PI * 2); gCtx.fill();
        gCtx.beginPath(); gCtx.ellipse(cx + 13, cy + 3, 3, 2, 0, 0, Math.PI * 2); gCtx.fill();
        
        drawEyesAndMouth();
        
        // Pink nose
        gCtx.fillStyle = "#ff80aa";
        gCtx.beginPath();
        gCtx.moveTo(cx - 2, cy + 1);
        gCtx.lineTo(cx + 2, cy + 1);
        gCtx.lineTo(cx, cy + 3);
        gCtx.closePath();
        gCtx.fill();
        
    } else if (charId === "bear") {
        // Bear ears
        gCtx.fillStyle = "#8a5a36";
        gCtx.strokeStyle = "#59371e";
        gCtx.lineWidth = 1.5;
        gCtx.beginPath(); gCtx.arc(cx - rad + 5, cy - rad + 4, 8, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#d2a679";
        gCtx.beginPath(); gCtx.arc(cx - rad + 5, cy - rad + 4, 4, 0, Math.PI * 2); gCtx.fill();
        
        gCtx.fillStyle = "#8a5a36";
        gCtx.beginPath(); gCtx.arc(cx + rad - 5, cy - rad + 4, 8, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#d2a679";
        gCtx.beginPath(); gCtx.arc(cx + rad - 5, cy - rad + 4, 4, 0, Math.PI * 2); gCtx.fill();
        
        // Bear head
        gCtx.fillStyle = "#8a5a36";
        gCtx.beginPath(); gCtx.arc(cx, cy, rad, 0, Math.PI * 2); gCtx.fill();
        gCtx.stroke();
        
        // Muzzle
        gCtx.fillStyle = "#d2a679";
        gCtx.beginPath(); gCtx.ellipse(cx, cy + 5, 8, 5, 0, 0, Math.PI * 2); gCtx.fill();
        
        drawEyesAndMouth();
        
        // Nose
        gCtx.fillStyle = "#301e10";
        gCtx.beginPath(); gCtx.ellipse(cx, cy + 3, 2.5, 1.5, 0, 0, Math.PI * 2); gCtx.fill();
        
    } else if (charId === "robot") {
        // Robot Head (Square)
        gCtx.fillStyle = "#a3a3c2";
        gCtx.strokeStyle = "#52527a";
        gCtx.lineWidth = 2;
        gCtx.fillRect(cx - rad, cy - rad + 2, rad * 2, rad * 2 - 2);
        gCtx.strokeRect(cx - rad, cy - rad + 2, rad * 2, rad * 2 - 2);
        
        // Antenna
        gCtx.beginPath(); gCtx.moveTo(cx, cy - rad + 2); gCtx.lineTo(cx, cy - rad - 10); gCtx.stroke();
        let antennaColor = (expr === "HAPPY" || expr === "NORMAL") ? "#00ffcc" : "#ff3333";
        gCtx.fillStyle = antennaColor;
        gCtx.beginPath(); gCtx.arc(cx, cy - rad - 13, 4, 0, Math.PI * 2); gCtx.fill();
        
        // Ears / bolts
        gCtx.fillStyle = "#52527a";
        gCtx.fillRect(cx - rad - 4, cy - 4, 4, 8);
        gCtx.fillRect(cx + rad, cy - 4, 4, 8);
        
        // Cyber Eyes & Mouth
        let eyeG = (expr !== "SCARED" && expr !== "SAD") ? "#00ffcc" : "#ff3333";
        gCtx.fillStyle = eyeG;
        gCtx.fillRect(cx - 9, cy - 5, 5, 5);
        gCtx.fillRect(cx + 4, cy - 5, 5, 5);
        
        // Mouth line
        gCtx.strokeStyle = eyeG;
        gCtx.lineWidth = 2;
        gCtx.beginPath();
        gCtx.moveTo(cx - 8, cy + 5);
        gCtx.lineTo(cx + 8, cy + 5);
        gCtx.stroke();
        
        if (expr === "HAPPY") {
            gCtx.beginPath(); gCtx.moveTo(cx - 8, cy + 3); gCtx.lineTo(cx - 8, cy + 5); gCtx.stroke();
            gCtx.beginPath(); gCtx.moveTo(cx + 8, cy + 3); gCtx.lineTo(cx + 8, cy + 5); gCtx.stroke();
        } else if (expr === "SAD") {
            gCtx.beginPath(); gCtx.moveTo(cx - 8, cy + 7); gCtx.lineTo(cx - 8, cy + 5); gCtx.stroke();
            gCtx.beginPath(); gCtx.moveTo(cx + 8, cy + 7); gCtx.lineTo(cx + 8, cy + 5); gCtx.stroke();
        }
        
    } else if (charId === "monkey") {
        // Round Ears
        gCtx.fillStyle = "#b57343";
        gCtx.strokeStyle = "#734724";
        gCtx.lineWidth = 1.5;
        gCtx.beginPath(); gCtx.arc(cx - rad - 2, cy - 2, 7, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#ffcc99";
        gCtx.beginPath(); gCtx.arc(cx - rad - 2, cy - 2, 4, 0, Math.PI * 2); gCtx.fill();
        
        gCtx.fillStyle = "#b57343";
        gCtx.beginPath(); gCtx.arc(cx + rad + 2, cy - 2, 7, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke();
        gCtx.fillStyle = "#ffcc99";
        gCtx.beginPath(); gCtx.arc(cx + rad + 2, cy - 2, 4, 0, Math.PI * 2); gCtx.fill();
        
        // Head
        gCtx.fillStyle = "#b57343";
        gCtx.beginPath(); gCtx.arc(cx, cy, rad, 0, Math.PI * 2); gCtx.fill();
        gCtx.stroke();
        
        // Peach heart mask
        gCtx.fillStyle = "#ffcc99";
        gCtx.beginPath();
        gCtx.arc(cx - 6, cy - 4, 7, 0, Math.PI * 2);
        gCtx.arc(cx + 6, cy - 4, 7, 0, Math.PI * 2);
        gCtx.fill();
        gCtx.beginPath();
        gCtx.ellipse(cx, cy + 4, 10, 8, 0, 0, Math.PI * 2);
        gCtx.fill();
        
        drawEyesAndMouth();
    }
    gCtx.restore();
}

// --- MENU CHARACTER ANIMATION ---
let menuBounceY = 60;
function animMenuCharacter() {
    menuCharCtx.clearRect(0,0,120,120);
    menuBounceY = 65 + Math.sin(Date.now() / 220) * 8;
    
    // Circle container background
    menuCharCtx.fillStyle = "#1e1e38";
    menuCharCtx.strokeStyle = "#ffd700";
    menuCharCtx.lineWidth = 3;
    menuCharCtx.beginPath();
    menuCharCtx.arc(60, 60, 56, 0, Math.PI * 2);
    menuCharCtx.fill();
    menuCharCtx.stroke();
    
    // Draw character inside
    drawCharacterSprite(menuCharCtx, 60, menuBounceY, save_data.equipped_character, "HAPPY", 26);
    
    if (gameState === "MENU") {
        requestAnimationFrame(animMenuCharacter);
    }
}

// Start menu character bounce animation on load
updateMenuScreen();
requestAnimationFrame(animMenuCharacter);

// --- MAIN GAME LOOP (Delta Time Accumulator) ---
let lastFrameTime = performance.now();
function gameLoop(time) {
    let dt = (time - lastFrameTime) / 1000; // in seconds
    lastFrameTime = time;
    
    // Cap delta time to prevent jumping when backgrounded
    if (dt > 0.1) dt = 0.1;
    
    // Screen shake offsets
    let ox = 0, oy = 0;
    if (shakeIntensity > 0) {
        ox = (Math.random() * 2 - 1) * shakeIntensity;
        oy = (Math.random() * 2 - 1) * shakeIntensity;
    }
    
    updatePhysics(dt);
    updateEffects(dt);
    renderGame(ox, oy);
    
    requestAnimationFrame(gameLoop);
}

// Request first frame
requestAnimationFrame(gameLoop);

// Register Service Worker for PWA offline support
if ("serviceWorker" in navigator) {
    const registerSW = () => {
        navigator.serviceWorker.register("./sw.js")
            .then(reg => console.log("Service Worker registered successfully!", reg))
            .catch(err => console.error("Service Worker registration failed:", err));
    };
    if (document.readyState === "complete" || document.readyState === "interactive") {
        registerSW();
    } else {
        window.addEventListener("load", registerSW);
    }
}
