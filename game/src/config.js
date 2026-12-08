// Stadion Nusantara soccer: all tuning in one place.
// Pitch is a 960x600 canvas. Home (Garuda, red) attacks the right goal,
// away (Komodo, blue) attacks the left goal. Match length is 2 minutes.
// The pitch is long and broadcast-wide: 1000 by 408 world units, about
// 2.4 to 1, so it reads as a proper football pitch on the Tele Broadcast
// camera instead of a short wedge. Centre stays at (480, 300). The pitch
// is wider than the canvas on purpose: the broadcast camera compresses
// it back to full-bleed, which gives 22 players room to play.

export const VIEW = {
  width: 960,
  height: 600,
};

export const PITCH = {
  left: -20,
  top: 96,
  right: 980,
  bottom: 504,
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
  playersPerTeam: 11,
};

// Difficulty tiers: only the opponent (away) AI changes, so each tier
// feels genuinely different for the human player. Amateur opponents are
// slower and shoot wild; Legend opponents are faster, sharper and their
// keeper reacts quicker. The human side and its AI teammates stay at
// the Pro baseline on every tier.
export const DIFFICULTY = {
  // placement: how far from the goal centre toward the post the AI aims.
  // Good tiers pick their spot (hard to save); weak tiers shoot
  // straight at the keeper (easy to save) and spray more.
  amateur: { label: 'AMATEUR', aiSpeed: 0.82, aiAimError: 1.7, gkSpeed: 0.8, placement: 0.35 },
  pro: { label: 'PRO', aiSpeed: 1.0, aiAimError: 1.0, gkSpeed: 1.0, placement: 0.7 },
  legend: { label: 'LEGEND', aiSpeed: 1.18, aiAimError: 0.65, gkSpeed: 1.2, placement: 0.9 },
};

export const DIFFICULTY_ORDER = ['amateur', 'pro', 'legend'];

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
// A full real 4-3-3: one goalkeeper, four defenders, three midfielders,
// three forwards. The back four spread across the whole width, the
// midfield three hold the middle, and the front three stretch the play.
export const FORMATION = [
  { role: 'goalkeeper', x: 0.04, y: 0.5 },
  { role: 'defender', x: 0.18, y: 0.14 },
  { role: 'defender', x: 0.18, y: 0.38 },
  { role: 'defender', x: 0.18, y: 0.62 },
  { role: 'defender', x: 0.18, y: 0.86 },
  { role: 'midfielder', x: 0.40, y: 0.22 },
  { role: 'midfielder', x: 0.42, y: 0.5 },
  { role: 'midfielder', x: 0.40, y: 0.78 },
  { role: 'forward', x: 0.66, y: 0.24 },
  { role: 'forward', x: 0.70, y: 0.5 },
  { role: 'forward', x: 0.66, y: 0.76 },
];

// Four original fictional clubs. No real club, player or commercial-game
// names anywhere: every name below is invented for this game.
// stats are out of 100 and genuinely change how the team plays:
// attack scales shot speed, defense shortens tackle recovery, speed
// scales how fast the players move.
export const TEAMS = [
  {
    id: 'garuda',
    name: 'GARUDA FC',
    short: 'GRD',
    shirt: '#d7263d',
    shorts: '#ffffff',
    socks: '#d7263d',
    keeperShirt: '#f2c200',
    pattern: 'stripes',
    patternColor: '#ffffff',
    captain: 6,
    attackDirection: 1,
    stats: { attack: 82, defense: 76, speed: 84 },
  },
  {
    id: 'komodo',
    name: 'KOMODO FC',
    short: 'KMD',
    shirt: '#1d5fd6',
    shorts: '#0b2a5b',
    socks: '#1d5fd6',
    keeperShirt: '#ff7a1a',
    pattern: 'hoops',
    patternColor: '#0b2a5b',
    captain: 6,
    attackDirection: -1,
    stats: { attack: 78, defense: 84, speed: 74 },
  },
  {
    id: 'merapi',
    name: 'MERAPI FC',
    short: 'MRP',
    shirt: '#e86a17',
    shorts: '#222222',
    socks: '#e86a17',
    keeperShirt: '#1faa59',
    pattern: 'sash',
    patternColor: '#222222',
    captain: 6,
    attackDirection: -1,
    stats: { attack: 88, defense: 68, speed: 80 },
  },
  {
    id: 'cendrawasih',
    name: 'CENDRAWASIH FC',
    short: 'CEN',
    shirt: '#0e9e6e',
    shorts: '#ffffff',
    socks: '#0e9e6e',
    keeperShirt: '#7b2fbe',
    pattern: 'band',
    patternColor: '#ffffff',
    captain: 6,
    attackDirection: 1,
    stats: { attack: 74, defense: 80, speed: 90 },
  },
];

