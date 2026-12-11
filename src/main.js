import * as THREE from 'three';
import './style.css';
import { createGameAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
// =============================================
// NEON HEIST AUDIO SYSTEM
// =============================================

const gameAudio = createGameAudio();
let currentAudioMood = 'ambient';

function updateAudioMood() {
  let nextMood = 'ambient';

  const bossAlive = enemies.some(
    enemy => enemy.alive && enemy.type === 'boss'
  );

  const nearbyThreat = enemies.some(
    enemy =>
      enemy.alive &&
      enemy.type !== 'boss' &&
      enemy.group.position.distanceTo(player.position) < 13
  );

  if (bossAlive) {
    nextMood = 'boss';
  } else if (nearbyThreat) {
    nextMood = 'combat';
  }

  if (nextMood !== currentAudioMood) {
    currentAudioMood = nextMood;
    gameAudio.setMood(nextMood);
  }
}

// Create audio control panel
const audioPanel = document.createElement('div');
audioPanel.id = 'audio-panel';

audioPanel.innerHTML = `
  <button id="audio-mute-btn">🔊 SOUND ON</button>

  <label>
    MUSIC VOLUME
    <input
      id="music-volume"
      type="range"
      min="0"
      max="1"
      step="0.01"
      value="0.35"
    >
  </label>

  <label>
    SFX VOLUME
    <input
      id="sfx-volume"
      type="range"
      min="0"
      max="1"
      step="0.01"
      value="0.65"
    >
  </label>
`;

document.body.appendChild(audioPanel);

// Volume controls
$('music-volume').addEventListener('input', event => {
  gameAudio.setMusicVolume(Number(event.target.value));
});

$('sfx-volume').addEventListener('input', event => {
  gameAudio.setSfxVolume(Number(event.target.value));
});

// Mute / unmute
let audioMuted = false;

$('audio-mute-btn').addEventListener('click', () => {
  audioMuted = !audioMuted;
  gameAudio.toggleMute();

  $('audio-mute-btn').textContent = audioMuted
    ? '🔇 SOUND OFF'
    : '🔊 SOUND ON';
});

// Initial music mood
gameAudio.setMood('ambient');
// =============================================
// NEON HEIST: METRO LABYRINTH - HIGH-PERFORMANCE BUILD
// =============================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bc9e8);
scene.fog = new THREE.Fog(0xb8d8e9, 105, 205);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  180
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const gameContainer = document.querySelector('#game-container') || document.body;
gameContainer.appendChild(renderer.domElement);

// =============================================
// SETTINGS & GAME STATE
// =============================================

const LEADERBOARD_KEY = 'neon_heist_leaderboard';
const PLAYER_NAME_KEY = 'neon_heist_player_name';

let playerName = localStorage.getItem(PLAYER_NAME_KEY) || 'GHOST';
let gameStarted = false;
let gamePaused = false;

const GAME_TIME = 150;
const CELL = 6;
const SIZE = 19;
const WALL_HEIGHT = 9.5;

const PLAYER_SPEED = 7;
const SPRINT_SPEED = 10.5;

const MAX_HEALTH = 100;
const MAX_SHIELD = 100;
const MAX_MANA = 100;

let health = MAX_HEALTH;
let shield = MAX_SHIELD;
let mana = MAX_MANA;

let shieldRegenDelay = 0;
let shieldInvulnerableTimer = 0;
let empCooldown = 0;
let aegisCooldown = 0;

let score = 0;
let kills = 0;
let timeLeft = GAME_TIME;
let gameOver = false;
let bossDefeated = false;
let exitDoorUnlocked = false;
let swarmActive = false;

let yaw = 0;
let pitch = 0.18;

let firing = false;
let pointerLocked = false;
let shootCooldown = 0;

// Third-person shooter feel
let aiming = false;
let ads = 0;
let recoilDebt = 0;
let bloom = 0;
let shake = 0;
let flashTimer = 0;
let hitMarkerTimer = 0;
let damageVignetteTimer = 0;
let shieldVignetteTimer = 0;

let playerMoving = false;
let playerSprinting = false;
let moveInputX = 0;
let moveInputZ = 0;
let spawnTimer = 2.5;
let pathTimer = 0;

const keys = {};
const enemies = [];
const enemyProjectiles = [];
const wallObjects = [];
const shockwaves = [];
const combatEffects = [];
const clock = new THREE.Clock();

// =============================================
// LEADERBOARD DATA SYSTEM (TOP 10 ARCHIVE)
// =============================================
// =============================================
// LIVE PLAYER LEADERBOARD
// =============================================

function getLeaderboard() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    return [];
  }
}

function saveToLeaderboard(newEntry) {
  let list = getLeaderboard();

  list.push(newEntry);

  list.sort((a, b) => b.score - a.score || b.kills - a.kills);

  // Keep only the top 10 players
  list = list.slice(0, 10);

  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(list));
  } catch (error) {
    console.error('Could not save leaderboard:', error);
  }

  return list;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function renderLeaderboard(currentEntry = null) {
  const list = getLeaderboard();
  const tbody = $('leaderboard-rows');

  if (!tbody) return;

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-leaderboard">
          NO OPERATORS REGISTERED YET.
          <br>
          BE THE FIRST TO ENTER THE HEIST.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map((entry, index) => {
    const isCurrent = currentEntry &&
      entry.name === currentEntry.name &&
      entry.score === currentEntry.score &&
      entry.kills === currentEntry.kills;

    const rank = index + 1;

    let badgeClass = 'badge-fallen';

    if (entry.status === 'ESCAPED') {
      badgeClass = 'badge-escaped';
    } else if (entry.status === 'COLLAPSED') {
      badgeClass = 'badge-collapsed';
    }

    const medal = rank === 1 ? '🥇'
      : rank === 2 ? '🥈'
      : rank === 3 ? '🥉'
      : `#${rank}`;

    return `
      <tr class="${isCurrent ? 'current-player' : ''}">
        <td class="rank-col">${medal}</td>
        <td class="name-col">
          ${escapeHtml(entry.name)}
          ${isCurrent ? '<span class="you-tag">(YOU)</span>' : ''}
        </td>
        <td class="score-col">${entry.score}</td>
        <td class="kills-col">${entry.kills}</td>
        <td class="status-col">
          <span class="status-pill ${badgeClass}">
            ${entry.status}
          </span>
        </td>
      </tr>
    `;
  }).join('');
}

// =============================================
// OPTIMIZED SUBWAY LIGHTING
// =============================================

scene.add(new THREE.HemisphereLight(0xe8f7ff, 0x526b3d, 2.7));

const overheadLight = new THREE.DirectionalLight(0xfff1d2, 3.0);
overheadLight.position.set(35, 55, 24);
overheadLight.castShadow = true;
overheadLight.shadow.mapSize.width = 1024;
overheadLight.shadow.mapSize.height = 1024;
overheadLight.shadow.camera.near = 0.5;
overheadLight.shadow.camera.far = 85;
overheadLight.shadow.camera.left = -38;
overheadLight.shadow.camera.right = 38;
overheadLight.shadow.camera.top = 38;
overheadLight.shadow.camera.bottom = -38;
overheadLight.shadow.bias = -0.0005;
scene.add(overheadLight);

// =============================================
// MAZE GENERATION
// =============================================

const directions = [
  { x: 0, z: -1, wall: 0, opposite: 2 },
  { x: 1, z: 0, wall: 1, opposite: 3 },
  { x: 0, z: 1, wall: 2, opposite: 0 },
  { x: -1, z: 0, wall: 3, opposite: 1 }
];

const maze = [];

for (let z = 0; z < SIZE; z++) {
  maze[z] = [];
  for (let x = 0; x < SIZE; x++) {
    maze[z][x] = {
      visited: false,
      walls: [true, true, true, true]
    };
  }
}

function generateMaze() {
  const stack = [{ x: 0, z: 0 }];
  maze[0][0].visited = true;

  while (stack.length) {
    const current = stack[stack.length - 1];

    const available = directions.filter(d => {
      const nx = current.x + d.x;
      const nz = current.z + d.z;
      return (
        nx >= 0 &&
        nz >= 0 &&
        nx < SIZE &&
        nz < SIZE &&
        !maze[nz][nx].visited
      );
    });

    if (!available.length) {
      stack.pop();
      continue;
    }

    const d = available[Math.floor(Math.random() * available.length)];
    const nx = current.x + d.x;
    const nz = current.z + d.z;

    maze[current.z][current.x].walls[d.wall] = false;
    maze[nz][nx].walls[d.opposite] = false;

    maze[nz][nx].visited = true;
    stack.push({ x: nx, z: nz });
  }
}

generateMaze();

function worldX(x) {
  return (x - SIZE / 2 + 0.5) * CELL;
}

function worldZ(z) {
  return (z - SIZE / 2 + 0.5) * CELL;
}

function cellAt(position) {
  return {
    x: Math.floor(position.x / CELL + SIZE / 2),
    z: Math.floor(position.z / CELL + SIZE / 2)
  };
}

const startExit = directions.find(d => !maze[0][0].walls[d.wall]);
if (startExit) {
  yaw = Math.atan2(startExit.x, -startExit.z);
}

// =============================================
// METRO FLOOR & INSTANCED RAILWAY TRACKS (BATCHED)
// =============================================

const floorMat = new THREE.MeshStandardMaterial({
  color: 0x66834b,
  roughness: 1,
  metalness: 0
});

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(SIZE * CELL + 4, SIZE * CELL + 4),
  floorMat
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const railSteelMat = new THREE.MeshStandardMaterial({
  color: 0x8896a2, metalness: 0.85, roughness: 0.25
});

const sleeperWoodMat = new THREE.MeshStandardMaterial({
  color: 0x221c18, roughness: 0.9, metalness: 0.1
});

const sleeperMatrices = [];
const railMatrices = [];
const dummy = new THREE.Object3D();
const GAUGE = 1.6;

for (let z = 0; z < SIZE; z++) {
  for (let x = 0; x < SIZE; x++) {
    const cell = maze[z][x];
    const cx = worldX(x);
    const cz = worldZ(z);

    const isNS = !cell.walls[0] || !cell.walls[2];
    const isEW = !cell.walls[1] || !cell.walls[3];

    if (isNS || isEW) {
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * 1.5;
        dummy.position.set(
          isNS ? cx : cx + offset,
          0.03,
          isNS ? cz + offset : cz
        );
        dummy.rotation.set(0, isNS ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sleeperMatrices.push(dummy.matrix.clone());
      }

      for (const side of [-1, 1]) {
        dummy.position.set(
          isNS ? cx + (side * GAUGE) / 2 : cx,
          0.08,
          isNS ? cz : cz + (side * GAUGE) / 2
        );
        dummy.rotation.set(0, isNS ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railMatrices.push(dummy.matrix.clone());
      }
    }
  }
}

const sleeperGeo = new THREE.BoxGeometry(GAUGE + 0.6, 0.06, 0.28);
const sleeperInstanced = new THREE.InstancedMesh(sleeperGeo, sleeperWoodMat, sleeperMatrices.length);
for (let i = 0; i < sleeperMatrices.length; i++) {
  sleeperInstanced.setMatrixAt(i, sleeperMatrices[i]);
}
sleeperInstanced.instanceMatrix.needsUpdate = true;
sleeperInstanced.receiveShadow = true;
scene.add(sleeperInstanced);

const railGeo = new THREE.BoxGeometry(0.08, 0.1, CELL);
const railInstanced = new THREE.InstancedMesh(railGeo, railSteelMat, railMatrices.length);
for (let i = 0; i < railMatrices.length; i++) {
  railInstanced.setMatrixAt(i, railMatrices[i]);
}
railInstanced.instanceMatrix.needsUpdate = true;
railInstanced.receiveShadow = true;
scene.add(railInstanced);

// =============================================
// METRO WALLS & BATCHED ARCHES / HAZARDS
// =============================================

const metroWallGeo = new THREE.BoxGeometry(CELL, WALL_HEIGHT, 0.5);
const metroWallMat = new THREE.MeshStandardMaterial({
  color: 0xaaa58e,
  roughness: 0.96,
  metalness: 0.02
});

const hazardMat = new THREE.MeshBasicMaterial({ color: 0xffbb00 });
const conduitMat = new THREE.MeshStandardMaterial({ color: 0x68716f, metalness: 0.55, roughness: 0.45 });
const steelArchMat = new THREE.MeshStandardMaterial({ color: 0x68746c, metalness: 0.55, roughness: 0.4 });
const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff2b8 });

