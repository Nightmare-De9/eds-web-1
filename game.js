import * as THREE from 'three';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080c10);
scene.fog = new THREE.FogExp2(0x080c10, 0.015);
const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 100);
camera.rotation.order = 'YXZ';
scene.add(camera);
const ambient = new THREE.HemisphereLight(0x738095, 0x17130f, 0.38);
scene.add(ambient);
const moon = new THREE.DirectionalLight(0x8699b6, 0.48);
moon.position.set(-11, 19, 8);
moon.castShadow = true;
scene.add(moon);

const flashlight = new THREE.SpotLight(0xffedc4, 0, 27, Math.PI / 8, 0.45, 1.35);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(512, 512);
scene.add(flashlight);
scene.add(flashlight.target);
const visionRaycaster = new THREE.Raycaster();

const material = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const mats = {
  floor: material(0x343633), wall: material(0x55554d), trim: material(0x282b2a),
  outside: material(0x18201d), desk: material(0x493a2d), metal: material(0x383d3e, .6),
  blackboard: material(0x162822), poster: material(0x77705a), red: material(0x7d2827),
  white: material(0xaaa593),   glass: material(0x33404a, .25, { emissive: 0x101b23, transparent: true, opacity: .42 })
};
const makeBox = (parent, x, y, z, w, h, d, mat, cast = true) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};
const makePlane = (parent, x, y, z, w, h, mat, rotationX = 0) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotationX;
  parent.add(mesh);
  return mesh;
};

const rooms = [
  { name: 'RECEPTION · THE EMPTY HALL', x: -8.2, z: 7, type: 'number', clue: 'A faded visitor slip reads: “The first bell rang at 7. The second came 2 hours later. What time was it?”', answer: '9', accepted: ['09', '9:00'], reward: 'Visitor badge', doc: 'Attendance ledger', extras: [
    { title: 'The Late Bus Ledger', clue: 'A bus ticket is stamped 11:47 PM. Enter the four digits shown on the ticket.', answer: '1147', reward: 'Night bus ticket' },
    { title: 'Lost-and-Found Drawer', clue: 'The drawer has four labels: bags, books, keys, coats. The note says “what opens every door but owns no lock?”', answer: 'KEYS', reward: 'Lost key tag' }
  ] },
  { name: 'ROOM 104 · BLACKBOARD MYSTERY', x: 8.2, z: 7, type: 'sequence', clue: 'On the board: “A, C, F, J, ?” The chalk marks grow by one step each time.', answer: 'O', accepted: ['15'], reward: 'Brass key', doc: 'A student’s note', extras: [
    { title: 'The Bell Pattern', clue: 'The rhythm on the desk is 1, 1, 2, 3, 5. What number comes next?', answer: '8' },
    { title: 'Chalk Colors', clue: 'The board repeats red, blue, blue, red, blue, blue. What color is next?', answer: 'RED' }
  ] },
  { name: 'ROOM 108 · THE MISSING STUDENT', x: -8.2, z: -2, type: 'logic', clue: 'Three names remain on the attendance sheet: Ana, Leo and Mia. The locker is stamped M.A. The missing student’s initials are the only clue that matters.', answer: 'MIA', accepted: ['MIA'], reward: 'Locker token', doc: 'Missing student file', extras: [
    { title: 'The Quiet Instrument', clue: 'A riddle is taped under a desk: “I have keys but open no locks, space but no room, and you can enter but never leave.”', answer: 'KEYBOARD' },
    { title: 'The Torn Attendance Sheet', clue: 'Three consecutive seats are numbered 21, 22 and 23. The torn page begins with seat 24. What number is missing?', answer: '24' }
  ] },
  { name: 'CHEMISTRY LAB · THE NIGHT LESSON', x: 8.2, z: -2, type: 'symbols', clue: 'A harmless classroom chart gives the order: Moon = 2, Leaf = 4, Eye = 1. The dial shows Leaf, Moon, Eye.', answer: '421', accepted: ['4-2-1'], reward: 'Glass sigil', doc: 'Santo’s lab record', extras: [
    { title: 'The Fictional Symbol Chart', clue: 'This invented classroom chart maps Sun=5, Raindrop=2 and Leaf=4. The panel shows Leaf, Sun, Raindrop.', answer: '452' },
    { title: 'The Colored Circuit', clue: 'The diagram maps blue=3, amber=1 and violet=4. Follow amber, violet, blue.', answer: '143' }
  ] },
  { name: 'COMPUTER LAB · DEAD NETWORK', x: -8.2, z: -11, type: 'password', clue: 'A sticky note says “School began in 1986. Use the last two digits, then the first two.”', answer: '8619', accepted: ['86-19'], reward: 'Access card', doc: 'Archived email', extras: [
    { title: 'The Backup Password', clue: 'The terminal says “reverse the room number, then append the bell count.” Room 104; the bell rang three times.', answer: '4013' },
    { title: 'The Power Grid', clue: 'Only switches 1 and 4 are on. Read them from left to right, then enter the two lit positions.', answer: '14' }
  ] },
  { name: 'LIBRARY · THE QUIET SHELF', x: 8.2, z: -11, type: 'books', clue: 'The checkout card lists the books in this order: Ash, Bell, Candle. Enter their shelf marks: 3, 1, 4.', answer: '314', accepted: ['3-1-4'], reward: 'Basement key', doc: 'Book with a hollow spine', extras: [
    { title: 'The Alphabet Shelf', clue: 'Arrange the shelf labels BELL, ASH, CANDLE alphabetically. Enter the first letter of each title.', answer: 'ABC' },
    { title: 'The Missing Page', clue: 'The page numbers are 2, 4, 6, 8. Which even page comes next?', answer: '10' }
  ] },
  { name: 'STAFF ROOM · THE OLD PHOTOGRAPH', x: -8.2, z: -20, type: 'timetable', clue: 'Santo’s timetable is crossed out except for Monday (2), Wednesday (4), Friday (6). What number follows the same pattern?', answer: '8', accepted: ['08'], reward: 'Warded key', doc: 'Santo’s first photograph', extras: [
    { title: 'The Date on the Photo', clue: 'The photograph is dated 1931. Read the digits backward.', answer: '1391' },
    { title: 'The Substitute Schedule', clue: 'The note says “double each class number”: 3, 6, 12, __.', answer: '24' }
  ] },
  { name: 'PRINCIPAL’S OFFICE · RESTRICTED FILES', x: 8.2, z: -20, type: 'cipher', clue: 'A note beside the safe: “Every letter moves back one place.” Decode the initials: T B O U P.', answer: 'SANTO', accepted: ['SANTO'], reward: 'Medbay access card', doc: 'The sealed incident report', extras: [
    { title: 'The Safe Sequence', clue: 'The principal wrote: 2, 3, 5, 8. Add the previous two numbers to find the next.', answer: '13' },
    { title: 'The One True Statement', clue: 'The note says “The key is not in the drawer.” A second note says “The key is in the drawer.” The first statement is false. Where is the key?', answer: 'DRAWER' }
  ] },
  { name: 'SECRET CLASSROOM · BELOW THE SCHOOL', x: -8.2, z: -29, type: 'final', clue: 'The nine marks around the seal are the answers you found: 9 · O · M · 421. Speak the name that binds them.', answer: 'SANTO', accepted: ['SANTO'], reward: 'The last bell', doc: 'The origin of the curse', extras: [
    { title: 'The Last Echo', clue: 'The bell rings at 7, 9, 11. What hour follows?', answer: '1' },
    { title: 'The Name in the Margins', clue: 'The margin says “the first letter of School, the last of Santo, and the first of Night.”', answer: 'SON' }
  ] }
];

