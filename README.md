# Garuda Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/21xthSerenade/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/21xthSerenade/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Built for the make.fun bounty: Make the best soccer game — https://make.fun/bounty/best-soccer-game-20261207-1600

A 2D football game for the make.fun best soccer game bounty,
built from scratch in one session. A console-style broadcast presentation
on a Tele Broadcast camera angle: pick a team, play two 60-second halves
at Stadion Nusantara, and win under the lights. The pitch fills the
frame edge to edge, the players are small stylised people who run,
and the goals stand out with white posts and net mesh.

## How to play

Open `game/index.html` in a desktop browser (serve `game/` with any
static server; the game makes no network requests).

1. **Select your teams** — click one of the four original clubs for your
   team and one for your opponent, then press KICK OFF (or Enter).
2. **Play** — you control the nearest outfield player (white ring).
   - Move: WASD or Arrow Keys
   - Shoot: click toward the cursor (shots rise)
   - Pass: Space (passes to the best teammate in that direction)
   - Sprint: Shift (drains stamina; the bar under your player shows it)
   - Pause: P — Restart: R — Mute: M

Goals trigger a celebration (confetti, crowd roar, screen shake, GOOOL!
banner with the scorer's name and number) followed by a short replay
with a REPLAY bug. Half-time swaps ends and shows match stats; full
time shows the final score, stats and the winner.

## The four clubs

All teams, players and names are original and fictional. No real club,
player or commercial-game name, logo or asset appears anywhere.

| Club | Short | Kit |
| --- | --- | --- |
| Garuda FC | GRD | Red / white |
| Komodo FC | KMD | Blue / dark blue |
| Merapi FC | MRP | Orange / black |
| Cendrawasih FC | CEN | Green / white |

Each squad has eleven players in a 4-3-3 (goalkeeper, four defenders,
three midfielders, three forwards) with fictional names and shirt
numbers shown on their kits.

## Presentation

- TV scoreboard bug in the corner: team names, score, clock, half
- Commentary ticker along the bottom of the screen
- Animated crowd in the stands that jumps when a goal goes in
- Goal replay, half-time and full-time screens with match stats
  (shots, saves, tackles, possession)

## The match engine

- Ball physics: friction, post bounces, shot rise, goal detection,
  kickoff resets after goals, throw-in style restarts out of play
- AI: teammates hold formation shifted toward the ball and offer
  passing lanes; opponents press and tackle; goalkeepers track the
  ball, dive and save
- Deterministic seeded random numbers, so a match can be replayed
  exactly (see `tools/test-logic.mjs` outside the repository)

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Page and canvas |
| `game/src/config.js` | Tuning: pitch, ball, players, teams, keys |
| `game/src/random.js` | Seeded RNG and small math helpers |
| `game/src/input.js` | Keyboard and mouse input |
| `game/src/world.js` | Match engine: physics, teams, AI, halves, replays |
| `game/src/render.js` | Presentation: broadcast camera, full-bleed pitch, humanoid players, goals, crowd, TV bug, ticker, screens |
| `game/src/main.js` | Game loop, screens and wiring |
| `game/src/sound.js` | Tiny synthesized WebAudio effects |
| `game/src/shots.js` | Screenshot staging and demo autopilot |
| `main.ts` | Hand-in program: copies `game/` and `screenshots/`, writes `dossier.json` |

## Tests

From the entry directory (outside this repository):

- `node tools/test-logic.mjs` — 11 deterministic logic tests (squads,
  formation, physics, goals, timer, kickoff, AI, passing, shooting)
- `node tools/shots.mjs` — takes the 4 screenshots with Playwright,
  checks 0 console/page errors and a live play-test
  (kick off, ball moves, pause, resume)

## License

MIT. See `LICENSE`.

## Bounty

Built for the make.fun bounty "Make the best soccer game":
https://make.fun/bounty/best-soccer-game-20261207-1600
