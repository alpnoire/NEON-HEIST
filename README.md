# NEON HEIST

**Metro Assault & Escape** is a cyberpunk-inspired 3D browser shooter built with **Three.js** and **Vite**. Fight through a neon-lit metro environment, survive enemy waves, take down the boss, disable the laser security systems, and escape through the vault portal.

## Offline distribution

NEON HEIST includes two local distribution options:

### Universal offline file

- Run `npm run portable` to generate `release/NEON-HEIST-Offline.html`.
- This is a single self-contained HTML file with the game engine, styles, and code embedded.
- Send the HTML file directly or use `NEON-HEIST-Portable.zip`. The recipient extracts the ZIP and opens the HTML file in a modern browser.
- Designed for desktop/laptop browsers with WebGL, keyboard, and mouse. Phone/tablet touch controls are not included yet.
- No server, Node.js, installer, or internet connection is needed to play.

### Windows one-click launcher

- Double-click the **NEON HEIST** shortcut on the Windows Desktop or find it in the Start Menu.
- You can also double-click `Launch NEON HEIST.vbs` in this project folder.
- To rebuild after changing the game source, run `npm run build` once. The desktop shortcut then opens the refreshed build.
- This launcher uses the installed Chrome or Edge engine and a local-only server.
- Game scores and browser preferences are kept in a dedicated local app profile.

## Features

- Third-person 3D shooter gameplay in a procedurally generated maze-like metro environment.
- Multiple enemy types, including runners, drones, brutes, and a boss encounter.
- Combat with mouse aiming, shooting, and aim-down-sights support.
- Special abilities: **EMP Nova** to disrupt enemies and **Kinetic Aegis** for temporary protection.
- Sprinting, health, mana, cooldowns, score, and kill tracking.
- Laser security gates, timed tripwire traps, and shootable cutoff controls that secure the escape route.
- A smoother shoulder camera with eased aim-down-sights transitions and controlled recoil.
- A pause/resume menu that freezes the mission clock and automatically pauses when the game window loses focus.
- Dynamic audio that shifts between ambient, combat, and boss moods, with a layered synthesized plasma-rifle firing effect.
- Difficulty progression and a local top-10 leaderboard.

## Gameplay Gallery

### Subway Warden boss encounter

![Subway Warden boss encounter](public/Screenshot/gameplay-boss.png)

### Kinetic Aegis

![Kinetic Aegis shield ability](public/Screenshot/kinetic-aegis.png)

### Drone combat

![Drone combat encounter](public/Screenshot/drone-combat.png)

### EMP Nova

![EMP Nova ability](public/Screenshot/emp-nova.png)
## Gameplay Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Look / aim |
| Left Click | Shoot |
| Right Click | Aim down sights |
| `Shift` | Sprint |
| `Q` | EMP Nova |
| `E` | Kinetic Aegis |
| `Esc` | Pause / resume mission |

## Getting Started

### Requirements

- [Node.js](https://nodejs.org/) (npm included)
- A modern desktop browser with WebGL support

### Run locally

```bash
git clone https://github.com/alpnoire/NEON-HEIST.git
cd NEON-HEIST
npm install
npm run dev
```

Open the local URL printed by Vite in your browser.

### Production build

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Leaderboard Note

The current leaderboard is stored in the browser using `localStorage`. Scores are therefore local to the browser and device where the game is played. It is not yet a shared online leaderboard across multiple devices.

## Tech Stack

- JavaScript (ES modules)
- [Three.js](https://threejs.org/) for 3D rendering
- [Vite](https://vite.dev/) for development and production builds
- Web Audio API for synthesized music and sound effects
- HTML and CSS for the game interface

## Project Structure

```text
neon-heist/
├── public/
├── src/
│   ├── assets/
│   ├── audio.js
│   ├── main.js
│   └── style.css
├── index.html
├── package.json
├── package-lock.json
└── vite.config.js
```

## Project Status

Playable prototype. Gameplay, visuals, audio, and features are actively being refined.

## Author

**Arslan Siddique**  
GitHub: [@alpnoire](https://github.com/alpnoire)

---

*Built with Three.js, JavaScript, and a love for neon-lit action games.*