const state = {
  active: false, paused: true, inDialog: false, inInventory: false, gameOver: false, hidden: false,
  position: new THREE.Vector3(0, 1.65, 20.5), velocityY: 0, yaw: 0, pitch: 0,
  keys: new Set(), stamina: 100, lives: 3, flashlightOn: false, enteredSchool: false,
  solved: [], bonusSolved: [], collected: [], inventory: ['Chips', 'Water bottle', 'Lockpicks', 'Flashlight'],
  documents: [], objective: 'Find a way through the fence.', chapter: '01 · SCHOOL GATES',
  selectedItem: '', sensitivity: 0.002, volume: 0.3, quality: 'high', lastCapture: 0
};
const saveKey = 'eds-web-save-v1';
const itemText = {
  Chips: 'Throw to distract Santo. One use.',
  'Water bottle': 'Restore stamina. One use.',
  Lockpicks: 'Used to bypass a simple lock.',
  Flashlight: 'A directional beam; Santo may see it.',
  'Visitor badge': 'A record of who entered after closing.',
  'Brass key': 'A key with fresh scratches.',
  'Locker token': 'Stamped with a missing student’s initials.',
  'Glass sigil': 'A symbol from Santo’s classroom.',
  'Access card': 'A school network access card.',
  'Basement key': 'Opens a door beneath the library.',
  'Warded key': 'Warm to the touch.',
  'Medbay access card': 'Unlocks the old medical bay.',
  'The last bell': 'The school’s curse made solid.'
};

let lastTime = performance.now();
let toastTimer;
let pointerWasLocked = false;
let santo, enemyState = 'patrol', enemyTarget, enemyCooldown = 0, noiseAt = null;
let lightFlicker = 0;
const colliders = [];
const wallMeshes = [];
const interactables = [];
const collectibles = [];
const hidingSpots = [];
const lights = [];
const roomGroups = [];

function addCollider(x, z, w, d, minY = 0) { colliders.push({ x, z, w, d, minY }); }
function addWall(x, y, z, w, h, d) {
  const mesh = makeBox(scene, x, y, z, w, h, d, mats.wall);
  wallMeshes.push(mesh);
  addCollider(x, z, w, d, h);
}