const hazardMatrices = [];
const conduitMatrices = [];

function createMetroWall(x, z, horizontal) {
  const wall = new THREE.Mesh(metroWallGeo, metroWallMat);
  const THICKNESS = 0.4;
  const LENGTH = CELL + THICKNESS;

  if (horizontal) {
    wall.scale.x = LENGTH / CELL;
    wall.scale.z = THICKNESS / 0.5;
  } else {
    wall.scale.x = THICKNESS / CELL;
    wall.scale.z = LENGTH / 0.5;
  }

  wall.position.set(x, WALL_HEIGHT / 2, z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  scene.add(wall);
  wallObjects.push(wall);

  dummy.position.set(x, 0.25, z);
  dummy.rotation.set(0, horizontal ? 0 : Math.PI / 2, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  hazardMatrices.push(dummy.matrix.clone());

  dummy.position.set(x, 3.4, z);
  dummy.rotation.set(horizontal ? Math.PI / 2 : 0, 0, horizontal ? 0 : Math.PI / 2);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  conduitMatrices.push(dummy.matrix.clone());
}

for (let z = 0; z < SIZE; z++) {
  for (let x = 0; x < SIZE; x++) {
    const cell = maze[z][x];
    const cx = worldX(x);
    const cz = worldZ(z);

    if (cell.walls[0]) createMetroWall(cx, cz - CELL / 2, true);
    if (cell.walls[3]) createMetroWall(cx - CELL / 2, cz, false);
    if (x === SIZE - 1 && cell.walls[1]) createMetroWall(cx + CELL / 2, cz, false);
    if (z === SIZE - 1 && cell.walls[2]) createMetroWall(cx, cz + CELL / 2, true);
  }
}

// MAZE RUNNER ENVIRONMENT DETAILS: sandstone coping, ivy and planted corners.
const wallCapMat = new THREE.MeshStandardMaterial({ color: 0xc5b99a, roughness: 0.9 });
const ivyStemMat = new THREE.MeshStandardMaterial({ color: 0x315b32, roughness: 1 });
const ivyLeafMat = new THREE.MeshStandardMaterial({ color: 0x4f873c, roughness: 0.95 });
const shrubMat = new THREE.MeshStandardMaterial({ color: 0x47763a, roughness: 1 });
const flowerMat = new THREE.MeshStandardMaterial({ color: 0xe6c66e, roughness: 1 });

function decorateMazeWall(x, z, horizontal, seed) {
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(horizontal ? CELL + 0.55 : 0.68, 0.32, horizontal ? 0.68 : CELL + 0.55),
    wallCapMat
  );
  cap.position.set(x, WALL_HEIGHT + 0.12, z);
  cap.castShadow = true;
  scene.add(cap);

  if (seed % 3 !== 0) return;
  const faceOffset = horizontal ? 0.29 : 0.29;
  const faceX = x + (horizontal ? 0 : faceOffset);
  const faceZ = z + (horizontal ? faceOffset : 0);
  const vineCount = 2 + (seed % 2);
  for (let v = 0; v < vineCount; v++) {
    const along = (v - (vineCount - 1) / 2) * 1.35;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 4.6 + (v % 2) * 0.8, 6),
      ivyStemMat
    );
    stem.position.set(
      faceX + (horizontal ? along : 0),
      2.7,
      faceZ + (horizontal ? 0 : along)
    );
    scene.add(stem);

    for (let leaf = 0; leaf < 5; leaf++) {
      const leafMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 7, 6),
        ivyLeafMat
      );
      const side = leaf % 2 ? 1 : -1;
      leafMesh.scale.set(1.35, 0.55, 0.8);
      leafMesh.position.set(
        faceX + (horizontal ? along + side * 0.24 : side * 0.24),
        0.9 + leaf * 0.86,
        faceZ + (horizontal ? side * 0.24 : along)
      );
      scene.add(leafMesh);
    }
  }
}

let wallDecorationSeed = 0;
for (let z = 0; z < SIZE; z++) {
  for (let x = 0; x < SIZE; x++) {
    const cell = maze[z][x];
    const cx = worldX(x);
    const cz = worldZ(z);
    if (cell.walls[0]) decorateMazeWall(cx, cz - CELL / 2, true, wallDecorationSeed++);
    if (cell.walls[3]) decorateMazeWall(cx - CELL / 2, cz, false, wallDecorationSeed++);
    if (x === SIZE - 1 && cell.walls[1]) decorateMazeWall(cx + CELL / 2, cz, false, wallDecorationSeed++);
    if (z === SIZE - 1 && cell.walls[2]) decorateMazeWall(cx, cz + CELL / 2, true, wallDecorationSeed++);
  }
}

// Small planted corners add scale and colour without blocking the maze lanes.
for (let z = 1; z < SIZE - 1; z += 2) {
  for (let x = 1; x < SIZE - 1; x += 2) {
    if ((x * 7 + z * 11) % 5 !== 0 || (x < 3 && z < 3)) continue;
    const cx = worldX(x);
    const cz = worldZ(z);
    for (const [ox, oz] of [[-1.75, -1.65], [1.75, 1.65]]) {
      const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 7), shrubMat);
      shrub.scale.set(1.35, 0.7, 1);
      shrub.position.set(cx + ox, 0.32, cz + oz);
      scene.add(shrub);
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), flowerMat);
      flower.position.set(cx + ox + 0.18, 0.62, cz + oz);
      scene.add(flower);
    }
  }
}

const hazardGeo = new THREE.BoxGeometry(CELL, 0.16, 0.08);
const hazardInstanced = new THREE.InstancedMesh(hazardGeo, hazardMat, hazardMatrices.length);
for (let i = 0; i < hazardMatrices.length; i++) {
  hazardInstanced.setMatrixAt(i, hazardMatrices[i]);
}
hazardInstanced.instanceMatrix.needsUpdate = true;
scene.add(hazardInstanced);

const conduitGeo = new THREE.CylinderGeometry(0.03, 0.03, CELL, 6);
const conduitInstanced = new THREE.InstancedMesh(conduitGeo, conduitMat, conduitMatrices.length);
for (let i = 0; i < conduitMatrices.length; i++) {
  conduitInstanced.setMatrixAt(i, conduitMatrices[i]);
}
conduitInstanced.instanceMatrix.needsUpdate = true;
scene.add(conduitInstanced);

const archPostMatrices = [];
const archBeamMatrices = [];
const archTubeMatrices = [];

for (let z = 0; z < SIZE; z += 2) {
  for (let x = 0; x < SIZE; x += 2) {
    if (Math.hypot(x, z) > 1.5) {
      const cx = worldX(x);
      const cz = worldZ(z);

      dummy.position.set(cx - 2.2, WALL_HEIGHT / 2, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archPostMatrices.push(dummy.matrix.clone());

      dummy.position.set(cx + 2.2, WALL_HEIGHT / 2, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archPostMatrices.push(dummy.matrix.clone());

      dummy.position.set(cx, WALL_HEIGHT - 0.2, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archBeamMatrices.push(dummy.matrix.clone());

      dummy.position.set(cx, WALL_HEIGHT - 0.45, cz);
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archTubeMatrices.push(dummy.matrix.clone());
    }
  }
}

const postGeo = new THREE.BoxGeometry(0.35, WALL_HEIGHT, 0.35);
const postInstanced = new THREE.InstancedMesh(postGeo, steelArchMat, archPostMatrices.length);
for (let i = 0; i < archPostMatrices.length; i++) {
  postInstanced.setMatrixAt(i, archPostMatrices[i]);
}
postInstanced.instanceMatrix.needsUpdate = true;
scene.add(postInstanced);

const beamGeo = new THREE.BoxGeometry(4.8, 0.35, 0.4);
const beamInstanced = new THREE.InstancedMesh(beamGeo, steelArchMat, archBeamMatrices.length);
for (let i = 0; i < archBeamMatrices.length; i++) {
  beamInstanced.setMatrixAt(i, archBeamMatrices[i]);
}
beamInstanced.instanceMatrix.needsUpdate = true;
scene.add(beamInstanced);

const tubeGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6);
const tubeInstanced = new THREE.InstancedMesh(tubeGeo, lampGlowMat, archTubeMatrices.length);
for (let i = 0; i < archTubeMatrices.length; i++) {
  tubeInstanced.setMatrixAt(i, archTubeMatrices[i]);
}
tubeInstanced.instanceMatrix.needsUpdate = true;
scene.add(tubeInstanced);

// =============================================
// METRO BLAST AIRLOCK (EXIT PORTAL)
// =============================================

const exitCellX = SIZE - 1;
const exitCellZ = SIZE - 1;
const exitPos = new THREE.Vector3(worldX(exitCellX), 0, worldZ(exitCellZ));

const portalGroup = new THREE.Group();
portalGroup.position.copy(exitPos);
scene.add(portalGroup);

const blastPillarMat = new THREE.MeshStandardMaterial({
  color: 0x151d24,
  metalness: 0.85,
  roughness: 0.25
});

const blastLeft = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.5, 0.9), blastPillarMat);
blastLeft.position.set(-1.8, 3.25, 0);
portalGroup.add(blastLeft);

const blastRight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.5, 0.9), blastPillarMat);
blastRight.position.set(1.8, 3.25, 0);
portalGroup.add(blastRight);

const blastHeader = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.9, 1.0), blastPillarMat);
blastHeader.position.set(0, 6.1, 0);
portalGroup.add(blastHeader);

const vortexOuter = new THREE.Mesh(
  new THREE.TorusGeometry(1.6, 0.08, 12, 32),
  new THREE.MeshBasicMaterial({ color: 0xff3344 })
);
vortexOuter.position.set(0, 3.2, 0);
portalGroup.add(vortexOuter);

const vortexInner = new THREE.Mesh(
  new THREE.TorusGeometry(1.2, 0.06, 12, 32),
  new THREE.MeshBasicMaterial({ color: 0xffaa00 })
);
vortexInner.position.set(0, 3.2, 0);
portalGroup.add(vortexInner);

const portalCoreMat = new THREE.MeshBasicMaterial({
  color: 0xff2200,
  transparent: true,
  opacity: 0.45,
  side: THREE.DoubleSide
});
const portalCore = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), portalCoreMat);
portalCore.position.set(0, 3.2, 0);
portalGroup.add(portalCore);

const beaconMat = new THREE.MeshBasicMaterial({
  color: 0xff3344,
  transparent: true,
  opacity: 0.25
});
const beacon = new THREE.Mesh(
  new THREE.CylinderGeometry(0.4, 1.2, 45, 12, 1, true),
  beaconMat
);
beacon.position.set(0, 22.5, 0);
portalGroup.add(beacon);

const portalLight = new THREE.PointLight(0xff3344, 30, 20);
portalLight.position.set(0, 3.5, 0);
portalGroup.add(portalLight);

function updatePortalVortex(delta) {
  vortexOuter.rotation.z += 1.8 * delta;
  vortexInner.rotation.z -= 2.4 * delta;

  if (exitDoorUnlocked) {
    vortexOuter.material.color.setHex(0x00ffaa);
    vortexInner.material.color.setHex(0x00ffdd);
    portalCoreMat.color.setHex(0x00ffcc);
    portalCoreMat.opacity = 0.75;
    beaconMat.color.setHex(0x00ffaa);
    beaconMat.opacity = 0.45;
    portalLight.color.setHex(0x00ffcc);
  }
}

// =============================================
// LASER GRIDS — TINY CUTOFF BUTTON
// =============================================

const laserGates = [];
const LASER_SPAN = 4.35;
let laserTime = 0;

