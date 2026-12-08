// Stadion Nusantara soccer: all tuning in one place.
// Pitch is a 960x600 canvas. Home (Garuda, red) attacks the right goal,
// away (Komodo, blue) attacks the left goal. Match length is 2 minutes.
// The pitch is long and broadcast-wide: 912 by 392 world units, about
// 2.3 to 1, so it reads as a proper football pitch on the Tele Broadcast
// camera instead of a short wedge. Centre stays at (480, 300).

export const VIEW = {
  width: 960,
  height: 600,
};

export const PITCH = {
  left: 24,
  top: 104,
  right: 936,
  bottom: 496,
  goalDepth: 26,
  goalMouthTop: 236,
  goalMouthBottom: 364,
  lineWidth: 3,
};

export const MATCH = {
  halfSeconds: 60,
  halves: 2,
  goalCelebrationSeconds: 2.6,
  replaySeconds: 3.0,
  playersPerTeam: 7,
};

export const BALL = {
  radius: 7,
  friction: 0.55,
  maxSpeed: 560,
  passSpeed: 380,
  shotSpeed: 540,
  shotRise: 210,
  dribbleSpeed: 240,
  minControlSpeed: 260,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 175,
  sprintSpeed: 252,
  accel: 1400,
  friction: 6.5,
  tackleRange: 26,
  tackleCooldown: 0.9,
  staminaMax: 100,
  sprintDrain: 30,
  staminaRegen: 18,
  controlRadius: 24,
};

// Formation spots, as fractions of the pitch (x across, y down) for a team
// attacking right. Away spots are mirrored by the world code.
export const FORMATION = [
  { role: 'goalkeeper', x: 0.05, y: 0.5 },
  { role: 'defender', x: 0.22, y: 0.22 },
  { role: 'defender', x: 0.22, y: 0.78 },
  { role: 'midfielder', x: 0.45, y: 0.32 },
  { role: 'midfielder', x: 0.45, y: 0.68 },
  { role: 'forward', x: 0.68, y: 0.35 },
  { role: 'forward', x: 0.68, y: 0.65 },
];

// Four original fictional clubs. No real club, player or commercial-game
// names anywhere: every name below is invented for this game.
export const TEAMS = [
  {
    id: 'garuda',
    name: 'GARUDA FC',
    short: 'GRD',
    shirt: '#d7263d',
    shorts: '#ffffff',
    socks: '#d7263d',
    keeperShirt: '#f2c200',
    attackDirection: 1,
  },
  {
    id: 'komodo',
    name: 'KOMODO FC',
    short: 'KMD',
    shirt: '#1d5fd6',
    shorts: '#0b2a5b',
    socks: '#1d5fd6',
    keeperShirt: '#ff7a1a',
    attackDirection: -1,
  },
  {
    id: 'merapi',
    name: 'MERAPI FC',
    short: 'MRP',
    shirt: '#e86a17',
    shorts: '#222222',
    socks: '#e86a17',
    keeperShirt: '#1faa59',
    attackDirection: -1,
  },
  {
    id: 'cendrawasih',
    name: 'CENDRAWASIH FC',
    short: 'CEN',
    shirt: '#0e9e6e',
    shorts: '#ffffff',
    socks: '#0e9e6e',
    keeperShirt: '#7b2fbe',
    attackDirection: 1,
  },
];

// Fictional player names (first + last) and shirt numbers, one per squad slot.
// Order matches FORMATION: goalkeeper, defender, defender, midfielder,
// midfielder, forward, forward.
export const SQUAD_NAMES = [
  ['Raka', 'Pratama'],
  ['Dimas', 'Saputra'],
  ['Budi', 'Wijaya'],
  ['Fajar', 'Nugraha'],
  ['Ahmad', 'Fauzi'],
  ['Dewa', 'Mahendra'],
  ['Rizky', 'Ramadhan'],
];

export const SQUAD_NUMBERS = [1, 4, 5, 8, 10, 9, 11];

export const COMMENTARY_LINES = {
  kickoff: ['We are underway at Stadion Nusantara!', 'The referee blows the whistle, and we are off!'],
  pass: ['Neat passing move down the flank.', 'Patient build-up from the back.', 'Quick one-two in midfield.'],
  shot: ['He shoots!', 'A fierce effort on goal!', 'He lets fly from distance!'],
  save: ['What a save by the keeper!', 'The goalkeeper gets down well to stop it!', 'Superb stop! The crowd roars.'],
  tackle: ['Strong challenge wins it back.', 'A crunching tackle in midfield!'],
  goal: ['GOAL! The crowd erupts!', 'He finds the net! What a finish!', 'GOAL! A moment to remember!'],
  halftime: ['The referee calls time on the first half.'],
  fulltime: ['Full time! What a match at Stadion Nusantara.'],
  nearMiss: ['Just inches wide!', 'So close! The ball flashes past the post.'],
};

export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pass: ['Space'],
  pause: ['KeyP'],
  restart: ['KeyR'],
  start: ['Enter'],
  mute: ['KeyM'],
};