function buildSchool() {
  makeBox(scene, 0, -0.15, -7, 45, 0.3, 72, mats.outside, false);
  makeBox(scene, 0, -0.18, 30, 200, 0.2, 200, material(0x111515), false);
  // The climbable breach in the school fence is a low jump, not an automatic entrance.
  makeBox(scene, -2.7, .52, 14.8, 1.4, 1.04, .35, mats.metal);
  makeBox(scene, -1.05, .52, 14.8, 1.45, 1.04, .35, mats.metal);
  makeBox(scene, 1.55, .52, 14.8, 5.2, 1.04, .35, mats.metal);
  addCollider(-2.7, 14.8, 1.4, .35, 1.04);
  addCollider(-1.05, 14.8, 1.45, .35, 1.04);
  addCollider(1.55, 14.8, 5.2, .35, 1.04);
  makeBox(scene, -2.3, .2, 12.5, .25, .4, 1.5, mats.red);
  makeBox(scene, 1.9, .18, 12.2, 1.6, .36, 1.6, mats.metal);
  makeBox(scene, 0, 2.7, -11.5, 28, .5, 47, mats.trim);
  // School boundary and the dim, long central corridor.
  addWall(0, 1.9, -34.2, 28, 4.2, .5);
  addWall(-13.8, 1.9, -10.8, .5, 4.2, 47.4);
  addWall(13.8, 1.9, -10.8, .5, 4.2, 47.4);
  addWall(-8, 1.9, 12.7, 12, 4.2, .45);
  addWall(8, 1.9, 12.7, 12, 4.2, .45);
  // Open entrance, with a frame to make the outside/inside transition visible.
  makeBox(scene, -1.8, 1.7, 12.68, .28, 3.5, .38, mats.metal);
  makeBox(scene, 1.8, 1.7, 12.68, .28, 3.5, .38, mats.metal);
  makeBox(scene, 0, 3.35, 12.68, 3.8, .28, .38, mats.metal);
  makeBox(scene, 0, -.02, -10.8, 6, .18, 47.5, mats.floor, false);
  makeBox(scene, 0, 2.12, -10.8, 6, .18, 47.5, mats.trim, false);
  // Room wings, broken into separate areas with a single entrance from the hall.
  for (const room of rooms) {
    const side = Math.sign(room.x);
    const group = new THREE.Group();
    group.position.set(room.x, 0, room.z);
    scene.add(group);
    roomGroups.push(group);
    const roomWall = (x, y, z, w, h, d) => {
      const mesh = makeBox(group, x, y, z, w, h, d, mats.wall);
      wallMeshes.push(mesh);
      addCollider(room.x + x, room.z + z, w, d, h);
      return mesh;
    };
    makeBox(group, 0, -.02, 0, 10.2, .16, 8.15, mats.floor, false);
    makeBox(group, 0, 2.05, 0, 10.2, .14, 8.15, mats.trim, false);
    // The corridor-side wall has a proper doorway opening.
    roomWall(-side * 4.95, 1.8, -3.08, .35, 3.6, 1.85);
    roomWall(-side * 4.95, 1.8, 3.08, .35, 3.6, 1.85);
    makeBox(group, -side * 4.95, 3.3, 0, .35, .6, 2.25, mats.wall);
    roomWall(side * 4.95, 1.8, 0, .35, 3.6, 8.15);
    roomWall(0, 1.8, -3.93, 10.2, 3.6, .3);
    roomWall(0, 1.8, 3.93, 10.2, 3.6, .3);
    const board = makeBox(group, 0, 1.55, -3.72, 3.4, 1.3, .12, mats.blackboard);
    board.receiveShadow = true;
    // Familiar silhouettes, kept clear of the doorway and puzzle station.
    for (const deskZ of [-2.2, 0, 2.2]) {
      makeBox(group, side * 1.3, .72, deskZ, 1.05, .12, .62, mats.desk);
      makeBox(group, side * 1.3, .36, deskZ, .1, .65, .1, mats.metal);
      makeBox(group, side * 1.3 + .85, .55, deskZ + .3, .55, .12, .5, mats.desk);
    }
      hidingSpots.push({
        position: new THREE.Vector3(room.x + side * 1.3, 0, room.z + 2.2),
        room
      });
    makeBox(group, side * 3.8, 1.25, -2.3, .12, 1.1, 1.3, mats.poster);
    const pulsing = new THREE.PointLight(0xf5c985, .24, 9);
    pulsing.position.set(0, 3, 0);
    group.add(pulsing);
    lights.push(pulsing);
    // Each room has a distinct, readable nameplate in the corridor.
    const plaque = makeBox(scene, side * 2.84, 1.7, room.z, .08, .65, 2.35, mats.red);
    plaque.rotation.y = side < 0 ? 0 : Math.PI;
    makeBox(scene, side * 2.79, 1.72, room.z, .05, .46, 1.9, mats.poster);
    const station = new THREE.Object3D();
    station.position.set(side * 3.05, 1.25, room.z);
    scene.add(station);
    interactables.push({
      position: station.position, label: room.name, action: () => openPuzzle(room),
      room, kind: 'puzzle'
    });
    const pickup = new THREE.Object3D();
    pickup.position.set(room.x + side * 1.9, .45, room.z + 2.65);
    scene.add(pickup);
    collectibles.push({ position: pickup.position, room, picked: false });
  }
  // Corridors have hanging fluorescent fixtures and occasional broken lights.
  for (let z = 9; z >= -30; z -= 4.5) {
    const fixture = makeBox(scene, 0, 3.96, z, 2.15, .12, .45, mats.white, false);
    fixture.material = material(0x928e78, .35, { emissive: 0x242016 });
    const light = new THREE.PointLight(0xc9d2d7, 1.1, 10);
    light.position.set(0, 3.65, z);
    scene.add(light);
    lights.push(light);
    fixture.userData.light = light;
  }
  // Exterior lights and an iron school sign.
  makeBox(scene, 0, 1.1, 17.6, 5.3, 1.4, .2, mats.metal);
  makeBox(scene, 0, 1.13, 17.47, 4.9, 1.08, .08, mats.red);
  const signLight = new THREE.PointLight(0xd1b780, .8, 10);
  signLight.position.set(0, 3.5, 17.2);
  scene.add(signLight);
  for (const x of [-5.7, 5.7]) {
    makeBox(scene, x, 2.45, 12.43, 2.1, 1.65, .12, mats.glass);
    const silhouette = new THREE.Group();
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(.42, 1.55, 7), material(0x090b0e));
    cloak.position.y = .8;
    silhouette.add(cloak);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.26, 8, 8), material(0x08090a));
    head.position.y = 1.72;
    silhouette.add(head);
    silhouette.position.set(x, .3, 11.95);
    scene.add(silhouette);
  }
  // A no-face reference image was supplied, so Santo is built from eerie procedural geometry.
  santo = new THREE.Group();
  const robe = new THREE.Mesh(new THREE.ConeGeometry(.52, 1.8, 8), material(0x211c22));
  robe.position.y = .95;
  robe.castShadow = true;
  santo.add(robe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.38, 16, 12), material(0xb8a99a));
  head.position.y = 2.05;
  head.castShadow = true;
  santo.add(head);
  const hair = new THREE.Mesh(new THREE.ConeGeometry(.46, .74, 8), material(0x131115));
  hair.position.set(0, 2.47, 0);
  hair.rotation.x = .18;
  santo.add(hair);
  for (const eyeX of [-.14, .14]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 8), material(0xb82125, .3, { emissive: 0x570b0a }));
    eye.position.set(eyeX, 2.1, .32);
    santo.add(eye);
  }
  const book = makeBox(santo, .52, 1.2, .15, .45, .5, .12, mats.red);
  book.rotation.z = -.3;
  santo.position.set(0, 0, -9);
  scene.add(santo);
  enemyTarget = new THREE.Vector3(0, 0, -9);
  // A heavy door and stairs suggest the deeper parts of the school.
  makeBox(scene, 0, 1.7, -33.7, 3.3, 3.4, .4, mats.metal);
  makeBox(scene, -4.4, .15, -32, 2.1, .3, 2.2, mats.trim);
  makeBox(scene, -4.4, .45, -32.9, 2.1, .3, 2.2, mats.trim);
  makeBox(scene, -4.4, .75, -33.8, 2.1, .3, 2.2, mats.trim);
}

function updateHUD() {
  $('#chapter').textContent = state.chapter;
  $('#objective').textContent = state.objective;
  $('#lives').textContent = `${'♥ '.repeat(Math.max(0, state.lives))}${'♡ '.repeat(Math.max(0, 3 - state.lives))}`.trim();
  $('#flash-status').textContent = `LIGHT · ${state.flashlightOn ? 'ON' : 'OFF'}`;
  $('#stamina').style.width = `${Math.max(0, state.stamina)}%`;
  $('#continue-game').disabled = !localStorage.getItem(saveKey);
}

function setObjective(text, chapter) {
  state.objective = text;
  if (chapter) state.chapter = chapter;
  updateHUD();
  saveGame();
}

function saveGame() {
  if (!state.active || state.gameOver) return;
  const data = {
    position: state.position.toArray(), lives: state.lives, stamina: state.stamina,
    solved: state.solved, bonusSolved: state.bonusSolved, collected: state.collected, inventory: state.inventory,
    documents: state.documents, objective: state.objective, chapter: state.chapter,
    enteredSchool: state.enteredSchool
  };
  try { localStorage.setItem(saveKey, JSON.stringify(data)); } catch {}
  updateHUD();
}

function loadGame() {
  try {
    const data = JSON.parse(localStorage.getItem(saveKey));
    if (!data || !Array.isArray(data.position)) return false;
    state.position.fromArray(data.position);
    for (const key of ['lives', 'stamina', 'solved', 'bonusSolved', 'collected', 'inventory', 'documents', 'objective', 'chapter', 'enteredSchool']) {
      if (data[key] !== undefined) state[key] = data[key];
    }
    for (const item of collectibles) item.picked = state.collected.includes(item.room.name);
    updateHUD();
    return true;
  } catch { return false; }
}