function refreshExitLock() {
  const vaultLasersLive = laserGates.some(gate => gate.role === 'exit' && gate.active);
  exitDoorUnlocked = bossDefeated && !vaultLasersLive;
}
function addLaserCurtain(opening, role, withButton) {
  const group = new THREE.Group();
  group.position.set(opening.x, 0, opening.z);
  scene.add(group);

  const half = LASER_SPAN / 2;
  const postHeight = 3.2;

  const postMaterial = new THREE.MeshStandardMaterial({
    color: 0x18232b,
    metalness: 0.8,
    roughness: 0.3
  });

  const beamMaterial = new THREE.MeshBasicMaterial({
    color: 0xff2244,
    transparent: true,
    opacity: 0.75
  });

  let postA;
  let postB;

  if (opening.axis === 'x') {
    postA = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, postHeight, 0.18),
      postMaterial
    );
    postB = postA.clone();

    postA.position.set(0, postHeight / 2, -half);
    postB.position.set(0, postHeight / 2, half);
  } else {
    postA = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, postHeight, 0.18),
      postMaterial
    );
    postB = postA.clone();

    postA.position.set(-half, postHeight / 2, 0);
    postB.position.set(half, postHeight / 2, 0);
  }

  group.add(postA, postB);

  const beams = [];

  for (const y of [0.65, 1.45, 2.25]) {
    const geometry = opening.axis === 'x'
      ? new THREE.BoxGeometry(0.045, 0.045, LASER_SPAN)
      : new THREE.BoxGeometry(LASER_SPAN, 0.045, 0.045);

    const beam = new THREE.Mesh(geometry, beamMaterial.clone());
    beam.position.y = y;

    group.add(beam);
    beams.push(beam);
  }

  const nearIsA =
    (opening.ax + opening.az) <=
    (opening.bx + opening.bz);

  const face = nearIsA ? -1 : 1;

  let button = null;

  if (withButton) {
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0x0c1014,
        metalness: 0.5,
        roughness: 0.45
      })
    );

    button = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.035),
      new THREE.MeshBasicMaterial({
        color: 0x7dfff2
      })
    );

    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.055, 0.09, 16),
      new THREE.MeshBasicMaterial({
        color: 0x00ffe8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );

    if (opening.axis === 'x') {
      housing.position.set(face * 0.22, 1.48, half - 0.22);
      button.position.set(face * 0.26, 1.48, half - 0.22);
      glow.position.copy(button.position);
      glow.rotation.y = Math.PI / 2;
    } else {
      housing.position.set(half - 0.22, 1.48, face * 0.22);
      button.position.set(half - 0.22, 1.48, face * 0.26);
      glow.position.copy(button.position);
    }

    group.add(housing, button, glow);
  }

  const gate = {
    group,
    beams,
    button,
    role,
    axis: opening.axis,
    x: opening.x,
    z: opening.z,
    half: half - 0.05,
    active: true,
    phase: Math.random() * Math.PI * 2,
    damageCooldown: 0
  };

  if (button) {
    button.userData.gate = gate;
  }

  if (role === 'trap') {
    gate.trap = true;
    gate.trapClock = Math.random() * 8.5;
    gate.trapCycle = 8.5;
    gate.trapWarning = 1.8;
    gate.active = false;
    for (const beam of gate.beams) {
      beam.visible = false;
      beam.material.color.setHex(0xffb52e);
    }
  }

  laserGates.push(gate);
}

function placeLaserGates() {
  const openings = [];
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (x < SIZE - 1 && !maze[z][x].walls[1]) {
        openings.push({
          x: (worldX(x) + worldX(x + 1)) / 2,
          z: worldZ(z),
          axis: 'x',
          ax: x,
          az: z,
          bx: x + 1,
          bz: z
        });
      }
      if (z < SIZE - 1 && !maze[z][x].walls[2]) {
        openings.push({
          x: worldX(x),
          z: (worldZ(z) + worldZ(z + 1)) / 2,
          axis: 'z',
          ax: x,
          az: z,
          bx: x,
          bz: z + 1
        });
      }
    }
  }

  const isExit = opening =>
    (opening.ax === exitCellX && opening.az === exitCellZ) ||
    (opening.bx === exitCellX && opening.bz === exitCellZ);

  const exitOpenings = openings.filter(isExit);
  exitOpenings.forEach((opening, index) => addLaserCurtain(opening, 'exit', index === 0));

  const corridor = openings.filter(opening => {
    if (isExit(opening)) return false;
    return (opening.ax + opening.az) >= 4 && (opening.bx + opening.bz) >= 4;
  });

  const chosen = new Set();
  for (const t of [0.28, 0.7]) {
    if (!corridor.length) break;
    const index = Math.min(corridor.length - 1, Math.floor(corridor.length * t));
    if (chosen.has(index)) continue;
    chosen.add(index);
    addLaserCurtain(corridor[index], 'corridor', true);
  }

  // Timed tripwire traps: amber warning, active red beams, then a safe cooldown.
  for (const t of [0.46, 0.86]) {
    if (!corridor.length) break;
    const index = Math.min(corridor.length - 1, Math.floor(corridor.length * t));
    if (chosen.has(index)) continue;
    chosen.add(index);
    addLaserCurtain(corridor[index], 'trap', false);
  }
}

placeLaserGates();

function disableLaserGate(gate) {
  if (!gate || !gate.active) return;

  const targets = gate.role === 'exit'
    ? laserGates.filter(item => item.role === 'exit')
    : [gate];

  for (const item of targets) {
    item.active = false;
    for (const beam of item.beams) beam.visible = false;
  }

  if (gate.button) gate.button.material.color.setHex(0x1f6b52);
  score += gate.role === 'exit' ? 400 : 200;
  refreshExitLock();
  showMessage(
    gate.role === 'exit'
      ? 'VAULT LASERS OFFLINE — PORTAL IS CLEAR'
      : 'LASER GRID OFFLINE',
    '#00ffcc'
  );
}

function laserCrossing(prev, next) {
  for (const gate of laserGates) {
    if (!gate.active) continue;

    if (gate.axis === 'x') {
      const z = (prev.z + next.z) * 0.5;
      if (z < gate.z - gate.half || z > gate.z + gate.half) continue;
      const crossed = (prev.x - gate.x) * (next.x - gate.x) <= 0;
      const inside = Math.abs(next.x - gate.x) < 0.2;
      if (crossed || inside) return gate;
    } else {
      const x = (prev.x + next.x) * 0.5;
      if (x < gate.x - gate.half || x > gate.x + gate.half) continue;
      const crossed = (prev.z - gate.z) * (next.z - gate.z) <= 0;
      const inside = Math.abs(next.z - gate.z) < 0.2;
      if (crossed || inside) return gate;
    }
  }
  return null;
}

function updateLaserGates(delta) {
  laserTime += delta;
  for (const gate of laserGates) {
    if (gate.damageCooldown > 0) gate.damageCooldown -= delta;

    if (gate.trap) {
      gate.trapClock = (gate.trapClock + delta) % gate.trapCycle;
      const warning = gate.trapClock < gate.trapWarning;
      const activeEnd = gate.trapWarning + 4.5;
      const shouldBeActive = gate.trapClock >= gate.trapWarning && gate.trapClock < activeEnd;
      if (gate.active !== shouldBeActive) {
        gate.active = shouldBeActive;
        for (const beam of gate.beams) beam.visible = shouldBeActive || warning;
      }
      for (const beam of gate.beams) {
        beam.material.color.setHex(warning ? 0xffb52e : 0xff2244);
        beam.material.opacity = warning
          ? 0.28 + Math.sin(laserTime * 9) * 0.18
          : 0.62 + Math.sin(laserTime * 16 + gate.phase) * 0.28;
      }
      continue;
    }

    if (!gate.active) continue;
    const pulse = 0.62 + Math.sin(laserTime * 16 + gate.phase) * 0.28;
    for (const beam of gate.beams) beam.material.opacity = pulse;
  }
}

// =============================================
// HUMAN SPECIAL OPERATIONS SOLDIER MODEL
// =============================================

const player = new THREE.Group();
scene.add(player);

const soldierFlashlight = new THREE.PointLight(0xaad4f8, 20, 16);
soldierFlashlight.position.set(0, 1.4, -0.6);
player.add(soldierFlashlight);

const camoFatigues = new THREE.MeshStandardMaterial({
  color: 0x333b37,
  roughness: 0.85,
  metalness: 0.05
});

const plateCarrierMat = new THREE.MeshStandardMaterial({
  color: 0x1d2421,
  roughness: 0.7,
  metalness: 0.15
});

const skinMat = new THREE.MeshStandardMaterial({
  color: 0xd29d78,
  roughness: 0.65,
  metalness: 0.05
});

const tacticalBlack = new THREE.MeshStandardMaterial({
  color: 0x121517,
  roughness: 0.6,
  metalness: 0.25
});

const helmetMat = new THREE.MeshStandardMaterial({
  color: 0x27302c,
  roughness: 0.5,
  metalness: 0.2
});

const goggleLens = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

function part(geometry, material, parent, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function limb(from, to, radius, material, parent) {
  const dir = to.clone().sub(from);
  const length = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 6),
    material
  );
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function solveElbow(shoulder, hand, upperLength, foreLength, pole) {
  const toHand = hand.clone().sub(shoulder);
  const reach = Math.min(toHand.length(), upperLength + foreLength - 0.001);
  const dir = toHand.normalize();
  const along =
    (upperLength * upperLength - foreLength * foreLength + reach * reach) /
    (2 * reach);
  const height = Math.sqrt(
    Math.max(0, upperLength * upperLength - along * along)
  );
  const side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  return shoulder.clone().addScaledVector(dir, along).addScaledVector(side, height);
}

// Pelvis & Duty Belt
part(new THREE.BoxGeometry(0.56, 0.2, 0.36), camoFatigues, player, 0, 0.95, 0);
part(new THREE.BoxGeometry(0.58, 0.08, 0.38), tacticalBlack, player, 0, 1.02, 0);

// Legs & Combat Boots
function buildHumanLeg(side) {
  const hip = new THREE.Group();
  hip.position.set(side * 0.19, 0.95, 0);
  player.add(hip);

  part(new THREE.CapsuleGeometry(0.14, 0.32, 4, 6), camoFatigues, hip, 0, -0.24, 0);

  if (side === 1) {
    part(new THREE.BoxGeometry(0.12, 0.22, 0.16), tacticalBlack, hip, 0.15, -0.22, 0);
  }

  const knee = new THREE.Group();
  knee.position.y = -0.48;
  hip.add(knee);

  part(new THREE.BoxGeometry(0.18, 0.14, 0.08), tacticalBlack, knee, 0, 0.02, -0.12);
  part(new THREE.CapsuleGeometry(0.11, 0.28, 4, 6), camoFatigues, knee, 0, -0.22, 0);
  part(new THREE.BoxGeometry(0.2, 0.22, 0.34), tacticalBlack, knee, 0, -0.38, -0.05);

  return { hip, knee };
}

const legL = buildHumanLeg(-1);
const legR = buildHumanLeg(1);

// Upper Body & Ballistic Plate Carrier
const upper = new THREE.Group();
upper.position.y = 0.95;
player.add(upper);

const chest = part(new THREE.CylinderGeometry(0.38, 0.32, 0.75, 8), camoFatigues, upper, 0, 0.42, 0);
chest.scale.z = 0.65;

part(new THREE.BoxGeometry(0.62, 0.48, 0.34), plateCarrierMat, upper, 0, 0.48, 0);

for (const xOff of [-0.14, 0, 0.14]) {
  part(new THREE.BoxGeometry(0.1, 0.18, 0.08), plateCarrierMat, upper, xOff, 0.44, -0.2);
}

part(new THREE.BoxGeometry(0.44, 0.45, 0.2), plateCarrierMat, upper, 0, 0.48, 0.22);
part(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6), tacticalBlack, upper, 0.16, 0.85, 0.25);

part(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 6), skinMat, upper, 0, 0.86, 0);

const head = new THREE.Group();
head.position.set(0, 0.96, 0);
upper.add(head);

const faceMesh = part(new THREE.SphereGeometry(0.22, 12, 10), skinMat, head, 0, 0.12, 0);
faceMesh.scale.set(0.9, 1.05, 1.0);

part(new THREE.BoxGeometry(0.32, 0.18, 0.34), tacticalBlack, head, 0, 0.06, -0.04);

const helmet = part(new THREE.SphereGeometry(0.26, 12, 10), helmetMat, head, 0, 0.22, 0.02);
helmet.scale.set(1.02, 0.92, 1.08);

part(new THREE.BoxGeometry(0.38, 0.1, 0.14), tacticalBlack, head, 0, 0.15, -0.2);
part(new THREE.BoxGeometry(0.34, 0.07, 0.02), goggleLens, head, 0, 0.15, -0.27);

