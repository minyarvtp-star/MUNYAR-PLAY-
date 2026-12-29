# FAMILY — عائلة

A polished Arabic RTL, mobile-first online social mystery game.

## Game features
- Private rooms with six-character invite codes and real-time multiplayer updates.
- Family relationships and automatic computer-controlled relatives when a room is small.
- Secret roles: one deceiver, secret holders and loyal family members.
- Four story scenarios with clues, objectives and progressive story beats.
- Live family chat, player actions, accusation voting and a referee-led result.
- Owner-controlled new rounds, room ownership handoff when the host disconnects.
- Responsive cinematic interface and installable PWA shell.
- Basic HTTP security headers, input normalization, event throttling and room cleanup.
- GitHub Actions checks for syntax and smoke tests.

## Run locally
```bash
npm install
npm run check
npm test
npm start
```
Open `http://localhost:10000`.

## Render
The existing Render web service is configured for:
- Runtime: Node
- Build: `npm install`
- Start: `npm start`
- Health check: `/api/health`
- Region: Frankfurt

Every commit to `main` triggers an automatic deployment.

## Important production limitations
- Live room state is currently held in process memory. Rooms and game progress are lost when the service restarts or scales to multiple instances. A managed PostgreSQL/Supabase persistence layer and shared realtime adapter are the next production requirement.
- Computer-controlled relatives currently use authored dialogue and game rules; they are not generative-AI agents. A private AI provider key and server-side integration are required for dynamic AI narration.
- The current release uses guest names, not verified permanent accounts. Moderation, abuse reporting, reconnect tokens, persistent profiles, and full load/security testing remain on the production hardening roadmap.
- No API keys or secrets belong in GitHub. Configure them as Render environment variables.

## Project structure
```
server.js
public/
  index.html
  manifest.webmanifest
  sw.js
  icon.svg
test/
  smoke.test.js
.github/workflows/ci.yml
```