function showDialog(title, body, buttons = [], eyebrow = 'EDS:WEB') {
  state.inDialog = true;
  document.exitPointerLock?.();
  $('#dialog-title').textContent = title;
  $('#dialog-eyebrow').textContent = eyebrow;
  $('#dialog-content').innerHTML = body;
  const actions = $('#dialog-actions');
  actions.replaceChildren();
  for (const button of buttons) {
    const el = document.createElement('button');
    el.textContent = button.label;
    if (button.primary) el.classList.add('primary');
    el.addEventListener('click', button.onClick);
    actions.append(el);
  }
  $('#overlay').classList.remove('hidden');
}

function closeDialog(relock = true) {
  state.inDialog = false;
  $('#overlay').classList.add('hidden');
  if (relock && state.active && !state.gameOver) canvas.requestPointerLock?.();
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

function startFromMenu(load = false) {
  if (load) loadGame();
  else resetGame();
  state.active = true;
  state.paused = false;
  $('#menu').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  showDialog('THE SCHOOL AFTER DARK', '<p>The last message from your girlfriend came at 11:47 PM.</p><p class="clue">“Santo is here. Don’t trust the school bell.”</p><p>You have chips, water, lockpicks and a flashlight. The night is just beginning.</p>', [
    { label: 'ENTER THE NIGHT', primary: true, onClick: () => { closeDialog(); updateHUD(); } }
  ], 'A NIGHT YOU WERE NOT MEANT TO SEE');
  updateHUD();
}

function resetGame() {
  Object.assign(state, {
    position: new THREE.Vector3(0, 1.65, 20.5), velocityY: 0, yaw: 0, pitch: 0,
    stamina: 100, lives: 3, flashlightOn: false, enteredSchool: false,
    solved: [], bonusSolved: [], collected: [], inventory: ['Chips', 'Water bottle', 'Lockpicks', 'Flashlight'],
    documents: [], objective: 'Find a way through the fence.',
    chapter: '01 · SCHOOL GATES', gameOver: false
  });
  for (const item of collectibles) item.picked = false;
  state.hidden = false;
  santo.position.set(0, 0, -9);
  enemyState = 'patrol';
}

function openPuzzle(room) {
  if (room.type === 'final') {
    const remainingStage = room.extras.find((puzzle) => !state.bonusSolved.includes(`${room.name}::${puzzle.title}`));
    if (remainingStage) {
      openBonusPuzzle(room, remainingStage);
      return;
    }
  }
  if (state.solved.includes(room.name)) {
    const bonus = room.extras.find((puzzle) => !state.bonusSolved.includes(`${room.name}::${puzzle.title}`));
    if (bonus) openBonusPuzzle(room, bonus);
    else showToast('Every puzzle in this room is solved.');
    return;
  }
  const index = rooms.indexOf(room);
  if (index > 0 && !state.solved.includes(rooms[index - 1].name)) {
    showToast(`The door is sealed. Search ${rooms[index - 1].name.split(' · ')[0]} first.`);
    return;
  }
  const typeNames = {
    number: 'VISITOR LOG · NUMBER RIDDLE', sequence: 'BLACKBOARD · LETTER SEQUENCE',
    logic: 'LOCKER · LOGIC PUZZLE', symbols: 'LAB BENCH · SYMBOL ORDER',
    password: 'TERMINAL · ACCESS CODE', books: 'LIBRARY · SHELF SEQUENCE',
    timetable: 'STAFF ROOM · TIMETABLE', cipher: 'PRINCIPAL · LETTER CIPHER',
    final: 'THE LAST BELL · CURSE SEAL'
  };
  const accepted = [room.answer, ...room.accepted].map((answer) => answer.toUpperCase());
  const answerForm = `<form id="answer-form" class="answer-row"><input id="puzzle-answer" autocomplete="off" aria-label="Puzzle answer" placeholder="ENTER SOLUTION" maxlength="24"><button class="primary" type="submit">UNLOCK</button></form>`;
  showDialog(typeNames[room.type], `<p>${room.clue}</p><p class="clue">Every lock in this school was made to be understood. Look closely at the clues around you.</p>${answerForm}`, [
    { label: 'BACK AWAY', onClick: () => closeDialog() },
    ...(state.inventory.includes('Lockpicks') ? [{ label: 'USE LOCKPICKS', onClick: () => beginLockpick(room, index) }] : [])
  ], room.name);
  $('#answer-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const entered = $('#puzzle-answer').value.trim().toUpperCase().replaceAll(' ', '');
    if (accepted.includes(entered)) {
      state.solved.push(room.name);
      completePuzzle(room, index);
    } else {
      $('#puzzle-answer').value = '';
      $('#puzzle-answer').placeholder = 'INCORRECT — LISTEN FOR FOOTSTEPS';
      playSound('wrong');
      noiseAt = state.position.clone();
    }
  });
}

function openBonusPuzzle(room, puzzle) {
  const puzzleId = `${room.name}::${puzzle.title}`;
  const body = `<p>${puzzle.clue}</p><form id="answer-form" class="answer-row"><input id="puzzle-answer" autocomplete="off" aria-label="Puzzle answer" placeholder="ENTER SOLUTION" maxlength="24"><button class="primary" type="submit">SOLVE</button></form>`;
  showDialog(puzzle.title, body, [
    { label: 'BACK AWAY', onClick: () => closeDialog() }
  ], `OPTIONAL CHALLENGE · ${room.name}`);
  $('#answer-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const answer = $('#puzzle-answer').value.trim().toUpperCase().replaceAll(' ', '');
    if (answer === puzzle.answer.toUpperCase()) {
      state.bonusSolved.push(puzzleId);
      addItem(puzzle.reward || `Clue: ${puzzle.title}`);
      playSound('unlock');
      showDialog('A HIDDEN DETAIL', '<p>The lock yields. Another small piece of the school’s story is yours to keep.</p>', [
        { label: 'CONTINUE SEARCHING', primary: true, onClick: () => closeDialog() }
      ], 'OPTIONAL PUZZLE SOLVED');
      saveGame();
    } else {
      $('#puzzle-answer').value = '';
      $('#puzzle-answer').placeholder = 'INCORRECT — CHECK THE ROOM';
      playSound('wrong');
    }
  });
}