for (const s of [-1, 1]) {
  part(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 6), tacticalBlack, head, s * 0.25, 0.18, 0).rotation.z = Math.PI / 2;
}

// Tactical Assault Rifle
const rifle = new THREE.Group();
rifle.position.set(0.28, 0.54, -0.62);
upper.add(rifle);

part(new THREE.BoxGeometry(0.1, 0.14, 0.65), tacticalBlack, rifle, 0, 0, 0);
part(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 6), tacticalBlack, rifle, 0, 0.01, -0.35).rotation.x = Math.PI / 2;
part(new THREE.BoxGeometry(0.08, 0.26, 0.12), tacticalBlack, rifle, 0, -0.16, 0.05).rotation.x = 0.2;
part(new THREE.BoxGeometry(0.08, 0.18, 0.1), tacticalBlack, rifle, 0, -0.15, 0.22).rotation.x = -0.25;
part(new THREE.BoxGeometry(0.08, 0.14, 0.22), plateCarrierMat, rifle, 0, 0.02, 0.35);

part(new THREE.BoxGeometry(0.06, 0.08, 0.18), tacticalBlack, rifle, 0, 0.11, -0.05);
part(new THREE.BoxGeometry(0.02, 0.02, 0.02), goggleLens, rifle, 0, 0.11, -0.14);

const muzzleAnchor = new THREE.Object3D();
muzzleAnchor.position.set(0, 0.01, -0.6);
rifle.add(muzzleAnchor);

function buildHumanArm(side, hand, pole) {
  const shoulder = new THREE.Vector3(side * 0.46, 0.72, 0);
  const elbow = solveElbow(shoulder, hand, 0.6, 0.6, pole);

  limb(shoulder, elbow, 0.09, camoFatigues, upper);
  const foreDir = hand.clone().sub(elbow);
  const midArm = elbow.clone().addScaledVector(foreDir, 0.45);
  limb(elbow, midArm, 0.08, skinMat, upper);
  limb(midArm, hand, 0.085, tacticalBlack, upper);
  part(new THREE.SphereGeometry(0.09, 6, 6), tacticalBlack, upper, hand.x, hand.y, hand.z);
}

buildHumanArm(1, new THREE.Vector3(0.28, 0.44, -0.5), new THREE.Vector3(0.55, -1, 0.25));
buildHumanArm(-1, new THREE.Vector3(0.28, 0.48, -0.82), new THREE.Vector3(-0.55, -1, 0.2));

const shieldSphereGeo = new THREE.IcosahedronGeometry(1.35, 1);
const shieldSphereMat = new THREE.MeshBasicMaterial({
  color: 0x00f0ff,
  wireframe: true,
  transparent: true,
  opacity: 0.0
});
const shieldMesh = new THREE.Mesh(shieldSphereGeo, shieldSphereMat);
shieldMesh.position.y = 1.05;
player.add(shieldMesh);

player.position.set(worldX(0), 0, worldZ(0));

// ---------- Animation Parameters ----------
let walkPhase = 0;
let moveAmount = 0;
let sprintBlend = 0;
let fwdBlend = 0;
let sideBlend = 0;
let idleTime = 0;
const lastPlayerPos = new THREE.Vector3(worldX(0), 0, worldZ(0));

function animateCharacter(delta) {
  const dt = Math.max(delta, 0.0001);
  const speed =
    Math.hypot(player.position.x - lastPlayerPos.x, player.position.z - lastPlayerPos.z) / dt;
  lastPlayerPos.copy(player.position);

  const k = 1 - Math.exp(-12 * delta);
  moveAmount += (Math.min(speed / PLAYER_SPEED, 1.5) - moveAmount) * k;
  sprintBlend += ((playerSprinting ? 1 : 0) - sprintBlend) * k;
  fwdBlend += (-moveInputZ - fwdBlend) * k;
  sideBlend += (moveInputX - sideBlend) * k;

  walkPhase += speed * delta * 1.8;
  idleTime += delta;

  const m = Math.min(moveAmount, 1);
  const amp = (0.55 + 0.25 * sprintBlend) * m;
  const dirSign = fwdBlend + sideBlend * 0.6 >= 0 ? 1 : -1;

  const phaseL = walkPhase;
  const phaseR = walkPhase + Math.PI;

  legL.hip.rotation.x = Math.sin(phaseL) * amp * fwdBlend;
  legR.hip.rotation.x = Math.sin(phaseR) * amp * fwdBlend;
  legL.hip.rotation.z = Math.sin(phaseL) * 0.35 * m * sideBlend;
  legR.hip.rotation.z = Math.sin(phaseR) * 0.35 * m * sideBlend;

  const flex = 1.1 * m;
  legL.knee.rotation.x = -Math.max(0, Math.cos(phaseL) * dirSign) * flex;
  legR.knee.rotation.x = -Math.max(0, Math.cos(phaseR) * dirSign) * flex;

  const kick = Math.max(0, shootCooldown) / 0.1;
  const bob = Math.abs(Math.sin(walkPhase)) * 0.05 * m;
  const breathe = Math.sin(idleTime * 2.2) * 0.012;

  upper.position.y = 0.95 + bob + breathe;
  upper.position.z = kick * 0.06;
  upper.rotation.x =
    pitch * 0.45 - 0.16 * sprintBlend - 0.05 * m + kick * 0.05;
  upper.rotation.y = Math.sin(walkPhase) * 0.05 * m;
  upper.rotation.z = -sideBlend * 0.08 * m;

  head.rotation.x = pitch * 0.4;

  if (shieldInvulnerableTimer > 0) {
    shieldSphereMat.opacity = 0.4 + Math.sin(idleTime * 12) * 0.2;
    shieldSphereMat.color.setHex(0xcc44ff);
    shieldMesh.rotation.y += 2.5 * delta;
  } else if (shieldVignetteTimer > 0) {
    shieldSphereMat.opacity = Math.min(0.5, shieldVignetteTimer * 2);
    shieldSphereMat.color.setHex(0x00f0ff);
    shieldMesh.rotation.y += 4 * delta;
  } else {
    shieldSphereMat.opacity = 0;
  }
}

// =============================================
// PLAYER COLLISION
// =============================================

const PLAYER_RADIUS = 0.42;

function canMove(position) {
  const cell = cellAt(position);
  if (cell.x < 0 || cell.z < 0 || cell.x >= SIZE || cell.z >= SIZE) return false;

  const data = maze[cell.z][cell.x];
  const dx = position.x - worldX(cell.x);
  const dz = position.z - worldZ(cell.z);
  const limit = CELL / 2 - PLAYER_RADIUS;

  if (dx > limit && data.walls[1]) return false;
  if (dx < -limit && data.walls[3]) return false;
  if (dz > limit && data.walls[2]) return false;
  if (dz < -limit && data.walls[0]) return false;

  return true;
}

// =============================================
// THIRD PERSON CAMERA
// =============================================

const cameraDesired = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const cameraRight = new THREE.Vector3();
const cameraForward = new THREE.Vector3();
const cameraRaycaster = new THREE.Raycaster();

let currentFov = 75;
let cameraYaw = yaw;
let cameraPitch = pitch;

function updateCamera(delta) {
  ads += ((aiming ? 1 : 0) - ads) * (1 - Math.exp(-14 * delta));

  const distance = THREE.MathUtils.lerp(5.4, 2.4, ads);
  const shoulder = THREE.MathUtils.lerp(0.62, 0.7, ads);
  const targetFov = THREE.MathUtils.lerp(playerSprinting ? 82 : 75, 52, ads);

  currentFov += (targetFov - currentFov) * (1 - Math.exp(-10 * delta));
  if (Math.abs(camera.fov - currentFov) > 0.01) {
    camera.fov = currentFov;
    camera.updateProjectionMatrix();
  }

  // Smooth view-angle interpolation removes abrupt mouse snaps without changing input response.
  const yawDelta = Math.atan2(Math.sin(yaw - cameraYaw), Math.cos(yaw - cameraYaw));
  cameraYaw += yawDelta * (1 - Math.exp(-18 * delta));
  cameraPitch += (pitch - cameraPitch) * (1 - Math.exp(-16 * delta));

  const cosPitch = Math.cos(cameraPitch);
  cameraForward.set(
    Math.sin(cameraYaw) * cosPitch,
    Math.sin(cameraPitch),
    -Math.cos(cameraYaw) * cosPitch
  ).normalize();

  cameraRight.set(Math.cos(cameraYaw), 0, Math.sin(cameraYaw)).normalize();

  cameraDesired.copy(player.position);
  cameraDesired.y += 2.15;
  cameraDesired.addScaledVector(cameraForward, -distance);
  cameraDesired.addScaledVector(cameraRight, shoulder);
  cameraDesired.y = Math.max(0.6, cameraDesired.y);

  const origin = player.position.clone();
  origin.y += 1.65;
  const offset = cameraDesired.clone().sub(origin);
  const length = offset.length();

  cameraRaycaster.set(origin, offset.normalize());
  cameraRaycaster.far = length;

  const hit = cameraRaycaster.intersectObjects(wallObjects, false)[0];
  if (hit) {
    cameraDesired.copy(origin).addScaledVector(offset, Math.max(0.5, hit.distance - 0.3));
  }

  camera.position.lerp(cameraDesired, 1 - Math.exp(-10 * delta));
  cameraTarget.copy(camera.position).addScaledVector(cameraForward, 50);
  if (shake > 0) {
    // Deterministic micro-shake avoids the harsh frame-to-frame jitter of random rotation.
    const t = clock.elapsedTime;
    cameraTarget.x += Math.sin(t * 31) * shake * 0.018;
    cameraTarget.y += Math.cos(t * 27) * shake * 0.012;
  }
  camera.lookAt(cameraTarget);
}

// =============================================
// PLAYER MOVEMENT
// =============================================

function updatePlayer(delta) {
  const targetRotation = -yaw;
  let rotationDiff = targetRotation - player.rotation.y;
  rotationDiff = Math.atan2(Math.sin(rotationDiff), Math.cos(rotationDiff));
  player.rotation.y += rotationDiff * (1 - Math.exp(-20 * delta));

  const inputX = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const inputZ = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0);

  moveInputX = inputX;
  moveInputZ = inputZ;
  playerMoving = inputX !== 0 || inputZ !== 0;
  playerSprinting = false;

  if (!playerMoving) return;

  const forward = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const direction = new THREE.Vector3();

  direction.addScaledVector(right, inputX);
  direction.addScaledVector(forward, -inputZ);
  direction.normalize();

  playerSprinting = (keys.ShiftLeft || keys.ShiftRight) && !aiming && inputZ < 0;
  let speed = playerSprinting ? SPRINT_SPEED : PLAYER_SPEED;
  if (aiming) speed *= 0.6;

  const travel = speed * delta;
  const steps = Math.max(1, Math.ceil(travel / 0.08));
  const step = travel / steps;

  for (let i = 0; i < steps; i++) {
    const before = player.position.clone();

    const nextX = player.position.clone();
    nextX.x += direction.x * step;
    if (canMove(nextX)) player.position.x = nextX.x;

    const nextZ = player.position.clone();
    nextZ.z += direction.z * step;
    if (canMove(nextZ)) player.position.z = nextZ.z;

    const gate = laserCrossing(before, player.position);
    if (gate) {
      if (gate.axis === 'x') player.position.x = before.x;
      else player.position.z = before.z;

      if (gate.damageCooldown <= 0) {
        gate.damageCooldown = 0.5;
        applyPlayerDamage(18, 'LASER GRID');
        showMessage('LASERS LIVE — AIM THE CUTOFF BUTTON', '#ff3355');
      }
    }
  }
}

// =============================================
// DAMAGE & SHIELD MECHANICS
// =============================================

function applyPlayerDamage(amount, sourceName = 'HAZARD') {
  if (gameOver || shieldInvulnerableTimer > 0) return;
  gameAudio.hit();
  shieldRegenDelay = 3.5;
  damageVignetteTimer = 0.25;
  shieldVignetteTimer = 0.2;

  $('damage-vignette')?.classList.add('active');
  $('shield-vignette')?.classList.add('active');

  if (shield > 0) {
    if (shield >= amount) {
      shield -= amount;
      amount = 0;
    } else {
      amount -= shield;
      shield = 0;
    }
  }

  if (amount > 0) {
    health = Math.max(0, health - amount);
  }

  showMessage(`⚠ HIT BY ${sourceName}!`, '#ff3344');

  if (health <= 0) {
    endGame(false, 'YOU HAVE FALLEN', 'Vital signs lost in the subway labyrinth.');
  }

  updateHUD();
}

