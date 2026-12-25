# Gladiatores

A first-person gladiator game in a full-scale model of the Colosseum as it stood in about AD 95. It runs in the browser, on three.js with WebGPU (WebGL 2 as a fallback). Historical accuracy comes first, and every guess is marked as one.

    npm start        http://localhost:5173 (needs only Node)
    npm ci --ignore-scripts && npm run dev    local playtest on port 5210
    npm run ready    publish the next playtest for manual refresh
    npm run pack     makes dist/, the page as it is published

- [Studio](docs/STUDIO.md) for movement comparisons, character inspection and combat input replay
- How it is built: NOTES.md, and docs/ for each part
- How to change it: CONTRIBUTING.md
- [Current developer handoff and working files](docs/handoff/) cover locomotion, the entrance sequence and character models.
- How to take it over, update the page, and what is still wrong: docs/HANDOVER.md
- Whose work is in it: CREDITS.md. Third-party material keeps its own licence. No licence has been chosen for the project's own code.