function beginLockpick(room, index) {
  let marker = 0;
  let direction = 1;
  let pin = 1;
  let target = 22 + Math.random() * 56;
  let finished = false;
  const body = () => `<p>Set all three tumblers while the moving pin is inside the narrow brass notch.</p><div class="lockpick-track"><i class="lockpick-target" style="left:${target}%"></i><b id="lockpick-marker" style="left:${marker}%"></b></div><p id="lockpick-instruction">TUMBLER ${pin} / 3 · Wait for the notch, then set the pin.</p>`;
  const draw = () => showDialog('LOCKPICKING', body(), [
    { label: 'SET PIN', primary: true, onClick: attemptPin },
    { label: 'CANCEL', onClick: () => { finished = true; clearInterval(timer); openPuzzle(room); } }
  ], 'LOCKPICK TOOL');
  const timer = setInterval(() => {
    if (finished) return;
    marker += direction * 1.35;
    if (marker >= 100 || marker <= 0) direction *= -1;
    const indicator = $('#lockpick-marker');
    if (indicator) indicator.style.left = `${marker}%`;
  }, 16);
  function attemptPin() {
    if (Math.abs(marker - target) <= 7) {
      playSound('unlock');
      if (pin === 3) {
        finished = true;
        clearInterval(timer);
        state.solved.push(room.name);
        completePuzzle(room, index);
        return;
      }
      pin++;
      marker = 0;
      target = 22 + Math.random() * 56;
      draw();
      return;
    }
    playSound('wrong');
    noiseAt = state.position.clone();
    showToast('The pin slips. Santo heard that.');
  }
  draw();
}

function completePuzzle(room, index) {
  if (room.type === 'final') {
    playSound('bell');
    const secret = state.documents.length >= rooms.length - 1;
    showDialog('SANTO REMEMBERS', '<p>The symbols burn away. Behind the seal, a child’s voice whispers: “She was a student here once.”</p><p>Santo steps from the dark. Your girlfriend is alive, but the school is changing around you.</p>', [
      { label: secret ? 'REVEAL THE TRUE ORIGIN' : 'BREAK THE CURSE', primary: true, onClick: () => finishGame(secret ? 'secret' : 'good') },
      { label: 'ABANDON HER · BAD ENDING', onClick: () => finishGame('bad') }
    ], 'CHAPTER 08 · THE UNDERGROUND SCHOOL');
    return;
  }
  addItem(room.reward);
  playSound('unlock');
  if (index === 0) {
    setObjective('Find where Santo took your girlfriend.', '02 · THE EMPTY HALLWAYS');
    showDialog('THE FIRST DOOR OPENS', '<p>The old reception latch clicks open. Somewhere down the hall, a slow heel-to-toe footstep answers.</p><p class="clue">“She went below. The blackboard knows the way.”</p>', [
      { label: 'CONTINUE', primary: true, onClick: () => closeDialog() }
    ], 'CUTSCENE · NIGHT SHIFT');
    enemyState = 'investigate';
  } else if (index === 3) {
    setObjective('Restore the school records and find Santo’s sealed file.', '04 · THE CHEMISTRY LAB');
    scriptedAppearance();
  } else if (index === 7) {
    setObjective('Descend beneath the school. Find the room behind the bell.', '07 · THE MISSING STUDENTS');
    showDialog('THE FLOOR OPENS', '<p>The principal’s safe releases a brass key. A staircase yawns beneath the old medical bay.</p><p>From below, a girl calls your name.</p>', [
      { label: 'DESCEND', primary: true, onClick: () => closeDialog() }
    ], 'CUTSCENE · THE SEALED STAIR');
  } else {
    setObjective(`Search ${room.name.split(' · ')[0]} for a record, then follow the next clue.`, index < 3 ? '03 · CLASSROOM MYSTERY' : index < 6 ? '05 · THE MISSING STUDENTS' : '06 · THE MEDICAL BAY');
    showToast(`${room.name.split(' · ')[0]} unlocked. Santo heard the mechanism.`);
  }
  saveGame();
}

function scriptedAppearance() {
  santo.position.set(0, 0, state.position.z - 10);
  enemyState = 'suspicious';
  showDialog('SHE WAS HERE', '<p>The chemical cabinet is empty except for a photograph: Santo, much younger, standing in the same classroom.</p><p>The fluorescent lights die. A silhouette appears at the far end of the hall.</p>', [
    { label: 'KEEP MOVING', primary: true, onClick: () => closeDialog() }
  ], 'CUTSCENE · THE FIRST SIGHTING');
}

function addItem(item) {
  if (!state.inventory.includes(item)) state.inventory.push(item);
  showToast(`Added to inventory: ${item}`);
  updateHUD();
}

function findNearby() {
  let closest = null;
  let distance = 3.4;
  const player = state.position;
  for (const thing of interactables) {
    const d = Math.hypot(thing.position.x - player.x, thing.position.z - player.z);
    if (d < distance) { distance = d; closest = thing; }
  }
  for (const pickup of collectibles) {
    if (pickup.picked || !state.solved.includes(pickup.room.name)) continue;
    const d = Math.hypot(pickup.position.x - player.x, pickup.position.z - player.z);
    if (d < distance) {
      distance = d;
      closest = { label: `Inspect ${pickup.room.doc}`, action: () => collectDocument(pickup), kind: 'pickup' };
    }
  }
  for (const spot of hidingSpots) {
    const d = Math.hypot(spot.position.x - player.x, spot.position.z - player.z);
    if (d < distance && state.solved.includes(spot.room.name)) {
      distance = d;
      closest = { label: state.hidden ? 'Leave hiding place' : 'Hide under the desk', action: () => toggleHiding(), kind: 'hide' };
    }
  }
  return closest;
}

function toggleHiding() {
  state.hidden = !state.hidden;
  state.position.y = state.hidden ? 1.05 : 1.65;
  camera.position.copy(state.position);
  showToast(state.hidden ? 'You hide under the desk. Stay still and keep the flashlight off.' : 'You leave the hiding place.');
}

function collectDocument(pickup) {
  pickup.picked = true;
  state.collected.push(pickup.room.name);
  state.documents.push(pickup.room.doc);
  addItem(pickup.room.doc);
  showDialog(pickup.room.doc, `<p>${documentText(pickup.room.name)}</p>`, [
    { label: 'KEEP THE RECORD', primary: true, onClick: () => { closeDialog(); saveGame(); } }
  ], 'HIDDEN DOCUMENT');
}

function documentText(roomName) {
  const texts = [
    '“Santo asked for the visitor book after midnight. No one remembers letting her in.”',
    '“If the bell rings twice, stay in the classroom. If it rings three times, run.”',
    '“M.A. was taken off the register. The handwriting is Santo’s.”',
    '“No chemicals were missing. The cabinet was full. Something else was gone.”',
    '“The old student records list Santo as a pupil, not a teacher.”',
    '“The books behind the locked shelf are dated 1931. Every one names the same girl.”',
    '“Santo was found alone in the winter of 1931. The school said she had no family.”',
    '“The medical bay is not on any floor plan. The door opens from the inside.”',
    '“The curse began with a promise: no student would ever be forgotten again.”'
  ];
  return texts[rooms.findIndex((room) => room.name === roomName)] || 'The ink runs together. A school bell is drawn in the margin.';
}