// =============================================
// MAGIC SPELLS: EMP NOVA & KINETIC AEGIS
// =============================================

function castEmpNova() {
  if (gameOver || mana < 35 || empCooldown > 0) return;

  mana -= 35;
  empCooldown = 3.5;
  gameAudio.emp();

  const ringGeo = new THREE.RingGeometry(0.5, 1.2, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95
  });
  const shockwave = new THREE.Mesh(ringGeo, ringMat);
  shockwave.rotation.x = -Math.PI / 2;
  shockwave.position.copy(player.position);
  shockwave.position.y = 0.6;
  scene.add(shockwave);

  shockwaves.push({
    mesh: shockwave,
    radius: 1.0,
    maxRadius: 10.5,
    speed: 28,
    life: 0.38
  });

  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const p = enemyProjectiles[i];
    if (p.mesh.position.distanceTo(player.position) < 10) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      enemyProjectiles.splice(i, 1);
    }
  }

  for (const enemy of enemies) {
    // The Doorkeeper is insulated from EMP. Its shield must be broken with weapon fire.
    if (!enemy.alive || enemy.type === 'boss') continue;
    const dist = enemy.group.position.distanceTo(player.position);
    if (dist <= 10) {
      enemy.hp -= 95;
      enemy.attackCooldown += 1.5;
      spawnCombatImpact(enemy.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0x7df7ff, 8);
      if (enemy.hp <= 0) {
        spawnCombatImpact(enemy.group.position.clone().add(new THREE.Vector3(0, 1.5, 0)), enemy.type === 'boss' ? 0xff2244 : 0xffbb55, enemy.type === 'boss' ? 48 : 18);
        score += enemy.points;
        kills++;
        mana = Math.min(MAX_MANA, mana + 20);
        removeEnemy(enemy);
      }
    }
  }

  shake = Math.min(1.2, shake + 0.6);
  showMessage('⚡ EMP NOVA DETONATED!', '#00f0ff');
}

function castKineticAegis() {
  if (gameOver || mana < 40 || aegisCooldown > 0) return;

  mana -= 40;
  aegisCooldown = 6.5;
  gameAudio.shield();
  shieldInvulnerableTimer = 2.5;
  shield = Math.min(MAX_SHIELD, shield + 50);

  shieldVignetteTimer = 0.6;
  $('shield-vignette')?.classList.add('active');

  showMessage('🛡 KINETIC AEGIS ENGAGED [INVULNERABLE]', '#cc44ff');
}

function updateShockwaves(delta) {
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.radius += sw.speed * delta;
    sw.mesh.scale.set(sw.radius, sw.radius, 1);
    sw.life -= delta;
    sw.mesh.material.opacity = Math.max(0, sw.life / 0.38);

    if (sw.life <= 0) {
      scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      sw.mesh.material.dispose();
      shockwaves.splice(i, 1);
    }
  }
}

// =============================================
// SUBTERRANEAN HOSTILES (STALKER, ENFORCER, RECON DRONE, DOORKEEPER)
// =============================================

const enemySettings = {
  runner: {
    hp: 80,
    speed: 4.3,
    damage: 15,
    points: 175,
    radius: 0.6,
    height: 1.2
  },
  brute: {
    hp: 180,
    speed: 2.1,
    damage: 24,
    points: 320,
    radius: 0.9,
    height: 1.8
  },
  creeper: {
    hp: 125,
    speed: 3.0,
    damage: 34,
    points: 280,
    radius: 0.62,
    height: 1.8
  },
  drone: {
    hp: 65,
    speed: 4.5,
    damage: 10,
    points: 250,
    radius: 0.55,
    height: 0.8
  },
  boss: {
    hp: 2400,
    speed: 2.2,
    damage: 30,
    points: 4000,
    radius: 1.3,
    height: 3.4
  }
};

const enemyMetalMat = new THREE.MeshStandardMaterial({
  color: 0x263b46, metalness: 0.48, roughness: 0.3
});

const enemyArmorMat = new THREE.MeshStandardMaterial({
  color: 0x58717a, metalness: 0.32, roughness: 0.38
});

const stalkerOpticGlow = new THREE.MeshBasicMaterial({ color: 0xff3322 });
const enforcerHazardMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
const titanCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xff1133 });

function buildRunnerModel(group) {
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.29, 0.52, 5, 10), enemyArmorMat);
  torso.rotation.x = 0.35;
  torso.position.set(0, 0.95, 0.1);
  group.add(torso);

  for (let i = 0; i < 3; i++) {
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), enemyMetalMat);
    spine.position.set(0, 0.75 + i * 0.18, 0.28);
    group.add(spine);
  }

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), enemyMetalMat);
  headMesh.position.set(0, 1.25, -0.2);
  headMesh.rotation.x = 0.2;
  group.add(headMesh);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.04), stalkerOpticGlow);
  visor.position.set(0, 1.25, -0.43);
  group.add(visor);

  for (const side of [-1, 1]) {
    const scythe = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.65, 4), stalkerOpticGlow);
    scythe.rotation.x = Math.PI / 2 + 0.3;
    scythe.position.set(side * 0.4, 0.85, -0.28);
    group.add(scythe);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 4, 6), enemyArmorMat);
    leg.rotation.x = -0.3;
    leg.position.set(side * 0.2, 0.45, 0.05);
    group.add(leg);
  }

  return torso;
}

function buildBruteModel(group) {
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.55, 5, 10), enemyArmorMat);
  torso.position.y = 1.35;
  group.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.04), enforcerHazardMat);
  stripe.position.set(0, 1.45, -0.44);
  group.add(stripe);

  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), enemyMetalMat);
    pad.position.set(s * 0.75, 1.85, 0);
    group.add(pad);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.8, 6), enemyMetalMat);
    leg.position.set(s * 0.35, 0.4, 0);
    group.add(leg);
  }

  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.1, 6), enemyMetalMat);
  cannon.rotation.x = Math.PI / 2 - 0.2;
  cannon.position.set(0.65, 2.1, -0.2);
  group.add(cannon);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), enemyMetalMat);
  headMesh.position.set(0, 1.95, -0.15);
  group.add(headMesh);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.04), enforcerHazardMat);
  eye.position.set(0, 1.95, -0.38);
  group.add(eye);

  return torso;
}

function buildCreeperModel(group) {
  const shell = new THREE.MeshStandardMaterial({ color: 0x25a94b, roughness: 0.62, metalness: 0.08 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x123d2b, roughness: 0.78 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x8dff38 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.0, 0.62), shell);
  torso.position.y = 1.05;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.72), shell);
  head.position.set(0, 1.88, -0.04);
  group.add(head);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.035), dark);
  face.position.set(0, 1.91, -0.41);
  group.add(face);
  for (const x of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.045), glow);
    eye.position.set(x, 1.98, -0.438);
    group.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.045), glow);
  mouth.position.set(0, 1.82, -0.44);
  group.add(mouth);
  for (const x of [-0.25, 0.25]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.28), dark);
    leg.position.set(x, 0.29, 0);
    group.add(leg);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), glow);
  core.position.set(0, 1.05, 0.33);
  group.add(core);
  return torso;
}

function buildDroneModel(group) {
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), enemyMetalMat);
  core.scale.set(1.1, 0.7, 1.3);
  group.add(core);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.12, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x00ffcc })
  );
  visor.position.set(0, 0, -0.32);
  group.add(visor);

  const rotors = [];
  const pylonMat = enemyMetalMat;
  const rotorRingMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });

  const angles = [-0.7, 0.7, 2.4, -2.4];
  for (let i = 0; i < 4; i++) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.55), pylonMat);
    pylon.rotation.y = angles[i];
    pylon.position.set(Math.sin(angles[i]) * 0.35, 0.05, Math.cos(angles[i]) * 0.35);
    group.add(pylon);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 12), rotorRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(Math.sin(angles[i]) * 0.65, 0.1, Math.cos(angles[i]) * 0.65);
    group.add(ring);
    rotors.push(ring);
  }

  return { core, rotors };
}

function buildBossModel(group) {
  const titanMat = enemyMetalMat;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.72, 1.05, 6, 12), titanMat);
  torso.position.y = 2.1;
  group.add(torso);

  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), titanMat);
    pad.position.set(s * 1.2, 2.8, 0);
    pad.rotation.z = s * 0.25;
    group.add(pad);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.6, 6), titanCrimsonMat);
    spike.position.set(s * 1.3, 3.3, 0);
    group.add(spike);

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.7, 6), titanMat);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(s * 1.15, 1.7, -0.6);
    group.add(cannon);

    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 12), titanCrimsonMat);
    muzzle.position.set(s * 1.15, 1.7, -1.45);
    group.add(muzzle);
  }

  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), titanMat);
  helm.position.set(0, 3.3, -0.1);
  group.add(helm);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.2), titanCrimsonMat);
  visor.position.set(0, 3.25, -0.42);
  group.add(visor);

  return torso;
}

// =============================================
// PROXIMITY-AWARE SPAWNING SYSTEM
// =============================================

function beginSwarm() {
  if (swarmActive) return;
  swarmActive = true;

  for (const enemy of enemies) {
    if (!enemy.alive || enemy.type === 'boss') continue;
    enemy.speed *= 1.8;
    enemy.attackCooldown = 0.25;
  }

  const burst = ['runner', 'runner', 'drone', 'brute', 'drone', 'runner'];
  for (const type of burst) spawnEnemy(type);

  const vaultLasersLive = laserGates.some(gate => gate.role === 'exit' && gate.active);
  showMessage(
    vaultLasersLive
      ? 'WARDEN DOWN — THEY SWARM YOU. SHOOT THE LASER BUTTON.'
      : 'WARDEN DOWN — EVERY HOSTILE IS SWARMING YOUR POSITION.',
    '#ff3355'
  );
}

function getValidSpawnPosition(minDistCells = 3.5, maxDistCells = 8.5) {
  if (swarmActive) {
    minDistCells = 2.2;
    maxDistCells = 5.2;
  }
  const pCell = cellAt(player.position);
  let bestCell = null;
  let attempts = 0;

  while (attempts < 60) {
    attempts++;
    const cx = Math.floor(Math.random() * SIZE);
    const cz = Math.floor(Math.random() * SIZE);

    if (cx === exitCellX && cz === exitCellZ) continue;
    if (cx === exitCellX && cz === exitCellZ - 1) continue;

    const dist = Math.hypot(cx - pCell.x, cz - pCell.z);
    if (dist >= minDistCells && dist <= maxDistCells) {
      bestCell = { x: cx, z: cz };
      break;
    }
  }

  if (!bestCell) {
    bestCell = {
      x: (pCell.x + 4) % SIZE,
      z: (pCell.z + 4) % SIZE
    };
  }

  return {
    x: worldX(bestCell.x),
    z: worldZ(bestCell.z)
  };
}

function spawnEnemy(type, forcedPos = null) {
  const data = enemySettings[type];
  const group = new THREE.Group();

  let droneParts = null;
  let bodyMesh = null;
  let shieldMesh = null;

  if (type === 'drone') {
    droneParts = buildDroneModel(group);
    bodyMesh = droneParts.core;
  } else if (type === 'boss') {
    bodyMesh = buildBossModel(group);
  } else if (type === 'runner') {
    bodyMesh = buildRunnerModel(group);
  } else if (type === 'creeper') {
    bodyMesh = buildCreeperModel(group);
  } else {
    bodyMesh = buildBruteModel(group);
  }

  if (type === 'boss') {
    shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x20dfff,
        transparent: true,
        opacity: 0.2,
        wireframe: true,
        depthWrite: false
      })
    );
    shieldMesh.position.y = 2.0;
    group.add(shieldMesh);
  }

  const pos = forcedPos || getValidSpawnPosition();
  const spawnY = type === 'drone' ? 3.6 : 0;
  group.position.set(pos.x, type === 'boss' ? -10 : spawnY, pos.z);
  scene.add(group);

