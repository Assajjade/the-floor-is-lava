import * as THREE from 'three';
import { createHouseTextures } from './textures.js';
import { HouseMap, ROOM_HALF } from './houseMap.js';
import { LavaSystem } from './lava.js';
import { PlayerCharacter } from './player.js';
import { SoundManager } from './audio.js';

const STORAGE_KEY = 'floor_is_lava_rumah_best_v1';

const GRAVITY = 28.5;
const WALK_SPEED = 6.9;
const SPRINT_SPEED = 9.8;
const JUMP_V = 11.6;
const DOUBLE_JUMP_V = 10.8;
const PLAYER_RADIUS = 0.36;
const PLAYER_HEIGHT = 1.65;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER = 0.14;
const COUNTDOWN_SECONDS = 5;

const GAMEOVER_QUIPS = [
  ['Waduh, kebakar!', 'Kaki lo nyentuh lantai lava nih.'],
  ['Auto jadi sate!', 'Sofanya kurang tinggi dikit lagi tuh.'],
  ['Melepuh total!', 'Ayo loncat lebih cepet sebelum lava naik!'],
  ['Nyaris jadi legenda!', 'Sedikit lagi tembus rekor baru nih.'],
  ['Lava: 1 • Kamu: 0', 'Jangan lupa manfaatin bantal lompat!'],
];

class LavaGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.sound = new SoundManager();

    // Load best record
    this.best = { height: 0, score: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && typeof saved.height === 'number') this.best = saved;
    } catch {}

    this._initUI();
    this._initThree();

    this.state = 'title'; // 'title' | 'countdown' | 'playing' | 'paused' | 'gameover'
    this.firstPerson = false;
    this.elapsed = 0;
    this.runTime = 0;
    this.countdownLeft = COUNTDOWN_SECONDS;
    this.lastCountdownInt = COUNTDOWN_SECONDS + 1;
    this.bannerTimeout = null;

    // Player physics state
    this.pos = new THREE.Vector3(0, 0, 5.4);
    this.vel = new THREE.Vector3();
    this.playerYaw = Math.PI; // Facing into the living room (-Z)
    this.camYaw = 0; // Orbit camera behind player (+Z), looking forward into -Z
    this.camPitch = 0.34;
    this.grounded = true;
    this.jumpsLeft = 2;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.standingMover = null;
    this.prevGrounded = true;

    // Run stats & power-ups
    this.maxHeight = 0;
    this.score = 0;
    this.coins = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.boostTimer = 0;
    this.hasShield = false;
    this.shadowY = 0;
    this.shake = 0;
    this.lastZone = '';

    // Input state
    this.keys = new Set();
    this.dragging = false;
    this.pointerLocked = false;
    this.lastPointer = { x: 0, y: 0 };
    this.touchMove = { x: 0, y: 0 };
    this.touchJump = false;

    this._bindEvents();
    this._updateRecordDisplays();
    this._setupTouchIfNeeded();

    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _initUI() {
    this.ui = {
      title: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      pause: document.getElementById('pause-screen'),
      gameover: document.getElementById('gameover-screen'),
      height: document.getElementById('hud-height'),
      score: document.getElementById('hud-score'),
      coins: document.getElementById('hud-coins'),
      comboChip: document.getElementById('hud-combo-chip'),
      combo: document.getElementById('hud-combo'),
      zone: document.getElementById('hud-zone'),
      best: document.getElementById('hud-best'),
      titleBestH: document.getElementById('title-best-height'),
      titleBestS: document.getElementById('title-best-score'),
      countdownBanner: document.getElementById('countdown-banner'),
      countdownSub: document.getElementById('countdown-sub'),
      countdownNum: document.getElementById('countdown-num'),
      warningBanner: document.getElementById('warning-banner'),
      powerupBars: document.getElementById('powerup-bars'),
      meterLava: document.getElementById('meter-lava'),
      meterPlayer: document.getElementById('meter-player'),
      meterBest: document.getElementById('meter-best'),
      meterDist: document.getElementById('meter-distance'),
      lavaVig: document.getElementById('lava-vignette'),
      freezeVig: document.getElementById('freeze-vignette'),
      popupContainer: document.getElementById('popup-container'),
      cameraHint: document.getElementById('camera-hint'),
      crosshair: document.getElementById('crosshair'),
      btnMute: document.getElementById('btn-mute'),
      btnCam: document.getElementById('btn-cam'),
      goTitle: document.getElementById('gameover-title'),
      goSub: document.getElementById('gameover-sub'),
      goHeight: document.getElementById('go-height'),
      goScore: document.getElementById('go-score'),
      goTime: document.getElementById('go-time'),
      goCoins: document.getElementById('go-coins'),
      goBest: document.getElementById('go-best'),
      newRecordBadge: document.getElementById('new-record-badge'),
      touchControls: document.getElementById('touch-controls'),
      touchJoystick: document.getElementById('touch-joystick'),
      touchKnob: document.getElementById('touch-knob'),
      touchJump: document.getElementById('touch-jump'),
    };
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd7ff);
    this.scene.fog = new THREE.FogExp2(0xe8d9c5, 0.011);

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 140);

    // Warm cozy house lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff5e4, 0x8d6346, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0cc, 1.35);
    this.sunLight.position.set(10, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    const d = 18;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const textures = createHouseTextures();
    this.map = new HouseMap(this.scene, textures);
    this.lava = new LavaSystem(this.scene, ROOM_HALF);
    this.player = new PlayerCharacter(this.scene);
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Buttons
    document.getElementById('btn-play').addEventListener('click', () => this.startGame());
    document.getElementById('btn-restart').addEventListener('click', () => this.startGame());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.startGame());
    document.getElementById('btn-resume').addEventListener('click', () => this.togglePause(false));
    document.getElementById('btn-menu').addEventListener('click', () => this.goToTitle());
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.goToTitle());
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
    this.ui.btnMute.addEventListener('click', () => this._toggleMute());
    this.ui.btnCam.addEventListener('click', () => this._toggleCamera());

    // Keyboard
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;

      this.keys.add(code);
      if (code === 'Space' && (this.state === 'playing' || this.state === 'countdown')) {
        this.jumpBufferTimer = JUMP_BUFFER;
      } else if (code === 'KeyV') {
        this._toggleCamera();
      } else if (code === 'KeyM') {
        this._toggleMute();
      } else if (code === 'KeyR' && (this.state === 'playing' || this.state === 'countdown' || this.state === 'gameover' || this.state === 'paused')) {
        this.startGame();
      } else if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing' || this.state === 'countdown') this.togglePause(true);
        else if (this.state === 'paused') this.togglePause(false);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Pointer drag OR Pointer Lock for effortless camera control everywhere
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.state !== 'playing' && this.state !== 'countdown') return;
      this.sound.unlock();
      this.dragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    });

    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing' && this.state !== 'countdown') return;
      let dx = 0;
      let dy = 0;
      if (this.pointerLocked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (this.dragging) {
        dx = e.clientX - this.lastPointer.x;
        dy = e.clientY - this.lastPointer.y;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      } else {
        return;
      }
      this.camYaw -= dx * 0.0055;
      this.camPitch = Math.max(-0.55, Math.min(1.15, this.camPitch + dy * 0.0048));
    });

    this.canvas.addEventListener('dblclick', () => {
      if ((this.state === 'playing' || this.state === 'countdown') && this.canvas.requestPointerLock) {
        this.canvas.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.ui.cameraHint.classList.toggle('hidden', this.pointerLocked || (this.state !== 'playing' && this.state !== 'countdown'));
    });

    // Touch controls
    let joyId = null;
    this.ui.touchJoystick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sound.unlock();
      const t = e.changedTouches[0];
      joyId = t.identifier;
      this._updateJoystick(t);
    }, { passive: false });

    this.ui.touchJoystick.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) this._updateJoystick(t);
      }
    }, { passive: false });

    const endJoy = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          joyId = null;
          this.touchMove.x = 0;
          this.touchMove.y = 0;
          this.ui.touchKnob.style.transform = 'translate(-50%, -50%)';
        }
      }
    };
    this.ui.touchJoystick.addEventListener('touchend', endJoy);
    this.ui.touchJoystick.addEventListener('touchcancel', endJoy);

    this.ui.touchJump.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.sound.unlock();
      this.jumpBufferTimer = JUMP_BUFFER;
    }, { passive: false });
  }

  _setupTouchIfNeeded() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.isTouch = isTouch;
  }

  _updateJoystick(touch) {
    const rect = this.ui.touchJoystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.touchMove.x = dx / maxR;
    this.touchMove.y = dy / maxR;
    this.ui.touchKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  _toggleMute() {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
  }

  _toggleCamera() {
    this.firstPerson = !this.firstPerson;
    this.ui.btnCam.textContent = this.firstPerson ? '🧑' : '🎥';
    this.ui.crosshair.classList.toggle('hidden', !this.firstPerson || (this.state !== 'playing' && this.state !== 'countdown'));
    this._popup(this.firstPerson ? 'Mode First-Person' : 'Mode Third-Person');
  }

  _updateRecordDisplays() {
    this.ui.titleBestH.textContent = `${this.best.height.toFixed(1)} m`;
    this.ui.titleBestS.textContent = `${this.best.score} pts`;
    this.ui.best.textContent = `${this.best.height.toFixed(1)} m`;
  }

  _popup(text) {
    const el = document.createElement('div');
    el.className = 'float-popup';
    el.textContent = text;
    this.ui.popupContainer.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  startGame() {
    this.sound.unlock();
    this.state = 'countdown';
    this.countdownLeft = COUNTDOWN_SECONDS;
    this.lastCountdownInt = COUNTDOWN_SECONDS + 1;
    this.runTime = 0;

    // Reset map pickups & lava
    this.map.resetPickups();
    this.lava.reset();

    // Reset player at cozy center rug facing the coffee table & sofa
    this.pos.set(0, 0.05, 5.4);
    this.vel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.grounded = true;
    this.prevGrounded = true;
    this.jumpsLeft = 2;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.standingMover = null;

    // Reset stats
    this.maxHeight = 0;
    this.score = 0;
    this.coins = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.boostTimer = 0;
    this.hasShield = false;
    this.shake = 0;
    this.lastZone = '';

    this.ui.title.classList.remove('visible');
    this.ui.pause.classList.remove('visible');
    this.ui.gameover.classList.remove('visible');
    this.ui.hud.classList.remove('hidden');
    this.ui.cameraHint.classList.toggle('hidden', this.isTouch);
    this.ui.crosshair.classList.toggle('hidden', !this.firstPerson);
    if (this.isTouch) this.ui.touchControls.classList.remove('hidden');
    this.ui.countdownBanner.classList.remove('hidden');
    this.ui.countdownSub.textContent = 'LAVA MUNCUL DALAM';
    this.ui.countdownNum.textContent = COUNTDOWN_SECONDS;
    if (this.bannerTimeout) { clearTimeout(this.bannerTimeout); this.bannerTimeout = null; }
    this.ui.warningBanner.classList.add('hidden');
    this.ui.lavaVig.style.opacity = '0';
    this.ui.freezeVig.style.opacity = '0';
    this.scene.fog.color.setHex(0xe8d9c5);
    this.scene.fog.density = 0.011;

    // Reset camera position behind player immediately so frame 1 looks right at the living room
    this.camera.position.set(this.pos.x, this.pos.y + 3.8, this.pos.z + 5.2);
    this.camera.lookAt(this.pos.x, this.pos.y + 1.25, this.pos.z - 2.0);
    this._popup('Cari sofa atau meja sekarang!');
  }

  togglePause(force) {
    if (this.state === 'playing' || this.state === 'countdown') {
      if (force === false) return;
      this.prevActiveState = this.state;
      this.state = 'paused';
      this.ui.pause.classList.add('visible');
      this.sound.updateLavaProximity(0, false, false);
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.state === 'paused') {
      if (force === true) return;
      this.state = this.prevActiveState || 'playing';
      this.ui.pause.classList.remove('visible');
      this.lastTime = performance.now();
    }
  }

  goToTitle() {
    this.state = 'title';
    this.lava.reset();
    this.sound.updateLavaProximity(0, false, false);
    if (this.bannerTimeout) { clearTimeout(this.bannerTimeout); this.bannerTimeout = null; }
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.hud.classList.add('hidden');
    this.ui.pause.classList.remove('visible');
    this.ui.gameover.classList.remove('visible');
    this.ui.title.classList.add('visible');
    this.ui.lavaVig.style.opacity = '0';
    this.ui.freezeVig.style.opacity = '0';
    this._updateRecordDisplays();
  }

  _triggerGameOver() {
    this.state = 'gameover';
    this.sound.playDeath();
    this.sound.updateLavaProximity(0, false, false);
    this.shake = 0.65;
    if (document.pointerLockElement) document.exitPointerLock();

    const finalHeight = Number(this.maxHeight.toFixed(1));
    const finalScore = Math.floor(this.score);
    let isNewRecord = false;
    if (finalScore > this.best.score || finalHeight > this.best.height) {
      isNewRecord = true;
      if (finalHeight > this.best.height) this.best.height = finalHeight;
      if (finalScore > this.best.score) this.best.score = finalScore;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.best));
      } catch {}
    }

    const quip = GAMEOVER_QUIPS[Math.floor(Math.random() * GAMEOVER_QUIPS.length)];
    this.ui.goTitle.textContent = isNewRecord ? '🔥 REKOR BARU!' : quip[0];
    this.ui.goSub.textContent = isNewRecord ? 'Mantap banget! Lo berhasil nembus rekor sebelumnya!' : quip[1];
    this.ui.goHeight.textContent = `${finalHeight.toFixed(1)} m`;
    this.ui.goScore.textContent = `${finalScore}`;
    this.ui.goTime.textContent = `${Math.floor(this.runTime)}d`;
    this.ui.goCoins.textContent = `${this.coins}`;
    this.ui.goBest.textContent = `${this.best.height.toFixed(1)} m • ${this.best.score} pts`;
    this.ui.newRecordBadge.classList.toggle('hidden', !isNewRecord);

    this.ui.warningBanner.classList.add('hidden');
    this.ui.countdownBanner.classList.add('hidden');
    this.ui.gameover.classList.add('visible');
    this._updateRecordDisplays();
  }

  _zoneLabel(y) {
    if (y < 6.0) return '🛋️ Ruang Tamu & Dapur';
    if (y < 14.0) return '🛏️ Balkon Kamar Tidur';
    if (y < 23.5) return '🌀 Loteng & Kipas Angin';
    return '🏗️ Menara Rumah Raksasa';
  }

  _stepPhysics(dt) {
    // Camera keyboard rotate fallback (Q / E)
    if (this.keys.has('KeyQ')) this.camYaw += 2.2 * dt;
    if (this.keys.has('KeyE')) this.camYaw -= 2.2 * dt;

    // Power-up timers
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    // Carry player with moving/rotating platform
    if (this.grounded && this.standingMover) {
      this.pos.x += (this.standingMover.vx || 0) * dt;
      this.pos.y += (this.standingMover.vy || 0) * dt;
      this.pos.z += (this.standingMover.vz || 0) * dt;
    }

    // Horizontal input relative to camera yaw
    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

    // Merge touch joystick
    inputForward -= this.touchMove.y;
    inputRight += this.touchMove.x;

    const mag = Math.hypot(inputForward, inputRight);
    if (mag > 1) {
      inputForward /= mag;
      inputRight /= mag;
    }

    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    const wishX = fwdX * inputForward + rightX * inputRight;
    const wishZ = fwdZ * inputForward + rightZ * inputRight;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const maxSpd = sprinting ? SPRINT_SPEED : WALK_SPEED;
    const accel = this.grounded ? 16 : 9;

    this.vel.x += (wishX * maxSpd - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wishZ * maxSpd - this.vel.z) * Math.min(1, accel * dt);

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.firstPerson) {
      this.playerYaw = this.camYaw + Math.PI;
    } else if (mag > 0.1 && horizSpeed > 0.4) {
      const targetYaw = Math.atan2(wishX, wishZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 14 * dt);
    }

    // Coyote & Jump Buffer
    if (this.grounded) this.coyoteTimer = COYOTE_TIME;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const jumpMult = this.boostTimer > 0 ? 1.3 : 1.0;
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.vel.y = JUMP_V * jumpMult;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpsLeft = 1;
        this.jumpBufferTimer = 0;
        this.standingMover = null;
        this.player.triggerSquash(1.28);
        this.player.spawnRing(this.pos, 0xfff0cc);
        this.sound.playJump(false);
      } else if (this.jumpsLeft > 0) {
        this.vel.y = DOUBLE_JUMP_V * jumpMult;
        this.jumpsLeft = 0;
        this.jumpBufferTimer = 0;
        this.player.triggerSquash(1.3);
        this.player.spawnRing(this.pos, this.boostTimer > 0 ? 0xa8ff57 : 0xffbe3b);
        this.sound.playJump(true);
      }
    }

    // Gravity
    this.vel.y -= GRAVITY * dt;
    this.vel.y = Math.max(-34, this.vel.y);

    // Move XZ + resolve collisions
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this._resolveHorizontalCollisions();

    // Clamp to house walls
    const lim = ROOM_HALF - PLAYER_RADIUS - 0.1;
    if (this.pos.x < -lim) { this.pos.x = -lim; this.vel.x = Math.max(0, this.vel.x); }
    if (this.pos.x > lim) { this.pos.x = lim; this.vel.x = Math.min(0, this.vel.x); }
    if (this.pos.z < -lim) { this.pos.z = -lim; this.vel.z = Math.max(0, this.vel.z); }
    if (this.pos.z > lim) { this.pos.z = lim; this.vel.z = Math.min(0, this.vel.z); }

    // Move Y + resolve vertical collisions
    const prevY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    this._resolveVerticalCollisions(prevY);

    // Ground floor collision (safe only during countdown!)
    if (this.pos.y < 0) {
      this.pos.y = 0;
      if (this.vel.y < -3) this.sound.playLand(Math.min(1, Math.abs(this.vel.y) / 14));
      this.vel.y = 0;
      this.grounded = true;
      this.jumpsLeft = 2;
      this.standingMover = null;
    }

    // Landing feel
    if (this.grounded && !this.prevGrounded) {
      this.player.triggerSquash(0.74);
      this.sound.playLand(0.5);
    } else if (this.grounded && horizSpeed > 2.2) {
      this.sound.playStep();
    }
    this.prevGrounded = this.grounded;

    // Shadow projection onto nearest surface directly beneath player
    this.shadowY = this._computeShadowY();

    // Check pickups (coins & power-ups)
    this._checkPickups();

    // Ensure infinite house tower stays built well above player
    this.map.ensureHeight(this.pos.y + 28);

    // Update score & height
    if (this.pos.y > this.maxHeight) {
      const gained = (this.pos.y - this.maxHeight) * 25;
      this.maxHeight = this.pos.y;
      this.score += gained;
    }
    if (this.state === 'playing') {
      this.score += dt * 4;
    }

    // Check lava collision during active play!
    if (this.lava.active && this.pos.y <= this.lava.level + 0.12) {
      if (this.lava.frozenTimer > 0) {
        // Walk safely on frozen ice surface!
        this.pos.y = this.lava.level + 0.12;
        this.vel.y = Math.max(0, this.vel.y);
        this.grounded = true;
        this.jumpsLeft = 2;
      } else if (this.hasShield) {
        // Shield bounce-save!
        this.hasShield = false;
        this.pos.y = this.lava.level + 0.6;
        this.vel.y = 19.5;
        this.grounded = false;
        this.jumpsLeft = 1;
        this.shake = 0.45;
        this.sound.playShieldSave();
        this.player.spawnBurst(this.pos, 0xffdd57, 14);
        this._popup('🛡️ PERISAI MENYELAMATKANMU!');
      } else {
        this._triggerGameOver();
      }
    }
  }

  _resolveHorizontalCollisions() {
    const r = PLAYER_RADIUS;
    for (const c of this.map.colliders) {
      if (this.pos.y + PLAYER_HEIGHT <= c.minY + 0.05 || this.pos.y >= c.maxY - 0.02) continue;

      // Small step-up forgiveness (e.g. rug edges or sofa seat lips)
      const stepDiff = c.maxY - this.pos.y;
      if (stepDiff > 0 && stepDiff <= 0.42 && this.vel.y >= -6) {
        if (this.pos.x + r > c.minX && this.pos.x - r < c.maxX && this.pos.z + r > c.minZ && this.pos.z - r < c.maxZ) {
          this.pos.y = c.maxY;
          this.vel.y = Math.max(0, this.vel.y);
          this.grounded = true;
          this.jumpsLeft = 2;
          continue;
        }
      }

      if (this.pos.x + r > c.minX && this.pos.x - r < c.maxX && this.pos.z + r > c.minZ && this.pos.z - r < c.maxZ) {
        const pushLeft = this.pos.x + r - c.minX;
        const pushRight = c.maxX - (this.pos.x - r);
        const pushBack = this.pos.z + r - c.minZ;
        const pushFront = c.maxZ - (this.pos.z - r);
        const minPush = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (minPush === pushLeft) { this.pos.x = c.minX - r; this.vel.x = Math.min(0, this.vel.x); }
        else if (minPush === pushRight) { this.pos.x = c.maxX + r; this.vel.x = Math.max(0, this.vel.x); }
        else if (minPush === pushBack) { this.pos.z = c.minZ - r; this.vel.z = Math.min(0, this.vel.z); }
        else { this.pos.z = c.maxZ + r; this.vel.z = Math.max(0, this.vel.z); }
      }
    }
  }

  _resolveVerticalCollisions(prevY) {
    const r = PLAYER_RADIUS * 0.92;
    this.grounded = false;
    this.standingMover = null;

    // Lookup helper to see if collider belongs to a mover or rotator
    const findPlatformMotion = (col) => {
      for (const m of this.map.movers) if (m.col === col) return m;
      for (const rot of this.map.rotators) if (rot.col === col) return rot;
      return null;
    };

    for (const c of this.map.colliders) {
      if (this.pos.x + r <= c.minX || this.pos.x - r >= c.maxX || this.pos.z + r <= c.minZ || this.pos.z - r >= c.maxZ) {
        continue;
      }

      // Landing on top
      if (this.vel.y <= 0 && prevY >= c.maxY - 0.35 && this.pos.y <= c.maxY + 0.08) {
        this.pos.y = c.maxY;
        if (c.bounce > 0) {
          this.vel.y = c.bounce * (this.boostTimer > 0 ? 1.15 : 1.0);
          this.grounded = false;
          this.jumpsLeft = 1;
          this.player.triggerSquash(1.38);
          this.player.spawnRing(this.pos, 0xffaa33);
          this.sound.playBounce();
          this.score += 10;
        } else {
          if (this.vel.y < -4) this.sound.playLand(Math.min(1, Math.abs(this.vel.y) / 14));
          this.vel.y = 0;
          this.grounded = true;
          this.jumpsLeft = 2;
          this.standingMover = findPlatformMotion(c);
        }
        continue;
      }

      // Head bonk from below (ignore very thin shelves so climbing feels forgiving)
      if (this.vel.y > 0 && prevY + PLAYER_HEIGHT <= c.minY + 0.25 && this.pos.y + PLAYER_HEIGHT >= c.minY) {
        if (c.maxY - c.minY > 0.65) {
          this.pos.y = c.minY - PLAYER_HEIGHT;
          this.vel.y = 0;
        }
      }
    }
  }

  _computeShadowY() {
    let bestY = this.lava.active ? this.lava.level : 0;
    for (const c of this.map.colliders) {
      if (this.pos.x > c.minX && this.pos.x < c.maxX && this.pos.z > c.minZ && this.pos.z < c.maxZ) {
        if (c.maxY <= this.pos.y + 0.12 && c.maxY > bestY) {
          bestY = c.maxY;
        }
      }
    }
    return bestY;
  }

  _checkPickups() {
    const px = this.pos.x;
    const py = this.pos.y + 0.9;
    const pz = this.pos.z;
    for (const p of this.map.pickups) {
      if (p.collected) continue;
      const d = Math.hypot(px - p.x, py - p.mesh.position.y, pz - p.z);
      if (d <= p.radius) {
        p.collected = true;
        p.mesh.visible = false;
        if (p.kind === 'coin') {
          this.coins++;
          this.combo = Math.min(8, this.combo + (this.comboTimer > 0 ? 1 : 0));
          this.comboTimer = 4.2;
          const pts = 50 * this.combo;
          this.score += pts;
          this.sound.playCoin(this.combo);
          this.player.spawnBurst(p.mesh.position, 0xffd43b, 6);
          if (this.combo >= 2) this._popup(`+${pts} (${this.combo}× COMBO!)`);
        } else if (p.kind === 'freeze') {
          this.lava.freeze(6.0);
          this.score += 120;
          this.sound.playPowerup('freeze');
          this.player.spawnBurst(p.mesh.position, 0x5ce1ff, 12);
          this._popup('❄️ LAVA MEMBEKU 6 DETIK!');
        } else if (p.kind === 'boost') {
          this.boostTimer = 7.5;
          this.score += 120;
          this.sound.playPowerup('boost');
          this.player.spawnBurst(p.mesh.position, 0xa8ff57, 12);
          this._popup('⚡ LOMPAT SUPER 7.5 DETIK!');
        } else if (p.kind === 'shield') {
          this.hasShield = true;
          this.score += 120;
          this.sound.playPowerup('shield');
          this.player.spawnBurst(p.mesh.position, 0xffdd57, 12);
          this._popup('🛡️ PERISAI LAVA AKTIF!');
        }
      }
    }
  }

  _updateCamera(dt) {
    if (this.state === 'title') {
      // Sweeping cozy house showcase diorama orbit
      const a = this.elapsed * 0.24;
      const r = 10.2;
      this.camera.position.set(Math.sin(a) * r, 7.6 + Math.sin(this.elapsed * 0.35) * 1.1, Math.cos(a) * r);
      this.camera.lookAt(0, 3.2, -1.5);
      return;
    }

    // Smooth sun follow so shadows stay crisp at any altitude!
    this.sunLight.position.set(10, this.pos.y + 20, 12);
    this.sunLight.target.position.set(0, this.pos.y, 0);

    // Subtle screen shake
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake - dt * 1.8);

    if (this.firstPerson) {
      const eyeY = this.pos.y + 1.48;
      this.camera.position.set(this.pos.x + sx, eyeY + sy, this.pos.z);
      const lookX = this.pos.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * 10;
      const lookY = eyeY - Math.sin(this.camPitch) * 10;
      const lookZ = this.pos.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * 10;
      this.camera.lookAt(lookX, lookY, lookZ);
    } else {
      const dist = 6.2;
      let cx = this.pos.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
      let cy = this.pos.y + 2.0 + Math.sin(this.camPitch) * dist;
      let cz = this.pos.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
      // Keep camera inside room walls so view is never blocked!
      const wallLim = ROOM_HALF - 0.55;
      cx = Math.max(-wallLim, Math.min(wallLim, cx));
      cz = Math.max(-wallLim, Math.min(wallLim, cz));
      cy = Math.max(this.lava.active ? this.lava.level + 0.9 : 1.1, cy);

      this.camera.position.lerp(new THREE.Vector3(cx + sx, cy + sy, cz), Math.min(1, dt * 14));
      this.camera.lookAt(this.pos.x, this.pos.y + 1.25, this.pos.z);
    }
  }

  _updateHUD() {
    this.ui.height.textContent = this.pos.y.toFixed(1);
    this.ui.score.textContent = Math.floor(this.score);
    this.ui.coins.textContent = this.coins;

    if (this.combo >= 2 && this.comboTimer > 0) {
      this.ui.comboChip.classList.remove('hidden');
      this.ui.combo.textContent = `${this.combo}×`;
    } else {
      this.ui.comboChip.classList.add('hidden');
    }

    const z = this._zoneLabel(this.pos.y);
    if (z !== this.lastZone) {
      this.lastZone = z;
      this.ui.zone.textContent = z;
    }

    // Power-up pills
    let puHTML = '';
    if (this.lava.frozenTimer > 0) {
      puHTML += `<div class="pu-pill freeze">❄️ Beku ${this.lava.frozenTimer.toFixed(1)}d</div>`;
    }
    if (this.boostTimer > 0) {
      puHTML += `<div class="pu-pill boost">⚡ Super Lompat ${this.boostTimer.toFixed(1)}d</div>`;
    }
    if (this.hasShield) {
      puHTML += `<div class="pu-pill shield">🛡️ Perisai Siap</div>`;
    }
    this.ui.powerupBars.innerHTML = puHTML;

    // Lava meter scale adapts as you climb higher
    const scaleTop = Math.max(26, Math.ceil((Math.max(this.pos.y, this.best.height) + 8) / 10) * 10);
    const lavaPct = this.lava.active ? Math.max(0, Math.min(100, (this.lava.level / scaleTop) * 100)) : 0;
    const playerPct = Math.max(0, Math.min(100, (this.pos.y / scaleTop) * 100));
    const bestPct = Math.max(0, Math.min(100, (this.best.height / scaleTop) * 100));

    this.ui.meterLava.style.height = `${lavaPct}%`;
    this.ui.meterPlayer.style.bottom = `${playerPct}%`;
    this.ui.meterBest.style.bottom = `${bestPct}%`;
    this.ui.meterBest.style.display = this.best.height > 0.5 ? 'block' : 'none';

    const dist = this.lava.active ? this.pos.y - this.lava.level : this.pos.y + 5;
    this.ui.meterDist.textContent = this.lava.active ? `${dist >= 0 ? '+' : ''}${dist.toFixed(1)}m` : 'AMAN';

    // Lava closeness vignette, fog warmth & ambient rumble
    if (this.lava.active && this.state === 'playing') {
      const closeness = Math.max(0, Math.min(1, 1 - dist / 6.0));
      const frozen = this.lava.frozenTimer > 0;
      this.ui.warningBanner.classList.toggle('hidden', dist > 3.2 || frozen);
      this.ui.lavaVig.style.opacity = frozen ? '0' : (closeness * 0.85).toFixed(2);
      this.ui.freezeVig.style.opacity = frozen ? '0.6' : '0';
      this.sound.updateLavaProximity(closeness, true, frozen);

      // Warm room atmosphere as lava rises!
      const lavaTint = new THREE.Color(0xe8d9c5).lerp(new THREE.Color(0xff9452), closeness * 0.45);
      this.scene.fog.color.copy(frozen ? new THREE.Color(0xa6dcf5) : lavaTint);
    } else if (this.state === 'countdown' || this.state === 'playing') {
      this.ui.warningBanner.classList.add('hidden');
      this.ui.lavaVig.style.opacity = '0';
      this.ui.freezeVig.style.opacity = '0';
      this.sound.updateLavaProximity(0, false, false);
    }
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.state === 'paused') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.map.update(dt, this.elapsed);

    if (this.state === 'countdown') {
      this.countdownLeft -= dt;
      const ceilSec = Math.ceil(this.countdownLeft);
      if (ceilSec < this.lastCountdownInt && ceilSec >= 1) {
        this.lastCountdownInt = ceilSec;
        this.ui.countdownNum.textContent = ceilSec;
        this.sound.playCountdown(false);
      }
      this._stepPhysics(dt);
      if (this.countdownLeft <= 0) {
        this.state = 'playing';
        this.lava.activate();
        this.sound.playCountdown(true);
        this.ui.countdownSub.textContent = 'PERINGATAN';
        this.ui.countdownNum.textContent = 'LAVA!';
        this.shake = 0.35;
        this.bannerTimeout = setTimeout(() => this.ui.countdownBanner.classList.add('hidden'), 1100);
      }
      this._updateHUD();
    } else if (this.state === 'playing') {
      this.runTime += dt;
      this.lava.update(dt, this.runTime, this.pos.y);
      this._stepPhysics(dt);
      this._updateHUD();
    } else if (this.state === 'gameover') {
      this.lava.update(dt, this.runTime + this.elapsed * 0.1, this.pos.y);
    }

    this.player.update(dt, {
      pos: this.pos,
      yaw: this.playerYaw,
      horizSpeed: Math.hypot(this.vel.x, this.vel.z),
      grounded: this.grounded,
      vy: this.vel.y,
      shadowY: this.state === 'title' ? 0 : this.shadowY,
      hasShield: this.hasShield,
      hasBoost: this.boostTimer > 0,
      isFirstPerson: this.firstPerson && (this.state === 'playing' || this.state === 'countdown'),
    });

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new LavaGame();
});
