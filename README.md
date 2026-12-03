# EDS:web — Escape da Santo Web

A browser-based first-person school horror game. It uses procedural Three.js
geometry and stores basic progress in the browser's local storage; there is no
backend.

## Run

Serve this directory with any static web server or host it as a static site.
The Three.js module and display fonts are loaded from public CDNs, so the first
load requires an internet connection.

## Controls

- **WASD** move, **mouse** look, **Space** jump, **Shift** sprint, **Ctrl** crouch
- **E** interact, **F** flashlight, **Tab** inventory, **Esc** pause
- **1 / 2 / 3** use chips, water, or lockpicks

Solve each room's main clue to unlock the next. Each of the nine rooms also
contains two optional puzzles. Search unlocked rooms for records, use desks to
hide, and keep the flashlight off when Santo is nearby. The lockpick option is
a three-pin timing challenge. Captures cost a life and send the player to the
medical-bay code puzzle.

The project is static: `index.html`, `style.css`, and `game.js` contain the full
game and require no build step.