const enemyObj = {
  type,
  group,
  body: bodyMesh,
  droneParts,
  shieldMesh,
  hp: data.hp,
  maxHp: data.hp,
  shieldHp: type === 'boss' ? 900 : 0,
  maxShieldHp: type === 'boss' ? 900 : 0,
  speed: data.speed,
  damage: data.damage,
  points: data.points,
  radius: data.radius,
  height: data.height,
  alive: true,
  hoverY: spawnY,
  hoverPhase: Math.random() * Math.PI * 2,
  attackCooldown: 1.2 + Math.random(),
  attackWindup: 0,
  slamCooldown: 3.0,
  summonTriggered: false,
  introTimer: type === 'boss' ? 3.2 : 0,
  phase: 1
};

if (swarmActive && type !== 'boss') {
  enemyObj.speed *= 1.8;
  enemyObj.attackCooldown = 0.3;
}

enemies.push(enemyObj);
return enemyObj;
}

function removeEnemy(enemy) {
  enemy.alive = false;
  const index = enemies.indexOf(enemy);
  if (index !== -1) enemies.splice(index, 1);

  if (enemy.type === 'boss') {
    bossDefeated = true;
    $('boss-bar-wrap')?.classList.remove('active');
    beginSwarm();
    refreshExitLock();
  }

  scene.remove(enemy.group);
  enemy.group.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
  });
}

function initDoorkeeper() {
  const bossPos = {
    x: worldX(exitCellX),
    z: worldZ(exitCellZ - 1)
  };
  spawnEnemy('boss', bossPos);
}

initDoorkeeper();

// =============================================
// GLOBAL REVERSE BFS PATHFINDING
// =============================================

let nextStepToPlayer = new Map();

function refreshEnemyPaths() {
  const start = cellAt(player.position);
  const queue = [{ x: start.x, z: start.z }];
  let head = 0;
  const visited = new Set([`${start.x},${start.z}`]);
  const nextMap = new Map();

  while (head < queue.length) {
    const current = queue[head++];
    const cell = maze[current.z]?.[current.x];
    if (!cell) continue;

    for (let i = 0; i < 4; i++) {
      if (cell.walls[i]) continue;
      const d = directions[i];
      const nx = current.x + d.x;
      const nz = current.z + d.z;

      if (nx < 0 || nz < 0 || nx >= SIZE || nz >= SIZE) continue;
      const key = `${nx},${nz}`;
      if (visited.has(key)) continue;

      visited.add(key);
      nextMap.set(key, { x: current.x, z: current.z });
      queue.push({ x: nx, z: nz });
    }
  }

  nextStepToPlayer = nextMap;
}

// =============================================
// ENEMY MOVEMENT & DRONE LOGIC
// =============================================

function updateEnemies(delta) {
  pathTimer -= delta;
  if (pathTimer <= 0) {
    refreshEnemyPaths();
    pathTimer = 0.25;
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;

    if (enemy.type === 'boss') {
      enemy.shieldMesh && (enemy.shieldMesh.rotation.y += delta * 0.65);
      if (enemy.shieldMesh?.visible) {
        enemy.shieldMesh.material.opacity = 0.16 + Math.sin(clock.elapsedTime * 3.2) * 0.045;
      }
      if (enemy.introTimer > 0) {
        enemy.introTimer = Math.max(0, enemy.introTimer - delta);
        const progress = 1 - enemy.introTimer / 3.2;
        const eased = progress * progress * (3 - 2 * progress);
        enemy.group.position.y = -10 + eased * 10;
        enemy.group.rotation.y += delta * 0.9;
        if (enemy.introTimer === 0) {
          enemy.group.position.y = 0;
          showMessage('⚠ THE DOORKEEPER IS ONLINE. BREAK ITS SHIELD!', '#ff3355');
        }
        continue;
      }
      const phase = enemy.hp <= enemy.maxHp * 0.25 ? 3 : enemy.hp <= enemy.maxHp * 0.55 ? 2 : 1;
      if (phase !== enemy.phase) {
        enemy.phase = phase;
        enemy.speed = phase === 1 ? 2.2 : phase === 2 ? 2.75 : 3.25;
        enemy.attackCooldown = Math.min(enemy.attackCooldown, phase === 3 ? 0.45 : 0.8);
        showMessage(phase === 2 ? '⚠ WARDEN OVERDRIVE: PHASE 2' : '☠ WARDEN RAGE: FINAL PHASE', '#ff3355');
      }
      enemy.group.position.y = Math.sin(clock.elapsedTime * 2.2) * 0.08;
      enemy.group.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.025;
    } else if (enemy.type === 'drone') {
      enemy.hoverPhase += 3.5 * delta;
      enemy.group.position.y = 3.6 + Math.sin(enemy.hoverPhase) * 0.25;
      if (enemy.droneParts && enemy.droneParts.rotors) {
        for (const rotor of enemy.droneParts.rotors) {
          rotor.rotation.z += 25 * delta;
        }
      }
    }

    if (enemy.type === 'runner') {
      enemy.group.position.y = Math.abs(Math.sin(clock.elapsedTime * 10 + enemy.hoverPhase)) * 0.12;
      enemy.group.rotation.z = Math.sin(clock.elapsedTime * 8 + enemy.hoverPhase) * 0.045;
    } else if (enemy.type === 'brute') {
      enemy.group.position.y = Math.sin(clock.elapsedTime * 2.8 + enemy.hoverPhase) * 0.035;
      enemy.group.rotation.z = Math.sin(clock.elapsedTime * 1.8 + enemy.hoverPhase) * 0.018;
    } else if (enemy.type === 'creeper') {
      const pulse = 1 + Math.max(0, Math.sin(clock.elapsedTime * 5 + enemy.hoverPhase)) * 0.055;
      enemy.group.scale.set(pulse, 1 + (pulse - 1) * 0.65, pulse);
      enemy.group.position.y = Math.abs(Math.sin(clock.elapsedTime * 7 + enemy.hoverPhase)) * 0.045;
    }

    const cell = cellAt(enemy.group.position);
    const step = nextStepToPlayer.get(`${cell.x},${cell.z}`);
    const chase = player.position.clone().sub(enemy.group.position);
    chase.y = 0;

    let direction = null;

    if (swarmActive && chase.length() > 0.35) {
      chase.normalize();
      direction = chase;
      if (step) {
        const alongPath = new THREE.Vector3(worldX(step.x), 0, worldZ(step.z)).sub(enemy.group.position);
        alongPath.y = 0;
        if (alongPath.length() > 0.2) {
          alongPath.normalize();
          direction = alongPath.multiplyScalar(0.3).add(chase.multiplyScalar(0.7)).normalize();
        }
      }
    } else if (step) {
      direction = new THREE.Vector3(worldX(step.x), enemy.group.position.y, worldZ(step.z)).sub(enemy.group.position);
      direction.y = 0;
      if (direction.length() <= 0.15) direction = null;
      else direction.normalize();
    }

    if (direction) {
      const distance = enemy.speed * delta;
      if (swarmActive) {
        const nextX = enemy.group.position.clone();
        nextX.x += direction.x * distance;
        if (canMove(nextX)) enemy.group.position.x = nextX.x;

        const nextZ = enemy.group.position.clone();
        nextZ.z += direction.z * distance;
        if (canMove(nextZ)) enemy.group.position.z = nextZ.z;
      } else {
        enemy.group.position.addScaledVector(direction, distance);
      }
      enemy.group.rotation.y = Math.atan2(direction.x, -direction.z);
    }

    if (enemy.type === 'boss' && !enemy.summonTriggered && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.summonTriggered = true;
      showMessage('⚠ DOORKEEPER CALLS DRONE ESCORTS!', '#ff3344');
      spawnEnemy('drone');
      spawnEnemy('drone');
    }
  }
}

// =============================================
// ENEMY ATTACKS & PROJECTILES
// =============================================

function spawnCombatImpact(position, color = 0x7df7ff, count = 9) {
  for (let i = 0; i < count; i++) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.035 + Math.random() * 0.045, 5, 5), material);
    mesh.position.copy(position);
    scene.add(mesh);
    combatEffects.push({
      mesh,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5),
      life: 0.28 + Math.random() * 0.28,
      maxLife: 0.56
    });
  }
}

function updateCombatEffects(delta) {
  for (let i = combatEffects.length - 1; i >= 0; i--) {
    const effect = combatEffects[i];
    effect.life -= delta;
    effect.mesh.position.addScaledVector(effect.velocity, delta);
    effect.velocity.y -= 8 * delta;
    effect.mesh.material.opacity = Math.max(0, effect.life / effect.maxLife);
    effect.mesh.scale.multiplyScalar(1 + delta * 1.8);
    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.mesh.material.dispose();
      combatEffects.splice(i, 1);
    }
  }
}

function fireProjectile(origin, targetPos, config) {
  const dir = targetPos.clone().sub(origin).normalize();
  const mat = new THREE.MeshBasicMaterial({ color: config.color });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(config.radius, 8, 8), mat);
  mesh.position.copy(origin);
  scene.add(mesh);

  enemyProjectiles.push({
    mesh,
    direction: dir,
    radius: config.radius,
    speed: config.speed,
    damage: config.damage,
    life: config.life || 4.5,
    source: config.source || 'ENEMY'
  });
}

function updateKeeperAttacks(delta) {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;

    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - delta);
    enemy.slamCooldown = Math.max(0, enemy.slamCooldown - delta);

    const distToPlayer = enemy.group.position.distanceTo(player.position);

    if (enemy.attackWindup > 0) {
      enemy.attackWindup -= delta;

      if (enemy.attackWindup <= 0) {
        if (enemy.type === 'runner') {
          if (distToPlayer < 2.5) {
            applyPlayerDamage(enemy.damage, 'MUTANT STRIKE');
          }
        } else if (enemy.type === 'creeper') {
          if (distToPlayer < 4.2) {
            applyPlayerDamage(enemy.damage, 'CREEPER BLAST');
            shake = Math.min(1.5, shake + 0.75);
            spawnCombatImpact(enemy.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x7dff45, 28);
            removeEnemy(enemy);
          }
        } else if (enemy.type === 'drone') {
          const start = enemy.group.position.clone();
          const target = player.position.clone().setY(1.4);
          fireProjectile(start, target, {
            color: 0x00ffcc,
            radius: 0.22,
            speed: 15,
            damage: 10,
            source: 'DRONE LASER'
          });
        } else if (enemy.type === 'brute') {
          const start = enemy.group.position.clone().setY(1.9);
          const target = player.position.clone().setY(1.2);
          fireProjectile(start, target, {
            color: 0xffaa00,
            radius: 0.32,
            speed: 10,
            damage: 24,
            source: 'MORTAR CANNON'
          });
        } else if (enemy.type === 'boss') {
          const phase = enemy.phase || 1;
          const fan = phase === 1 ? [-0.075, 0.075] : phase === 2 ? [-0.22, 0, 0.22] : [-0.34, -0.17, 0, 0.17, 0.34];
          for (const side of [-1, 1]) {
            for (const spread of fan) {
              const start = enemy.group.position.clone().setY(2.2);
              start.add(new THREE.Vector3(side * 0.9, 0, -0.7));
              const target = player.position.clone().setY(1.3);
              const direction = target.clone().sub(start).normalize();
              direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
              const aimedTarget = start.clone().add(direction.multiplyScalar(30));
              fireProjectile(start, aimedTarget, {
                color: phase === 3 ? 0xff3355 : 0xff1133,
                radius: phase === 3 ? 0.36 : 0.4,
                speed: phase === 3 ? 16 : 13,
                damage: phase === 3 ? 19 : 16,
                source: 'DOORKEEPER CANNON'
              });
            }
          }
        }
      }
    } else {
      const swarm = swarmActive ? 0.55 : 1;
      if (enemy.type === 'runner' && distToPlayer <= (swarmActive ? 2.6 : 2.2) && enemy.attackCooldown <= 0) {
        enemy.attackCooldown = 1.7 * swarm;
        enemy.attackWindup = 0.28;
      } else if (enemy.type === 'creeper' && distToPlayer <= 3.6 && enemy.attackCooldown <= 0) {
        enemy.attackCooldown = 4.0 * swarm;
        enemy.attackWindup = 0.72;
        showMessage('⚠ CREEPER CHARGING! GET BACK!', '#8dff38');
      } else if (enemy.type === 'drone' && distToPlayer <= 20 && enemy.attackCooldown <= 0) {
        enemy.attackCooldown = 2.2 * swarm;
        enemy.attackWindup = 0.28;
      } else if (enemy.type === 'brute' && distToPlayer <= 18 && distToPlayer >= 3.2 && enemy.attackCooldown <= 0) {
        enemy.attackCooldown = 2.8 * swarm;
        enemy.attackWindup = 0.4;
      } else if (enemy.type === 'boss') {
        if (enemy.introTimer > 0) continue;
        const bossPhase = enemy.phase || 1;
        if (distToPlayer <= 3.8 && enemy.slamCooldown <= 0) {
          enemy.slamCooldown = bossPhase === 3 ? 2.5 : 3.5;
          applyPlayerDamage(bossPhase === 3 ? 38 : 32, 'GROUND SLAM');
          shake = Math.min(1.5, shake + 1.0);
          showMessage('⚠ BOSS GROUND SLAM!', '#ff0033');
        } else if (distToPlayer <= 30 && distToPlayer >= 4.0 && enemy.attackCooldown <= 0) {
          enemy.attackCooldown = bossPhase === 3 ? 1.35 : bossPhase === 2 ? 1.8 : 2.4;
          enemy.attackWindup = bossPhase === 3 ? 0.38 : 0.55;
        }
      }
    }
  }
}