function useItem(item) {
  if (!state.inventory.includes(item)) { showToast(`You do not have ${item}.`); return; }
  if (item === 'Chips') {
    if (state.inventory.filter((entry) => entry === item).length > 0) {
      state.inventory.splice(state.inventory.indexOf(item), 1);
      noiseAt = state.position.clone().add(new THREE.Vector3(Math.sin(state.yaw) * 8, 0, Math.cos(state.yaw) * 8));
      enemyState = 'investigate';
      showToast('The chips scatter down the corridor. Santo turns toward the sound.');
      playSound('toss');
    }
  } else if (item === 'Water bottle') {
    state.inventory.splice(state.inventory.indexOf(item), 1);
    state.stamina = Math.min(100, state.stamina + 55);
    showToast('You drink the water. Stamina restored.');
  } else if (item === 'Lockpicks') {
    const nearby = findNearby();
    if (nearby?.kind === 'puzzle' && !state.solved.includes(nearby.room.name)) {
      showToast('The lockpicks help with the mechanism, but you still need to solve its clue.');
      return;
    }
    showToast('The lockpicks are ready for a locked door.');
  } else if (item === 'Flashlight') {
    state.flashlightOn = !state.flashlightOn;
    showToast(`Flashlight ${state.flashlightOn ? 'ON' : 'OFF'}. Santo may see the beam.`);
    updateHUD();
  }
  renderInventory();
}

function renderInventory() {
  const list = $('#inventory-list');
  list.replaceChildren();
  const counts = new Map();
  for (const item of state.inventory) counts.set(item, (counts.get(item) || 0) + 1);
  for (const [item, count] of counts) {
    const button = document.createElement('button');
    button.append(document.createTextNode(`${item}${count > 1 ? ` ×${count}` : ''}`));
    const description = document.createElement('span');
    description.textContent = itemText[item] || 'A clue from inside the school.';
    button.append(description);
    button.addEventListener('click', () => useItem(item));
    list.append(button);
  }
}

function toggleInventory() {
  if (!state.active || state.inDialog) return;
  if (!state.inInventory) {
    state.inInventory = true;
    renderInventory();
    $('#inventory').classList.remove('hidden');
    document.exitPointerLock?.();
  } else closeInventory();
}

function closeInventory() {
  state.inInventory = false;
  $('#inventory').classList.add('hidden');
  if (state.active && !state.gameOver) canvas.requestPointerLock?.();
}

function openPause() {
  if (!state.active || state.inDialog || state.inInventory || state.gameOver) return;
  state.paused = true;
  showDialog('PAUSED', '<p>The hallway is quiet. For now.</p>', [
    { label: 'RESUME', primary: true, onClick: () => { state.paused = false; closeDialog(); } },
    { label: 'SETTINGS', onClick: openSettings },
    { label: 'SAVE & MENU', onClick: () => { saveGame(); state.active = false; state.paused = true; closeDialog(false); $('#hud').classList.add('hidden'); $('#menu').classList.remove('hidden'); document.exitPointerLock?.(); } }
  ], 'ESCAPE');
  document.exitPointerLock?.();
}

function openSettings() {
  const returnToPause = state.active && state.paused;
  const sensitivity = (state.sensitivity / .002).toFixed(1);
  showDialog('SETTINGS', `<label>Mouse sensitivity <input id="sensitivity" type="range" min="0.5" max="2.5" step="0.1" value="${sensitivity}"></label><label>Sound volume <input id="volume" type="range" min="0" max="1" step="0.05" value="${state.volume}"></label><label>Graphics quality <select id="quality"><option value="high" ${state.quality === 'high' ? 'selected' : ''}>High</option><option value="low" ${state.quality === 'low' ? 'selected' : ''}>Low</option></select></label>`, [
    { label: 'DONE', primary: true, onClick: () => {
      closeDialog(false);
      if (returnToPause) openPause();
      else if (state.active && !state.gameOver) canvas.requestPointerLock?.();
    } }
  ], 'ACCESSIBILITY');
  $('#sensitivity').addEventListener('input', (e) => { state.sensitivity = Number(e.target.value) * .002; });
  $('#volume').addEventListener('input', (e) => { state.volume = Number(e.target.value); });
  $('#quality').addEventListener('change', (e) => {
    state.quality = e.target.value;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, state.quality === 'high' ? 1.75 : 1));
    renderer.shadowMap.enabled = state.quality === 'high';
  });
}

function canMove(x, z) {
  if (x < -13.1 || x > 13.1 || z < -33.3 || z > 24) return false;
  const y = state.position.y;
  for (const box of colliders) {
    if (y - 1.5 >= box.minY) continue;
    if (Math.abs(x - box.x) < box.w / 2 + .28 && Math.abs(z - box.z) < box.d / 2 + .28) return false;
  }
  if (!state.enteredSchool && z < 12.2 && z > 9.8) {
    // The first doorway is only reachable by hopping the low fence at the breach.
    if (Math.abs(x) > 2.3) return false;
  }
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const side = Math.sign(room.x);
    const isInWing = side * x > 3.45 && side * x < 13.2 && Math.abs(z - room.z) < 4.2;
    if (!isInWing) continue;
    if (i > 0 && !state.solved.includes(rooms[i - 1].name)) return false;
  }
  return true;
}

function canSantoMove(x, z) {
  if (x < -13.1 || x > 13.1 || z < -33.3 || z > 12.2) return false;
  return !colliders.some((box) => Math.abs(x - box.x) < box.w / 2 + .3 && Math.abs(z - box.z) < box.d / 2 + .3);
}

function hasLineOfSight() {
  const origin = new THREE.Vector3(santo.position.x, 1.35, santo.position.z);
  const target = new THREE.Vector3(state.position.x, state.position.y - .35, state.position.z);
  const ray = target.clone().sub(origin);
  const distance = ray.length();
  visionRaycaster.set(origin, ray.normalize());
  visionRaycaster.far = distance;
  return !visionRaycaster.intersectObjects(wallMeshes, false).length;
}