// Fictional player names (first + last) and shirt numbers, one per squad slot.
// Order matches FORMATION: goalkeeper, four defenders, three midfielders,
// three forwards. Numbers follow the classic 1-11: keeper 1, backs 2-5,
// midfield 6, 8, 10, forwards 7, 9, 11.
// Every club has its own squad: two clubs must never field the same
// players, or the lineups read as a copy-paste on the title screen.
export const TEAM_SQUADS = {
  garuda: [
    ['Raka', 'Pratama'],
    ['Andi', 'Kusuma'],
    ['Yoga', 'Santoso'],
    ['Dimas', 'Saputra'],
    ['Budi', 'Wijaya'],
    ['Eko', 'Wibowo'],
    ['Fajar', 'Nugraha'],
    ['Ahmad', 'Fauzi'],
    ['Putra', 'Hidayat'],
    ['Dewa', 'Mahendra'],
    ['Rizky', 'Ramadhan'],
  ],
  komodo: [
    ['Agus', 'Firmansyah'],
    ['Bambang', 'Riyanto'],
    ['Chandra', 'Kirana'],
    ['Dedi', 'Supriadi'],
    ['Fajar', 'Prasetyo'],
    ['Hendra', 'Gunawan'],
    ['Irfan', 'Hakim'],
    ['Joko', 'Susilo'],
    ['Komang', 'Wirawan'],
    ['Made', 'Suardana'],
    ['Nugroho', 'Saputro'],
  ],
  merapi: [
    ['Bagas', 'Prakoso'],
    ['Candra', 'Wijaya'],
    ['Denny', 'Lesmana'],
    ['Faisal', 'Rahman'],
    ['Galih', 'Permana'],
    ['Hadi', 'Santoso'],
    ['Ilham', 'Fauzan'],
    ['Johan', 'Setiawan'],
    ['Kurniawan', 'Adi'],
    ['Lukman', 'Nulhakim'],
    ['Mahesa', 'Putra'],
  ],
  cendrawasih: [
    ['Abel', 'Wenda'],
    ['Benyamin', 'Kogoya'],
    ['Daud', 'Tabuni'],
    ['Elia', 'Yoman'],
    ['Frans', 'Wanimbo'],
    ['Gabriel', 'Suebu'],
    ['Hengky', 'Mandowen'],
    ['Imanuel', 'Rumbrar'],
    ['Karel', 'Wanggai'],
    ['Marthen', 'Rumbewas'],
    ['Yulianus', 'Pahabol'],
  ],
};

// The Garuda list keeps its old name so older imports still work.
export const SQUAD_NAMES = TEAM_SQUADS.garuda;

export const SQUAD_NUMBERS = [1, 2, 3, 4, 5, 6, 8, 10, 7, 9, 11];

// Bench players who come on at half-time for the two most tired
// outfield players on each side. Fresh legs, fresh names, fresh stamina.
// Each club has its own bench, for the same reason as the squads.
export const TEAM_BENCH = {
  garuda: [
    ['Bima', 'Aditya'],
    ['Gilang', 'Prasetyo'],
    ['Arif', 'Setiawan'],
  ],
  komodo: [
    ['Dedi', 'Kurniawan'],
    ['Fajar', 'Nugroho'],
    ['Hendra', 'Saputra'],
  ],
  merapi: [
    ['Galih', 'Ramadhan'],
    ['Ilham', 'Saputra'],
    ['Johan', 'Prasetyo'],
  ],
  cendrawasih: [
    ['Daud', 'Mandowen'],
    ['Elia', 'Wanggai'],
    ['Frans', 'Rumbrar'],
  ],
};

export const BENCH_NAMES = TEAM_BENCH.garuda;

export const BENCH_NUMBERS = [12, 13, 14];

export const COMMENTARY_LINES = {
  kickoff: ['We are underway at Stadion Nusantara!', 'The referee blows the whistle, and we are off!', 'And we are live from Stadion Nusantara!'],
  pass: ['Neat passing move down the flank.', 'Patient build-up from the back.', 'Quick one-two in midfield.', 'They are stroking it around nicely now.', 'A clever ball splits the defence.'],
  shot: ['He shoots!', 'A fierce effort on goal!', 'He lets fly from distance!', 'What a strike! The keeper is beaten... or is he?', 'He pulls the trigger!'],
  save: ['What a save by the keeper!', 'The goalkeeper gets down well to stop it!', 'Superb stop! The crowd roars.', 'The keeper flies across his goal to keep it out!', 'Denied! Brilliant goalkeeping.'],
  tackle: ['Strong challenge wins it back.', 'A crunching tackle in midfield!', 'He nicks it away cleanly.', 'Perfectly timed slide tackle!'],
  goal: ['GOAL! The crowd erupts!', 'He finds the net! What a finish!', 'GOAL! A moment to remember!', 'GOOOAL! Stadion Nusantara is on its feet!', 'Clinical! Right in the corner!'],
  halftime: ['The referee calls time on the first half.'],
  fulltime: ['Full time! What a match at Stadion Nusantara.'],
  nearMiss: ['Just inches wide!', 'So close! The ball flashes past the post.', 'Off the woodwork! Agonising!'],
  corner: ['Corner! Whipped into the box.', 'A corner to come. The big men pile forward.', 'Inswinging corner, danger here!'],
  freekick: ['Free kick! A chance to load the box.', 'The referee blows for the foul. Free kick given.', 'A free kick in a dangerous spot.'],
  goalkick: ['Goal kick. The keeper takes his time.', 'Back to the goalkeeper for the restart.'],
  sub: ['Fresh legs at half-time, two changes made.', 'The manager rings the changes at the break.', 'New faces on for the second half.'],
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
  diff1: ['Digit1'],
  diff2: ['Digit2'],
  diff3: ['Digit3'],
};