// =============================================
// ENEMY PROJECTILE COLLISION & UPDATE
// =============================================

const projectileRay = new THREE.Raycaster();

function updateEnemyProjectiles(delta) {
  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const p = enemyProjectiles[i];
    const movement = p.direction.clone().multiplyScalar(p.speed * delta);
    const dist = movement.length();

    projectileRay.set(p.mesh.position, p.direction);
    projectileRay.far = dist + p.radius;

    const wallHit = projectileRay.intersectObjects(wallObjects, false)[0];
    if (wallHit && wallHit.distance <= dist) {
      p.life = 0;
    } else {
      p.mesh.position.add(movement);
    }

    p.life -= delta;

    const target = player.position.clone().setY(1.2);
    if (p.mesh.position.distanceTo(target) < p.radius + 0.65) {
      applyPlayerDamage(p.damage, p.source);
      p.life = 0;
    }

    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      enemyProjectiles.splice(i, 1);
    }
  }
}

// =============================================
// PLAYER SHOOTING (HITSCAN & TRACER)
// =============================================

const fireMaterial = new THREE.LineBasicMaterial({
  color: 0x5ff7ff,
  transparent: true,
  opacity: 0.9
});

const aimRaycaster = new THREE.Raycaster();
const muzzleRaycaster = new THREE.Raycaster();

const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 6),
  new THREE.MeshBasicMaterial({ color: 0xaaffff })
);
muzzleFlash.visible = false;
muzzleAnchor.add(muzzleFlash);

function getSpread() {
  const base =
    0.004 + (playerSprinting ? 0.02 : playerMoving ? 0.01 : 0) + bloom;
  return base * (1 - 0.55 * ads);
}

function shoot() {
  if (gameOver || !gameStarted || shootCooldown > 0) return;
  shootCooldown = 0.1;
  gameAudio.gunshot();

  const spread = getSpread();
  camera.updateMatrixWorld(true);

  aimRaycaster.setFromCamera(
    new THREE.Vector2(
      (Math.random() * 2 - 1) * spread,
      (Math.random() * 2 - 1) * spread
    ),
    camera
  );

  const headPos = player.position.clone().setY(1.6);
  const dir = aimRaycaster.ray.direction;
  const ahead = Math.max(0, headPos.clone().sub(aimRaycaster.ray.origin).dot(dir));

  aimRaycaster.ray.origin.addScaledVector(dir, ahead);
  aimRaycaster.far = 80;

  const enemyBodies = enemies.filter(e => e.alive).map(e => e.body);
  const liveButtons = laserGates.filter(gate => gate.active && gate.button).map(gate => gate.button);
  const wallHits = aimRaycaster.intersectObjects(wallObjects, false);
  const enemyHits = aimRaycaster.intersectObjects(enemyBodies, false);
  const buttonHits = liveButtons.length
    ? aimRaycaster.intersectObjects(liveButtons, false)
    : [];

  const firstWall = wallHits[0];
  const firstEnemy = enemyHits.find(
    hit => !firstWall || hit.distance < firstWall.distance
  );
  const firstButton = buttonHits[0];
  const buttonIsFirst = firstButton &&
    (!firstWall || firstButton.distance < firstWall.distance) &&
    (!firstEnemy || firstButton.distance < firstEnemy.distance);

  const end = aimRaycaster.ray.origin.clone().addScaledVector(
    dir,
    firstWall ? firstWall.distance : 60
  );
  if (buttonIsFirst) end.copy(firstButton.point);
  else if (firstEnemy) end.copy(firstEnemy.point);

  player.updateMatrixWorld(true);
  const muzzle = muzzleAnchor.getWorldPosition(new THREE.Vector3());
  const toEnd = end.clone().sub(muzzle);
  const toEndLength = toEnd.length();
  let blocked = false;

  if (toEndLength > 0.01) {
    muzzleRaycaster.set(muzzle, toEnd.normalize());
    muzzleRaycaster.far = toEndLength;
    const block = muzzleRaycaster.intersectObjects(wallObjects, false)[0];
    if (block) {
      end.copy(block.point);
      blocked = true;
    }
  }

  if (buttonIsFirst && !blocked) {
    disableLaserGate(firstButton.object.userData.gate);
    showHitMarker(false);
  } else if (firstEnemy && !blocked) {
    const enemy = enemies.find(e => e.body === firstEnemy.object);
    if (enemy) {
      const dmg = enemy.type === 'boss' ? 18 : 35;
      let killed = false;

      if (enemy.type === 'boss' && enemy.shieldHp > 0) {
        enemy.shieldHp = Math.max(0, enemy.shieldHp - dmg);
        if (enemy.shieldHp === 0) {
          if (enemy.shieldMesh) enemy.shieldMesh.visible = false;
          showMessage('⚡ WARDEN SHIELD DESTROYED — TARGET EXPOSED!', '#00f0ff');
        } else {
          showMessage('WARDEN SHIELD HIT', '#55dfff');
        }
      } else {
        enemy.hp -= dmg;
      }

      if (enemy.hp <= 0) {
        score += enemy.points;
        kills++;
        mana = Math.min(MAX_MANA, mana + 20);
        removeEnemy(enemy);
        killed = true;
      }

      showHitMarker(killed);
    }
  }

  if (!firstEnemy && !buttonIsFirst) spawnCombatImpact(end, 0xffd27a, 4);

  const kick = 0.011 * (1 - 0.4 * ads);
  const applied = Math.max(0, Math.min(kick, 0.6 - pitch));
  pitch += applied;
  recoilDebt += applied;
  yaw += (Math.random() - 0.5) * 0.006 * (1 - 0.4 * ads);
  bloom = Math.min(0.05, bloom + 0.008);
  shake = Math.min(1, shake + 0.4);

  muzzleFlash.visible = true;
  flashTimer = 0.04;

  const geom = new THREE.BufferGeometry().setFromPoints([muzzle, end]);
  const tracer = new THREE.Line(geom, fireMaterial);
  scene.add(tracer);

  setTimeout(() => {
    scene.remove(tracer);
    geom.dispose();
  }, 60);
}

function showHitMarker(killed) {
  const marker = $('hitmarker');
  if (!marker) return;
  marker.classList.toggle('kill', killed);
  marker.style.opacity = '1';
  hitMarkerTimer = 0.12;
}

function updateFeedback(delta) {
  if (!firing && recoilDebt > 0) {
    const back = Math.min(recoilDebt, recoilDebt * 5 * delta + 0.0005);
    pitch -= back;
    recoilDebt -= back;
  }

  bloom = Math.max(0, bloom - (firing ? 0.03 : 0.15) * delta);
  shake = Math.max(0, shake - delta * 6);

  if (flashTimer > 0) {
    flashTimer -= delta;
    if (flashTimer <= 0) muzzleFlash.visible = false;
  }

  if (hitMarkerTimer > 0) {
    hitMarkerTimer -= delta;
    if (hitMarkerTimer <= 0) {
      const marker = $('hitmarker');
      if (marker) marker.style.opacity = '0';
    }
  }

  if (damageVignetteTimer > 0) {
    damageVignetteTimer -= delta;
    if (damageVignetteTimer <= 0) {
      $('damage-vignette')?.classList.remove('active');
    }
  }

  if (shieldVignetteTimer > 0) {
    shieldVignetteTimer -= delta;
    if (shieldVignetteTimer <= 0 && shieldInvulnerableTimer <= 0) {
      $('shield-vignette')?.classList.remove('active');
    }
  }

  const crosshair = $('crosshair');
  if (crosshair) {
    crosshair.style.transform = `translate(-50%, -50%) scale(${0.8 + getSpread() * 25})`;
  }
}

// =============================================
// HUD & WAYPOINT NAVIGATION
// =============================================

function showMessage(text, color = '#00eaff') {
  const el = $('message');
  if (el) {
    el.textContent = text;
    el.style.color = color;
  }
}

function updateHUD() {
  const scoreEl = $('score');
  if (scoreEl) scoreEl.textContent = score;

  const healthText = $('health-text');
  if (healthText) healthText.textContent = `${Math.ceil(health)} / ${MAX_HEALTH}`;
  const healthBar = $('health-bar');
  if (healthBar) healthBar.style.width = `${Math.max(0, (health / MAX_HEALTH) * 100)}%`;

  const shieldText = $('shield-text');
  if (shieldText) shieldText.textContent = `${Math.ceil(shield)} / ${MAX_SHIELD}`;
  const shieldBar = $('shield-bar');
  if (shieldBar) shieldBar.style.width = `${Math.max(0, (shield / MAX_SHIELD) * 100)}%`;

  const manaText = $('mana-text');
  if (manaText) manaText.textContent = `${Math.ceil(mana)} / ${MAX_MANA}`;
  const manaBar = $('mana-bar');
  if (manaBar) manaBar.style.width = `${Math.max(0, (mana / MAX_MANA) * 100)}%`;

  const mins = Math.floor(timeLeft / 60);
  const secs = Math.floor(timeLeft % 60);
  const timerStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const timerEl = $('timer-display');
  if (timerEl) {
    timerEl.textContent = timerStr;
    timerEl.classList.toggle('danger', timeLeft < 30);
  }

  const boss = enemies.find(e => e.type === 'boss' && e.alive);
  const bossBarWrap = $('boss-bar-wrap');
  if (boss) {
    const distToBoss = player.position.distanceTo(boss.group.position);
    if (distToBoss < 32 || boss.hp < boss.maxHp || boss.shieldHp < boss.maxShieldHp) {
      bossBarWrap?.classList.add('active');
      const bossPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      const fill = $('boss-bar-fill');
      if (fill) fill.style.width = `${bossPct}%`;
      const shieldPct = Math.max(0, (boss.shieldHp / boss.maxShieldHp) * 100);
      const shieldFill = $('boss-shield-fill');
      if (shieldFill) shieldFill.style.width = `${shieldPct}%`;
      const shieldStatus = $('boss-shield-status');
      if (shieldStatus) shieldStatus.textContent = boss.shieldHp > 0 ? 'ACTIVE' : 'BREACHED';
      if (shieldStatus) shieldStatus.style.color = boss.shieldHp > 0 ? '#62eaff' : '#ffbb55';
    } else {
      bossBarWrap?.classList.remove('active');
    }
  } else {
    bossBarWrap?.classList.remove('active');
  }

  const empBox = $('emp-slot');
  const empCd = $('emp-cd');
  if (empBox && empCd) {
    if (empCooldown > 0) {
      empBox.classList.add('on-cooldown');
      empBox.classList.remove('ready-magic');
      empCd.textContent = empCooldown.toFixed(1);
    } else {
      empBox.classList.remove('on-cooldown');
      empBox.classList.toggle('ready-magic', mana >= 35);
    }
  }

  const aegisBox = $('aegis-slot');
  const aegisCd = $('aegis-cd');
  if (aegisBox && aegisCd) {
    if (aegisCooldown > 0) {
      aegisBox.classList.add('on-cooldown');
      aegisBox.classList.remove('ready');
      aegisCd.textContent = aegisCooldown.toFixed(1);
    } else {
      aegisBox.classList.remove('on-cooldown');
      aegisBox.classList.toggle('ready', mana >= 40);
    }
  }

  const distToPortal = Math.hypot(
    exitPos.x - player.position.x,
    exitPos.z - player.position.z
  );

  const waypointBadge = $('waypoint-badge');
  if (waypointBadge) {
    waypointBadge.classList.toggle('locked', !exitDoorUnlocked);
    waypointBadge.classList.toggle('unlocked', exitDoorUnlocked);

    const dx = exitPos.x - player.position.x;
    const dz = exitPos.z - player.position.z;
    const angleToTarget = Math.atan2(dx, -dz);
    let relAngle = angleToTarget - yaw;
    relAngle = Math.atan2(Math.sin(relAngle), Math.cos(relAngle));

    let arrow = '▲';
    if (relAngle > 0.4 && relAngle < 2.2) arrow = '►';
    else if (relAngle < -0.4 && relAngle > -2.2) arrow = '◄';
    else if (Math.abs(relAngle) >= 2.2) arrow = '▼';

    const arrowEl = $('waypoint-arrow');
    if (arrowEl) arrowEl.textContent = arrow;
    const distEl = $('waypoint-dist');
    if (distEl) distEl.textContent = `${Math.round(distToPortal)}m`;

    const statusEl = $('waypoint-status');
    if (statusEl) {
      const vaultLasersLive = laserGates.some(gate => gate.role === 'exit' && gate.active);
      if (!bossDefeated) statusEl.textContent = 'VAULT LOCKED [DEFEAT WARDEN]';
      else if (vaultLasersLive) statusEl.textContent = 'SHOOT THE LASER BUTTON';
      else statusEl.textContent = 'BLAST PORTAL OPEN - ESCAPE!';
    }
  }

  const objectiveEl = $('objective-text');
  if (objectiveEl) {
    const vaultLasersLive = laserGates.some(gate => gate.role === 'exit' && gate.active);
    if (swarmActive && vaultLasersLive) {
      objectiveEl.textContent = 'SWARM INBOUND — CUT THE LASER BUTTON';
    } else if (swarmActive) {
      objectiveEl.textContent = 'HOSTILES SWARMING — REACH THE PORTAL';
    } else if (vaultLasersLive) {
      objectiveEl.textContent = 'SLAY WARDEN — LASER BUTTONS ARE LIVE';
    } else {
      objectiveEl.textContent = 'FIND VAULT & SLAY WARDEN';
    }
  }
}