function movePlayer(delta) {
  if (!state.active || state.paused || state.inDialog || state.inInventory || document.pointerLockElement !== canvas) return;
  const forward = Number(state.keys.has('KeyW')) - Number(state.keys.has('KeyS'));
  const strafe = Number(state.keys.has('KeyD')) - Number(state.keys.has('KeyA'));
  if (state.hidden) {
    if (!forward && !strafe) {
      camera.position.copy(state.position);
      const nearby = findNearby();
      $('#prompt').textContent = nearby ? `[E] ${nearby.label}` : '';
      return;
    }
    state.hidden = false;
    state.position.y = 1.65;
  }
  const crouch = state.keys.has('ControlLeft') || state.keys.has('ControlRight');
  const sprint = (state.keys.has('ShiftLeft') || state.keys.has('ShiftRight')) && state.stamina > 1 && !crouch && forward > 0;
  const speed = crouch ? 1.45 : sprint ? 6.2 : 3.65;
  const dirX = Math.sin(state.yaw), dirZ = -Math.cos(state.yaw);
  const strafeX = Math.cos(state.yaw), strafeZ = Math.sin(state.yaw);
  const length = Math.hypot(forward, strafe) || 1;
  const dx = (dirX * forward + strafeX * strafe) / length * speed * delta;
  const dz = (dirZ * forward + strafeZ * strafe) / length * speed * delta;
  if (sprint) state.stamina = Math.max(0, state.stamina - delta * 17);
  else state.stamina = Math.min(100, state.stamina + delta * 9);
  const oldY = state.position.y;
  state.velocityY -= 17 * delta;
  state.position.y = Math.max(crouch ? 1.05 : 1.65, state.position.y + state.velocityY * delta);
  if (state.position.y <= (crouch ? 1.05 : 1.65)) state.velocityY = 0;
  if (canMove(state.position.x + dx, state.position.z)) state.position.x += dx;
  if (canMove(state.position.x, state.position.z + dz)) state.position.z += dz;
  camera.position.copy(state.position);
  if (forward || strafe) {
    camera.position.y += Math.sin(performance.now() * .012) * (sprint ? .035 : .015);
    if (Math.floor(performance.now() / 460) !== Math.floor((performance.now() - delta * 1000) / 460)) playSound('step');
  }
  camera.rotation.set(state.pitch, state.yaw, 0);
  if (oldY <= 1.66 && state.position.y > oldY + .15) playSound('jump');
  if (!state.enteredSchool && state.position.z < 11.5) {
    state.enteredSchool = true;
    setObjective('Find where Santo took your girlfriend.', '02 · THE EMPTY HALLWAYS');
    showDialog('THE HALLWAY', '<p>The school smells of wet chalk and old flowers. The front door closes behind you.</p><p>At the far end of the corridor, a classroom light clicks on by itself.</p>', [
      { label: 'KEEP GOING', primary: true, onClick: () => closeDialog() }
    ], 'CUTSCENE · INSIDE SANTO’S SCHOOL');
  }
  const nearby = findNearby();
  $('#prompt').textContent = nearby ? `[E] ${nearby.label}` : '';
}

function updateFlashlight() {
  flashlight.intensity = state.flashlightOn ? 14 : 0;
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  flashlight.position.copy(camera.position);
  flashlight.target.position.copy(camera.position).add(direction.multiplyScalar(10));
  flashlight.target.updateMatrixWorld();
}

function updateEnemy(delta) {
  if (!state.enteredSchool || state.gameOver || state.inDialog || state.inInventory) return;
  enemyCooldown = Math.max(0, enemyCooldown - delta);
  const player = state.position;
  const enemyPos = santo.position;
  const distance = enemyPos.distanceTo(new THREE.Vector3(player.x, 0, player.z));
  const towardPlayer = new THREE.Vector3(player.x - enemyPos.x, 0, player.z - enemyPos.z);
  const enemyForward = new THREE.Vector3(Math.sin(santo.rotation.y), 0, Math.cos(santo.rotation.y));
  const playerForward = new THREE.Vector3(Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  const directionToPlayer = towardPlayer.clone().normalize();
  const visible = hasLineOfSight();
  const seesPlayer = visible && distance < (state.hidden ? 2 : state.keys.has('ControlLeft') ? 4 : 9) && enemyForward.dot(directionToPlayer) > -.15;
  const flashlightSeen = visible && state.flashlightOn && distance < 14 && playerForward.dot(directionToPlayer.clone().negate()) > .72;
  if (visible && distance < 1.45 && enemyCooldown === 0) { capturePlayer(); return; }
  if (seesPlayer || flashlightSeen) { enemyState = 'chase'; enemyTarget = new THREE.Vector3(player.x, 0, player.z); }
  else if (noiseAt && enemyState !== 'chase') { enemyState = 'investigate'; enemyTarget = noiseAt.clone(); noiseAt = null; }
  if (enemyState === 'patrol') {
    const patrolZ = -8 + Math.sin(performance.now() * .00018) * 13;
    enemyTarget = new THREE.Vector3(Math.sin(performance.now() * .00023) * 1.8, 0, patrolZ);
  } else if (enemyState === 'chase' && !seesPlayer && distance > 12) {
    enemyState = 'search';
    enemyTarget = new THREE.Vector3(player.x, 0, player.z);
  } else if (enemyState === 'investigate' && enemyTarget && enemyPos.distanceTo(enemyTarget) < .7) {
    enemyState = 'search';
    enemyCooldown = 4;
  } else if (enemyState === 'search' && enemyCooldown === 0) enemyState = 'patrol';
  if (enemyTarget) {
    const direction = enemyTarget.clone().sub(enemyPos);
    direction.y = 0;
    if (direction.length() > .1) {
      const speed = enemyState === 'chase' ? 2.65 : enemyState === 'investigate' ? 1.55 : .8;
      direction.normalize();
      const nextX = enemyPos.x + direction.x * speed * delta;
      const nextZ = enemyPos.z + direction.z * speed * delta;
      if (canSantoMove(nextX, enemyPos.z)) enemyPos.x = nextX;
      if (canSantoMove(enemyPos.x, nextZ)) enemyPos.z = nextZ;
      santo.rotation.y = Math.atan2(direction.x, direction.z);
    }
  }
  santo.position.y = Math.sin(performance.now() * .004) * .05;
}

function capturePlayer() {
  enemyCooldown = 8;
  enemyState = 'capturing';
  state.lives -= 1;
  playSound('scare');
  state.flashlightOn = false;
  if (state.lives <= 0) {
    finishGame('sacrifice');
    return;
  }
  const scareDirection = new THREE.Vector3(Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  santo.position.set(state.position.x + scareDirection.x * 1.3, 0, state.position.z + scareDirection.z * 1.3);
  santo.rotation.y = Math.atan2(-scareDirection.x, -scareDirection.z);
  state.hidden = false;
  showDialog('SANTO', '<p>Her eyes catch the flashlight beam. A hand reaches through the dark.</p>', [], 'TOO LATE');
  $('#game').classList.add('scare');
  setTimeout(() => {
    santo.position.set(0, 0, -9);
    state.position.set(0, 1.65, 2);
    camera.position.copy(state.position);
    $('#game').classList.remove('scare');
    setObjective('Escape the medical bay and get back to the hallway.', '06 · THE MEDICAL BAY');
    showDialog('CAPTURED', '<p>Santo’s face fills the dark. Her whisper follows you into the silence.</p><p class="clue">“You were always going to come back.”</p><p>You wake in the locked medical bay. One life is gone. Find the release code: the year the school opened, then the number of lives you have left.</p>', [
      { label: 'SOLVE THE MEDBAY LOCK', primary: true, onClick: medbayPuzzle }
    ], `SANTO FOUND YOU · ${state.lives} LIVES REMAIN`);
    saveGame();
  }, 900);
}

function medbayPuzzle() {
  const body = `<p>The medical bay door has a four-digit lock. The old plaque reads <b>1986</b>. Enter its last two digits, then your remaining lives as two digits.</p><form id="answer-form" class="answer-row"><input id="puzzle-answer" autocomplete="off" aria-label="Medbay code" placeholder="MEDBAY CODE" maxlength="4"><button class="primary" type="submit">UNLOCK</button></form>`;
  showDialog('MEDBAY ESCAPE', body, [], 'LOCKED WARD');
  $('#answer-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if ($('#puzzle-answer').value.trim() === `86${String(state.lives).padStart(2, '0')}`) {
      showDialog('THE DOOR GIVES', '<p>You slip back into the corridor. Santo’s footsteps are moving away.</p>', [
        { label: 'RETURN TO THE SCHOOL', primary: true, onClick: () => { state.position.set(0, 1.65, 3); camera.position.copy(state.position); closeDialog(); saveGame(); } }
      ], 'MEDICAL BAY');
    } else {
      $('#puzzle-answer').value = '';
      showToast('The lock clicks. Try the plaque’s last two digits, then your lives.');
    }
  });
}

