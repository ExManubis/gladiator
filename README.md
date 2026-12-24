# Gladiatores

A first-person gladiator game in a full-scale model of the Colosseum as it stood in about AD 95. It runs in the browser, on three.js with WebGPU (WebGL 2 as a fallback). Historical accuracy comes first, and every guess is marked as one.

    npm start        http://localhost:5173 (needs only Node)
    npm ci --ignore-scripts && npm run dev    checked local playtest on port 5210
    npm run ready    check and publish the next playtest for manual refresh
    npm test         quick module and entry page check
    npm run test:release    gameplay, packaging and public-file checks
    npm run pack     makes dist/, the page as it is published

- [Studio](docs/STUDIO.md) for movement comparisons, character inspection, combat input replay and release checks
- How it is built: NOTES.md, and docs/ for each part
- How to change it: CONTRIBUTING.md
- How to take it over, update the page, and what is still wrong: docs/HANDOVER.md
- Whose work is in it: CREDITS.md. Third-party material keeps its own licence. No licence has been chosen for the project's own code.