// =============================================
// GAME OVER & VICTORY WITH TOP 10 LEADERBOARD
// =============================================

function endGame(won, title, description) {
  if (gameOver) return;
   if (won) gameAudio.victory();
 else gameAudio.defeat();
  gameOver = true;
  firing = false;
  document.exitPointerLock?.();
  document.body.classList.add(won ? 'heist-victory' : 'heist-defeat');

  const gameOverEl = $('game-over');
  const resultBox = $('result-box');
  if (gameOverEl) gameOverEl.classList.add('active');
  if (resultBox) resultBox.className = `result-box ${won ? 'victory' : 'defeat'}`;

  const titleEl = $('result-title');
  if (titleEl) titleEl.textContent = title;
  const descEl = $('result-description');
  if (descEl) descEl.textContent = description;

  const nameMetric = $('metric-name');
  if (nameMetric) nameMetric.textContent = playerName;
  const scoreMetric = $('metric-score');
  if (scoreMetric) scoreMetric.textContent = score;
  const killsMetric = $('metric-kills');
  if (killsMetric) killsMetric.textContent = kills;
  const currentEntry = {
  name: playerName,
  score: score,
  kills: kills,
  status: won ? 'ESCAPED' : (timeLeft <= 0 ? 'COLLAPSED' : 'FALLEN')
};

saveToLeaderboard(currentEntry);
renderLeaderboard(currentEntry);
}

// =============================================
// MAIN GAME LOOP
// =============================================

function animate() {
  requestAnimationFrame(animate);

const delta = Math.min(clock.getDelta(), 0.04);

  // Before deployment, camera gracefully drifts around the soldier
  if (!gameStarted) {
    idleTime += delta;
    camera.position.x = player.position.x + Math.sin(idleTime * 0.35) * 4.6;
    camera.position.z = player.position.z - Math.cos(idleTime * 0.35) * 4.6;
    camera.position.y = player.position.y + 2.2;
    camera.lookAt(player.position.x, player.position.y + 1.25, player.position.z);
    updatePortalVortex(delta);
    updateLaserGates(delta);
    renderer.render(scene, camera);
    return;
  }

  if (!gameOver && !gamePaused) {
    timeLeft = Math.max(0, timeLeft - delta);
    shootCooldown = Math.max(0, shootCooldown - delta);

    if (shieldRegenDelay > 0) {
      shieldRegenDelay -= delta;
    } else if (shield < MAX_SHIELD) {
      shield = Math.min(MAX_SHIELD, shield + 25 * delta);
    }

      // Cyber mana is earned through eliminations only. No passive regeneration.
    if (empCooldown > 0) empCooldown -= delta;
    if (aegisCooldown > 0) aegisCooldown -= delta;
    if (shieldInvulnerableTimer > 0) shieldInvulnerableTimer -= delta;

    updatePlayer(delta);
    updateCamera(delta);
    updateFeedback(delta);
    animateCharacter(delta);
    updateShockwaves(delta);
    updateCombatEffects(delta);
    updatePortalVortex(delta);
    updateLaserGates(delta);

    updateEnemies(delta);
    if (gameStarted && !gameOver) {
  updateAudioMood();
}
    updateKeeperAttacks(delta);
    updateEnemyProjectiles(delta);

    if (firing) shoot();

    spawnTimer -= delta;
    const spawnCap = swarmActive ? 14 : 9;
    if (spawnTimer <= 0 && enemies.length < spawnCap) {
      const rand = Math.random();
      if (rand < 0.30) {
        spawnEnemy('runner');
      } else if (rand < 0.52) {
        spawnEnemy('drone');
      } else if (rand < 0.72) {
        spawnEnemy('brute');
      } else {
        spawnEnemy('creeper');
      }
      spawnTimer = swarmActive
        ? 1.15
        : Math.max(2.5, 4.0 - (GAME_TIME - timeLeft) * 0.02);
    }

    const distToPortal = Math.hypot(
      exitPos.x - player.position.x,
      exitPos.z - player.position.z
    );

    if (exitDoorUnlocked && distToPortal <= 2.4) {
      endGame(
        true,
        'EXTRACTION SUCCESSFUL',
        'You obliterated the Subway Warden and breached the evacuation airlock!'
      );
    }

    if (timeLeft <= 0) {
      endGame(
        false,
        'METRO COLLAPSED',
        'The subway tunnel structural integrity failed and collapsed into the void.'
      );
    }

    updateHUD();
  }

  renderer.render(scene, camera);
}

// =============================================
// START GAME & CALLSIGN SYSTEM
// =============================================

function startGame() {
  const nameInput = $('player-name-input');
  const entered = nameInput ? nameInput.value.trim().toUpperCase() : '';
  playerName = (entered || 'GHOST').slice(0, 14);

  try {
    localStorage.setItem(PLAYER_NAME_KEY, playerName);
  } catch (e) {}

  const hudName = $('hud-player-name');
  if (hudName) hudName.textContent = playerName;

  const startModal = $('start-modal');
  if (startModal) startModal.classList.remove('active');

  gameStarted = true;
  gamePaused = false;
  $('pause-modal')?.classList.remove('active');
  gameAudio.start();
  gameAudio.setMood('ambient');
  currentAudioMood = 'ambient';
  clock.start();

  renderer.domElement.requestPointerLock?.();
}

// Pre-fill stored callsign
const nameInput = $('player-name-input');
if (nameInput) {
  nameInput.value = playerName;
  nameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      startGame();
    }
  });
}

const startBtn = $('start-game-btn');
if (startBtn) {
  startBtn.addEventListener('click', () => {
    startGame();
  });
}

const hudNameInit = $('hud-player-name');
if (hudNameInit) hudNameInit.textContent = playerName;

// =============================================
// PAUSE / RESUME FLOW
// =============================================

function pauseGame() {
  if (!gameStarted || gameOver || gamePaused) return;
  gamePaused = true;
  firing = false;
  aiming = false;
  document.exitPointerLock?.();
  $('pause-modal')?.classList.add('active');
}

function resumeGame() {
  if (!gameStarted || gameOver || !gamePaused) return;
  gamePaused = false;
  $('pause-modal')?.classList.remove('active');
  renderer.domElement.requestPointerLock?.();
}

$('resume-game-btn')?.addEventListener('click', resumeGame);
$('pause-restart-btn')?.addEventListener('click', () => location.reload());

// =============================================
// KEYBOARD & MOUSE EVENT HANDLERS
// =============================================

window.addEventListener('keydown', event => {
  if (!gameStarted) {
    if (event.code === 'Enter') {
      startGame();
    }
    return;
  }

  if (event.code === 'Escape' && !gameOver) {
    event.preventDefault();
    if (gamePaused) resumeGame();
    else pauseGame();
    return;
  }

  if (gamePaused) return;
  keys[event.code] = true;

  if (event.code === 'KeyQ') {
    castEmpNova();
  } else if (event.code === 'KeyE') {
    castKineticAegis();
  }

  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
});

window.addEventListener('keyup', event => {
  keys[event.code] = false;
});

window.addEventListener('blur', () => {
  firing = false;
  for (const k in keys) keys[k] = false;
  if (gameStarted && !gameOver && !gamePaused) pauseGame();
});

const MOUSE_SENSITIVITY = 0.0022;

renderer.domElement.addEventListener('click', () => {
  if (!gameStarted) {
    $('player-name-input')?.focus();
    return;
  }

  if (!gameOver && !pointerLocked) {
    renderer.domElement.requestPointerLock?.()
      ?.catch(error => {
        if (error.name !== 'SecurityError') {
          console.error('Pointer lock error:', error);
        }
      });
  }
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (!pointerLocked) {
    firing = false;
    aiming = false;
  }
});

renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

renderer.domElement.addEventListener('mousedown', event => {
  if (gameOver || !gameStarted) return;
  if (!pointerLocked) {
    renderer.domElement.requestPointerLock?.();
    return;
  }
  if (event.button === 0) firing = true;
  if (event.button === 2) aiming = true;
});

document.addEventListener('mouseup', event => {
  if (event.button === 0) firing = false;
  if (event.button === 2) aiming = false;
});

document.addEventListener('mousemove', event => {
  if (!pointerLocked || gameOver || !gameStarted) return;
  const sens = MOUSE_SENSITIVITY * (1 - 0.4 * ads);
  yaw += event.movementX * sens;

  const dy = event.movementY * sens;
  pitch -= dy;
  if (dy > 0) recoilDebt = Math.max(0, recoilDebt - dy);
  pitch = THREE.MathUtils.clamp(pitch, -0.5, 0.6);
});

const changeNameBtn = $('change-name-btn');
if (changeNameBtn) {
  changeNameBtn.addEventListener('click', () => {
    const entered = window.prompt('ENTER NEW CALLSIGN', playerName);
    if (entered === null) return;
    const nextName = entered.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 14);
    if (!nextName) return;

    const previousName = playerName;
    playerName = nextName;
    try { localStorage.setItem(PLAYER_NAME_KEY, playerName); } catch (error) {}
    const hudName = $('hud-player-name');
    if (hudName) hudName.textContent = playerName;
    const metricName = $('metric-name');
    if (metricName) metricName.textContent = playerName;

    const entries = getLeaderboard();
    const status = timeLeft <= 0 ? 'COLLAPSED' : (bossDefeated && exitDoorUnlocked ? 'ESCAPED' : 'FALLEN');
    const entry = entries.find(item => item.name === previousName && item.score === score && item.kills === kills && item.status === status);
    if (entry) {
      entry.name = playerName;
      try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries)); } catch (error) {}
    }
    renderLeaderboard({ name: playerName, score, kills, status });
  });
}

const restartBtn = $('restart');
if (restartBtn) {
  restartBtn.addEventListener('click', () => {
    location.reload();
  });
}

const clearBtn = $('clear-leaderboard');
if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem(LEADERBOARD_KEY);
    } catch (e) {}
    renderLeaderboard(null);
  });
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// INITIALIZE HUD & RENDER LOOP
updateHUD();
renderLeaderboard();
animate();