function finishGame(ending) {
  state.gameOver = true;
  state.active = false;
  document.exitPointerLock?.();
  const endings = {
    good: ['THE GOOD ENDING', 'The bell stops. Santo folds into the shadows as the school releases its hold. You find your girlfriend and run into the first grey light of morning.'],
    secret: ['THE TRUE ENDING', 'The records restore Santo’s name: a student who disappeared in 1931. You break the curse without erasing her. At dawn, the school is empty, and her portrait finally smiles.'],
    bad: ['THE BAD ENDING', 'You run. The underground doors seal behind you, and Santo takes the last voice left in the school. Your girlfriend’s name vanishes from every record.'],
    sacrifice: ['YOUR SOUL BELONGS TO SANTO.', 'GAME OVER. The school bell rings three times. Santo has found her next student.']
  };
  const [title, text] = endings[ending];
  showDialog(title, `<p>${text}</p>`, [
    { label: 'RESTART', primary: true, onClick: () => { localStorage.removeItem(saveKey); resetGame(); state.active = false; state.gameOver = false; $('#hud').classList.add('hidden'); closeDialog(false); $('#menu').classList.remove('hidden'); } },
    { label: 'MAIN MENU', onClick: () => { state.active = false; state.gameOver = false; $('#hud').classList.add('hidden'); closeDialog(false); $('#menu').classList.remove('hidden'); } }
  ], ending === 'sacrifice' ? 'THREE LIVES LOST' : 'ENDING');
}

let audio;
function playSound(kind) {
  if (!audio || state.volume === 0) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const frequencies = { step: 68, jump: 125, wrong: 95, unlock: 420, bell: 220, toss: 290, scare: 42 };
  osc.frequency.setValueAtTime(frequencies[kind] || 100, now);
  if (kind === 'scare') osc.frequency.exponentialRampToValueAtTime(26, now + .55);
  if (kind === 'unlock' || kind === 'bell') osc.frequency.exponentialRampToValueAtTime((frequencies[kind] || 100) * 1.45, now + .28);
  gain.gain.setValueAtTime((kind === 'step' ? .025 : .1) * state.volume, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + (kind === 'scare' ? .75 : .3));
  osc.connect(gain); gain.connect(audio.destination);
  osc.start(now); osc.stop(now + .8);
}

function resize() {
  const width = window.innerWidth, height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function tick(now) {
  const delta = Math.min((now - lastTime) / 1000, .04);
  lastTime = now;
  movePlayer(delta);
  updateFlashlight();
  updateEnemy(delta);
  lightFlicker += delta;
  if (lightFlicker > 1.2) {
    lightFlicker = 0;
    for (let i = 0; i < lights.length; i++) {
      if (i % 3 === 1 && Math.random() < .35) lights[i].intensity = Math.random() < .5 ? 0 : .5;
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

$('#new-game').addEventListener('click', () => {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  startFromMenu(false);
});
$('#continue-game').addEventListener('click', () => {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  startFromMenu(true);
});
$('#open-settings').addEventListener('click', () => {
  if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  state.active = false;
  openSettings();
});
$('#close-inventory').addEventListener('click', closeInventory);
document.querySelectorAll('.quick-items button').forEach((button) => {
  button.addEventListener('click', () => useItem(button.dataset.item));
});
document.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && state.active && !state.inDialog && !state.inInventory) { openPause(); return; }
  if (event.code === 'Tab' && state.active) { event.preventDefault(); toggleInventory(); return; }
  if (event.code === 'KeyF' && state.active && !state.inDialog) { useItem('Flashlight'); return; }
  if (['Digit1', 'Digit2', 'Digit3'].includes(event.code) && state.active && !state.inDialog) {
    useItem({ Digit1: 'Chips', Digit2: 'Water bottle', Digit3: 'Lockpicks' }[event.code]);
    return;
  }
  if (event.code === 'KeyE' && state.active && !state.inDialog && !state.inInventory) {
    const nearby = findNearby();
    if (nearby) nearby.action();
  }
  state.keys.add(event.code);
  if (event.code === 'Space' && state.active && !state.paused && state.position.y <= 1.66) {
    state.velocityY = 7.3;
    playSound('jump');
  }
});
document.addEventListener('keyup', (event) => state.keys.delete(event.code));
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas || state.inDialog || state.inInventory) return;
  state.yaw -= event.movementX * state.sensitivity;
  state.pitch -= event.movementY * state.sensitivity;
  state.pitch = Math.max(-1.45, Math.min(1.45, state.pitch));
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    pointerWasLocked = true;
  } else if (pointerWasLocked) {
    pointerWasLocked = false;
    if (state.active && !state.inDialog && !state.inInventory && !state.gameOver) openPause();
  }
});
window.addEventListener('resize', resize);

buildSchool();
resize();
updateHUD();
requestAnimationFrame(tick);
