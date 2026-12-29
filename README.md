# FAMILY — عائلة

Arabic mobile-first online social mystery game.

## First playable release
- Create a room and invite friends with a six-character code.
- Join from another device using the room code.
- Dynamic family relationships and NPC family members for small groups.
- Private role and secret cards delivered to each connected player.
- Live room updates, family roster, story feed, chat, actions and accusation voting.
- Responsive Arabic RTL interface and installable PWA shell.

## Run locally
```bash
npm install
npm start
```
Open `http://localhost:10000`.

## Render deployment
- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/health`

## Current scope
This is the first online playable foundation. Room state is held in server memory and is cleared when the service restarts. The referee currently uses authored story beats and deterministic game rules; it is not yet connected to a generative-AI API. Persistent accounts, durable room storage, moderation, richer NPC dialogue and production-grade anti-cheat are planned next.