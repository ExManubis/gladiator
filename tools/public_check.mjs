// This repository can be read by everyone. Stops files that must not be in it: keys, .env files, private links and paths, very large files.
// node tools/public_check.mjs            the files as they are now
// node tools/public_check.mjs A..B       also the messages and added lines of these commits
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, statSync } from 'node:fs';
const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 30 }).toString('latin1'), range = process.argv[2], bad = [], MOST = 24e6;
const NEVER = [[/gh[pousr]_[A-Za-z0-9]{20}|github_pat_\w{20}|\bsk-[\w-]{20}|AKIA[0-9A-Z]{16}|AIza[\w-]{30}|xox[baprs]-\w|\bhf_[A-Za-z0-9]{25}|BEGIN [A-Z ]*PRIVATE KEY/, 'a key'],
  [/claude\.ai\/(code|artifact|chat|project)|\bsession_01\w{10}|\bc(msg|han|se)_01\w{10}/, 'a private link'], [/\/mnt\/project-files|\/Users\/[a-z]/, 'a private path'], [/\bthe (user|owner)('s words| said| asked| wants)|\bowner's (words|Mac)|\buser's (verdict|words)/i, 'words of a person']];
const look = (text, where) => { for (const [r, what] of NEVER) { const m = text.match(r); if (m) bad.push(`${where}: ${what}`); } }, self = 'tools/public_check.mjs', secret = (f) => /(^|\/)\.env($|\.)/.test(f);
for (const f of git('ls-files', '-z').split('\0')) { if (!f || !existsSync(f)) continue; if (secret(f)) { bad.push(`${f}: .env files never belong here`); continue; } if (statSync(f).size > MOST) bad.push(`${f}: larger than ${MOST / 1e6} MB`); if (f === self || /^vendor\/|\.(jpg|png|webp|mp3|bin|z|bvh)$/.test(f)) continue; look(readFileSync(f, 'latin1'), f); }
if (range) { for (const c of git('log', '--format=%H', range).split('\n').filter(Boolean)) { look(git('log', '-1', '--format=%B', c), `message of ${c.slice(0, 8)}`); look(git('show', '--format=', '--no-color', c, '--', '.', `:!${self}`, ':!vendor', ':!*.bvh', ':!:(glob)**/.env*').split('\n').filter((l) => l[0] === '+').join('\n'), `commit ${c.slice(0, 8)}`); }
  if (git('rev-list', '--max-parents=0', range).trim()) bad.push(`${range} brings a second history with it. Bring only your own changes: CONTRIBUTING.md`); }
for (const b of new Set(bad)) console.log('BAD', b); if (!bad.length) console.log('nothing private found'); process.exitCode = bad.length ? 1 : 0;
