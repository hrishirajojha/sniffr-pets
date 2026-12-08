# sniffr — Tinder, but for pets

## Original problem statement
Mobile-first web app where you swipe through pet dating profiles as your pet, get matches, and get a funny AI compatibility report you can share as a story card. Covers: landing, a pet profile builder (photo → die-cut sticker, traits, "looking for", AI bio + 3 prompts), a swipe deck (drag, stamps, flip), a tomato-red match screen, an AI report, 9:16 + 1:1 share cards, a public /pet/:id page with owner counters, a top-10 leaderboard, a "made with emergent" footer everywhere, and a toast after the 3rd match. Tactile, editorial, riso-paper design.

## User choices
- LLM: Claude Sonnet 5.5 (Emergent LLM key)
- Photo stickers: AI background removal (fal birefnet via Universal Key), falls back to an organic crop
- Seed pets: real stock photos (Unsplash)

## Architecture
- Backend: FastAPI (`server.py`, `services.py`, `seed_data.py`) + MongoDB (pets, swipes, matches, files). Emergent Object Storage holds uploads and cutouts.
- Frontend: React + framer-motion + html-to-image. Pages: Landing, Swipe, Create, Matches, Report, PetPage, Top.
- No login. Anonymous device id in localStorage. Owner device is never returned by the API.

## Implemented (2026-12-08)
- All core flows end-to-end (tested: backend 17/17, frontend ~88% before fixes)
- Fixes: the report is generated only once (atomic lock + client guard); background removal now times out at 35s and falls back to the crop; share card layout cleaned up

## Backlog
- P1: share-link text shows in lowercase (CSS); guest label differs ("you" vs "mystery guest"); swipe buttons sit below the fold on the public pet page; toast is clipped above the match overlay; score circle overlaps its label
- P1: upload as a background job (instant crop, cutout swaps in later)
- P2: delete/edit pet; StrictMode double deck fetch in dev; match privacy
