# sniffr — PRD

## Original problem statement (latest)
"sniffr": Tinder for pets, mobile-first. Pet owners make a dating profile for their pet, swipe without logging in, match, CHAT with the other pet's owner, and get a funny AI compatibility report to share as a story card. Spec covers: landing, profile creation (AI sticker cutout with a rounded-crop fallback, owner first name, traits, "looking for", AI bio + 3 prompts), a dating-card swipe screen (filter / wordmark / chat header), mutual matching (demo pets ~1/3), match screen, owner chat (realtime, typing, receipts, photos, reactions, "speak as my pet", icebreakers incl. "let the pets flirt", first-date card, demo-pet AI owners, sign-in on first chat, safety), report, share card, fans page, leaderboard, editorial riso design, "made with emergent" credit and a toast after the 3rd match.
User choices: Claude Sonnet 5.5; AI cutout (rounded sticker shows instantly, cutout swaps in later with a peel animation, 60s cap, retry option); real stock photos; India pack filter (auto for India timezone or ?pack=india, extensible registry); a bad-word list filter; admin at /admin for tharini@emergent.sh with reports/blocks/actions/auto-hide/daily digest; OG previews; ?demo=1 creator mode; analytics; pet photo check; limits (3 pets, 60 msgs/hr, 30 AI helpers/day); a11y.

## Architecture
- Backend FastAPI: server.py (pets, uploads, deck, swipes/matching, report, leaderboard), chat.py (identity link, inbox, conversations, websocket hub, safety, demo replies), admin.py (admin, events, cron digest, OG/share, demo setup), core.py (db, Clerk member/roles, quotas, profanity), services.py (storage, fal birefnet, Claude, vision pet check, WebP, OG rendering), packs.py, clerk_auth.py, emailer.py (Emergent Resend). Cron: .emergent/crons.yml runs the daily digest at 9am IST.
- Identity: anonymous device id; on sign-in, /me/link maps the Clerk user to a canonical owner id (merges the device's data).
- Frontend React: lazy-loaded pages; lib/api.js, session.js (SessionSync, badge), rt.js (websocket with a polling fallback).

## Implemented
- 2026-12-08 v1: core swipe/match/report/share/fans/leaderboard
- 2026-12-08 v2: instant stickers, Bhalu mode, pickup lines, polish
- 2026-12-08 v3: owner chat, Clerk auth, admin, India pack, demo mode, OG previews, analytics, pet photo check, limits, redesign tokens. Tested: backend 16/16, frontend flows pass.

- 2026-12-08 v4 "cozy & bouncy" redesign: milk background with drifting pastel blobs, Fredoka/Nunito/Gaegu, squishy ledge buttons, soft white cards, stickers on pastel blobs, paw-trails intro (sounds on, toggle, once per session, ?intro=1), new landing, 5-step create flow, pill stamps, coral match screen, heart liquid score, pastel share cards, restyled chat/inbox. Frontend tests pass.

## Backlog
- P0: desktop website version (homepage, 3-pane /app, tablet drawer, desktop pet page, admin table), requested 2026-12-08, not started
- P1: retry cutout does not refresh the pet page; demo setup can create two demo pets at once; a second fast message can get two demo replies; react/seen still allowed in closed chats; message text is shown lowercased by CSS
- P1 (redesign leftovers): reduced-motion still pulses the intro hint/hearts; intro wordmark lacks the paw i-dot until the glide; some tap targets <44px (report/share close, icebreaker chips, guest badge, footer link)
- P2: Escape closes sheets; "1 matches" grammar; possessive "waffles's"; shadcn Select in admin; badge endpoint without auth


## 2026-12-08 Full-width desktop/tablet
- Phone frame removed; Frame full-width with DesktopNav (md+), content column 720px
- /swipe: <768 mobile, 768-1023 deck + right chat drawer, >=1024 three panes (250/1fr/320, xl 300/1fr/400), keyboard shortcuts
- Thread/Inbox embeddable (embedId/onClose, embedded/onOpen)
- Landing desktop: 1280 container, 2-col hero, 4-col how-it-works
- Backlog: dim backdrops (css-var opacity), share modal fit at 900px height, desktop public pet page/admin table layouts

## 2026-12-08 Pet theme, dark mode, Phase 1 location
- Desktop sidebar/right pane deduped; guest sign-in only as modal; NearYou panel (top pets, real OSM parks, sleeping-pet empty state)
- Light "Sunny Dog Park" / dark "Night Walk" themes (lib/theme.js, ThemeToggle), species scenes + doodle wallpaper (Scene.jsx), cat peek, tail wag, click paws, bone ID tag, trait icons, paw spinner/dividers
- Seed pets get AI cutouts via startup backfill (server.py seed_cutouts)
- Phase 1 location: /api/locate (gps/typed/ip, rounded 2dp), geo deck sort + buckets + radius/species/looking filters, /api/map fuzzy bubbles, /api/places, show_distance setting, playdate planner (playdate-spots, playdate cards)
- Overpass public mirrors are slow from preview; endpoints return pending after 35s and keep caching in background
- NEXT: Phase 2 world globe + ratings + country seed pets + send-a-paw (in-app + email); Phase 3 Gluten font + "Sniffr Display" paw e + /font-test

## 2026-12-08 Phase 1 fixes
- Shared Modal/useDialogFocus (Esc topmost only, focus trap/restore, drag-handle close, blur backdrop, coral focus rings) used by Sheet, SignInModal, LocationCard, drawer, MatchScreen, ShareCard
- LocationCard resets on reopen, GPS button first, blocked-location note + focused input
- Area names: Nominatim priority neighbourhood→suburb→city_district→city→state, admin-style names filtered, fallback client hint/city/"near you"
- Cafés widen 3→5→10 km + pet spots; layer hidden if <2; failed café lookups cached only ~10 min
- Seeded fixed star field; India pack auto on/off with manual override (sniffr_pack_auto)
- Tests: backend/tests/test_phase1_fixes.py (+ test_phase1_cafes.py by tester); stale suites removed
- Known: public Overpass mirrors unreliable from preview; map doesn't re-ask when /places is pending

## Phase 2 – Explore the Globe (Dec 2026)
- /world: react-globe.gl globe (Natural Earth 110m), pins, hover tooltip, keyboard (arrows/Enter/Esc), pause on hidden tab
- Country panel/sheet with 1–5 paw ratings, send-a-paw (in-app + best-effort email), empty state
- Cutest country leaderboard (min 20 ratings), pet of the week, 9:16 / 1:1 share cards
- backend/world.py: 8 countries × 9–10 demo pets, one rating per pet per device, 200/day, guest weight 0.4, no matches abroad
- Iteration 10 tested; fixed: desktop nav on /world, overlapping Europe pins, empty cutout sticker (cutouts now validated)
- Open: skipped-pets end copy + disabled paws for rated pets, share snapshot not rotated to country, pet-of-week no zoom, oversized focus ring, grey ocean shading, mobile render cost, flaky cafes test loop, 'or True' no-op test, pick() timeout not cleared
- Next phase: Sniffr Display font (Gluten + paw counter in 'e')

## Map + navigation fixes (Dec 2026)
- Map is its own view (/swipe?view=map) with list/map toggle; Leaflet isolated (.map-shell); markercluster pet clusters; wheel zoom after click; Esc closes popups; parks loader top-centre
- z scale: map 0 · page 10 · nav 50 · modals 100 (portaled to body) · toasts 200
- Persistent nav: desktop top bar ≥1024 (wordmark, near you/world/matches/my pet, theme, sign-in/UserButton); bottom tab bar <1024
- BackButton/useBack (history or '/'); URLs: /world?country=XX, /world?share=XX, /match/:id?share=1
- Globe country-pin clustering by zoom; cutouts validated (empty ones rejected); /api/files retries 5xx, small cache, 502 on failure
- Open minor: theme toggle missing on some mobile pages, map narrow on wide desktop, area name truncation at 390, globe cluster can touch subtitle, flaky cafes/upload tests under xdist

## Phase 2 review fixes (Dec 2026)
- Rated pets locked ("you gave N paws"), end state with try-another-country / see-leaderboard
- Share card globe from off-screen SnapGlobe centred + coral; pet-of-week spins then opens on that pet (?pet=)
- flyTo cancellable camera (last click wins); stale panel loads ignored
- Focus outline hugs elements; /world fits viewport (ResizeObserver)
- Light ocean shader #BFDDF5→#A9CFEE; mobile: no AA, curvature 12, DPR≤1.5, render budget (full while moving, 30fps autorotate, 2fps static)
- Tests: café test fully mocked, exact world asserts, TEST* rating cleanup at session end, ai_usage reset; 94/94
- Open: pet_of_week tie-break, float drift on revert, SnapGlobe mount delays share modal, wheel listener cleanup, rate timeout not cleared

## Open-items round (Dec 2026)
- Mobile/tablet theme toggle fixed top-right on every Frame page (Frame toggle prop; Landing keeps its own)
- Map view fills centre pane at >=1440; list/map toggle icon-only below sm
- AreaName pill truncates; tap shows full name popover (2 lines) when truncated
- /world title moved out of globe box (24px gap)
- Tests: upload tests in-process mocked (tests/test_upload_mocked.py); suite 96/96 x3

## Final polish (Dec 2026)
- Tablet drawer header carries theme toggle (body[data-drawer-open] hides fixed one); AreaName bubble closes on outside/Esc
- /world theme switch: one ShaderMaterial + atmosphere uniform updates, no rebuild
- Test run ids (SNIFFR_TEST_RUN) + remove_ratings/recompute_pets; world.recompute_ratings from seed_base + ratings at startup
- Deterministic pet_of_week + leaderboard ties (raw avg, ratings, cc); averages 1 decimal (fmt1)
- Share snapshot prerendered on panel open; PawTrail "framing the globe…"; SnapGlobe mounts after paint
- Unmount cleanup: globe wheel/flight, intro exit timer, panel timers; adaptive idle render gap = 4x frame cost
- Open: StrictMode double globe instance rAF leak in dev; /world clicks slow on software GPU; rate still $inc; long country names wrap on 9:16 card

## Pre-publish fixes (Dec 2026)
- lib/loops.js registry (window.__sniffrLoops); globe loops stopped on unmount/hidden, renderer disposed + context lost; verified 0 loops in prod build after 5 visits
- Share title FitTitle (24px→70%, 2 lines) + SHORT names (UK/USA); globe fixed size
- /world/rate atomic find_one_and_update $inc; nightly cron ratings-recompute 03:30 UTC (/api/cron/ratings) with self-verifying recompute passes
- NOT_TEST filter (case-insensitive ^\s*test_) on deck, map, leaderboard, world queries; Alice's Waffle restored, leftover TEST matches removed
- Open: leaderboard rows don't use UK/USA short names; dark-mode unrated paws low contrast; 'made with emergent' button wraps; chat header name truncation at 390; some test leaves a TEST_ demo match

## Micro-fixes before publish (Dec 2026)
- Leaderboard rows use SHORT names (UK/USA); dark unrated paws cream 60% outline (.paw-unrated)
- Country share: download flex-1 + emergent link nowrap; 1:1 card aspect-square min(320px, 100vw-64px)
- Chat header <640: icon-only back, 36px sticker, name wraps to 2 lines
- Report share page: card scale fits viewport height on desktop (buttons above footer)
- iter6 date-card test cleans its demo match/swipes in finally

## Phase 3: Sniffr Display font (Dec 2026)
- Built from Gluten 700/800 (fontTools, /app/design/fonts/build.py): paw-counter e (pad + 4 toes), metrics/kerning identical (compare.py)
- WOFF2 subset ~18KB each in /app/frontend/public/fonts (+ OFL.txt, FONTLOG.txt); @font-face + preload (800) in public/index.html
- .f-display = Gluten→Nunito; .f-hero (>=28px headings, weight 800) = Sniffr Display→Gluten→Nunito
- Hidden /font-test (noindex): big e on checkerboard, size ramp, specimens 32/64/128/200 light/dark/doodle, overlay compare, metrics table
- Share captures await document.fonts.ready; country share PNG embeds fonts (fallback skipFonts); FitTitle refits after fonts load / resize
- Open: PetCard trait chips clipped at 390 with long names; some text-3xl f-display headings lack f-hero; .f-serif accents still Fredoka; OG images server-rendered with bundled Bricolage

## Theme tokens + contrast (Dec 2026)
- Semantic tokens (--bg/--surface/--surface-2/--text/--text-muted/--text-on-accent/--border/--focus/--accent/--placeholder/--overlay) in index.css; legacy names alias them; Clerk appearance per theme; sonner via tokens
- Contrast suite: frontend/tests/contrast/test_contrast.py (+ test_contrast_extra.py by testing agent); run with /root/pwenv (playwright + axe-core)

## Landing hero redesign (Dec 2026)
- components/Hero.jsx + heroPlay.js (verlet yarn/leash, cat layers head/body/tail/paw, puppy/kitten cursor, pounce + boop, yarn loops / paw prints fading 20s, Del clears, idle 8s yawn/sit, sniff lens S/+/-), lib/lofi.js WebAudio loop
- Cut-outs in public/hero/*.webp (AI-generated, BiRefNet cut via /app/design/cutout_hero.py)
- Reduced motion: static cat + puppy; loop pauses off-screen / hidden tab; DPR cap 1.5 on touch

## 2026-12 Homepage hero redesign
- Cobalt/navy full-screen hero, Sniffr wordmark, floating linked objects, lo-fi music card, cat/dog/sniff play modes, touch + reduced-motion variants (Hero.jsx, heroPlay.js, lofi.js). iteration_18: 26/27 pass; dog-mode invisible dog fixed (max-w-none).
- Open: mobile cat can rest over headline; trail long straight lines after jumps; mode toggle pointer flings pet.

## 2026-12 Homepage = "The Pet Park"
- Replaced cobalt hero with live pet park (components/park/*: PetPark, parkSim, ParkScene, ParkSections). Backend: GET /api/park/cast, GET /api/compat (deterministic score from traits/looking_for/species).
- Below hero: pets near you row, how sniffr works, world peek mini globe, example share card, footer.
- iteration_19: backend 7/7, frontend 38/41; fixed parrot bubble covered by CTA, boop card covering CTAs, dog freezing under cursor on grass click.
- Open: two moons in dark mode; kite tip clipped; frisbee hint over dogs; header/park seam; cramped 390 header.

## 2026-12 Pet Park v2: painted + animated 3D-style pets
- Replaced real-pet stickers with local animated cast (CAST in parkSim.js; pose images in /frontend/public/park, AI-generated + bg removed via scripts/park_cutouts.py). Painted day/night backgrounds + image props. Bubbles = cute lines, boop = heart only.
- iteration_20: 40/46 (5 timing flakes). Fixed: missing beagle jump image, dark-mode moon, tap/Enter now freezes pet + looks.
- Open: frisbee hint covers pets on mobile; ground pets crowd at 390; open bubble can sit over the CTA briefly.

## 2026-12 Dreamy Meadow homepage (current)
- components/park/Meadow.jsx + /public/meadow/*.webp (5 parallax layers day/night, dog/cat sprites w/ expression swaps, canvas particles). Old park removed. App-wide bg: peach->cream / deep indigo + stars (Scene.jsx Dreamy). iteration_22: 34/35; fixed moon behind text (bg moon hidden), cat bubble clamp on mobile, scroll cue moved off dog.
- Open: hills/meadow seam strip; flower glow in dark; find-pets CTA dark in dark mode (brief wants white); bunny sprite style.

## NEXT (requested, not started): /world "RHINESTONE GLOBE" restyle
- Look only (keep all globe features): no stand; floating sphere with soft shadow/glow. ~40k (desktop)/12k (mobile)/6k (low-end) bead InstancedMesh, Fibonacci sphere, colours from country-ID texture (Natural Earth): ocean turquoise mix #3EC6D8/#6FE0E8/#A8F0F2, countries candy/jewel palette with neighbours different, seams, per-bead brightness/size jitter, specular glints + half-res bloom. Light = sunlit top-left; dark = inner glow, turquoise halo, stars. Hover country beads rise+glow, others dim; selected = coral-gold shimmer wave; pins stay stickers on top; slow auto-rotate; DPR cap 1.5; frame-time low-end fallback; no WebGL/reduced motion -> prerendered still (light/dark) + clickable country list; share snapshots use beaded globe (wait for render). Test 390/1440/1920 both themes.

## 2026-12 Meadow polish (done, iteration_23 29/29 + full regression pass)
- Seam fixed, dark pink flower glow, white find-pets CTA, painterly bunny (m_bunny), dog rig: body + head (expressions m_dog_head_*) + ears (flutter) + tail; head tilts to cursor.
- Optional leftovers: cat bubble touches dog at 390; night crescent clipped at 1920; CSS cleanup (.m-dog-img in reduced-motion rule, duplicate dark meadow filter).

## DONE 2026-12: Rhinestone Globe (globeBeads.js InstancedMesh beads, country-ID texture colouring, hover rise/glow+dim, selected shimmer, twinkle; still fallback /world/globe_still_*.webp + list; three upgraded to 0.187 to match globe.gl). Bloom pass DISABLED (white canvas risk) - pending. iteration_24/25 verified.
## DONE 2026-12: Full-screen meadow hero (Frame immersive prop, overlay nav solid after hero, emergent link on scene). iteration_25 38/38.
## QUEUED
(old) FULL-SCREEN MEADOW HERO: 100svh edge-to-edge behind the nav; homepage nav transparent over sky with soft top scrim (dark rgba(20,16,40,.35), light rgba(255,240,230,.30) over ~120px), nav turns solid after scrolling past hero; remove the extra "how it works / start swiping" header row (put how it works in nav); no dark strip at bottom; "made with emergent" small white text on the scene bottom-centre, nothing covering it (remove grey bar); content upper-middle, animals bottom third, paw button bottom-right; mobile 100svh portrait dog centred. Check 390/820/1440/1920/2560 both themes.
3. MODERN UI PASS: Geist (fallback Inter) 400/500/600 everywhere, headings Geist 600 tight tracking (64/40/28/20); Sniffr Display only for wordmark + one hero headline; tagline Geist (no script). Buttons flat/glassy pills (primary coral, secondary frosted blur16 + 1px white/15%), hover lift+glow, press 98%, no bounce. Cards 16-20px radius, hairline borders (light rgba(0,0,0,.06), dark rgba(255,255,255,.08)), soft shadow, dark = frosted glass. Small quiet chips. Lucide 1.5px icons, no cartoon icons except wordmark paw. Homepage: hero left-aligned desktop with floating tilted phone mockup of real swipe screen; BENTO grid (12-col asymmetric): swipe nearby pets, match & chat, AI compatibility report, world globe, playdates at real parks (mini map), india pack — each with real UI snippet; clean how-it-works strip (3 numbered steps, thin dividers); minimal footer. Motion: calm ease-out 200-300ms, fade-and-rise 12px staggered, no springs/wobble except pets; particles -50%. App screens (deck, chat, report, map, world, my pet) restyled: deck full-bleed photo on soft gradient, name+age Geist 600, meta muted 14px; chat 18px bubbles; report big score with thin ring progress. Doodle wallpaper 3% or removed. Keep themes/tokens/contrast/a11y/perf/emergent link/meadow/pets/wordmark. Test 390/1440/1920 both themes; screenshots of hero, bento, deck, chat, report.

## DONE 2026-12: Modern UI pass (Geist type, flat/glass buttons, 18px hairline cards, quiet chips, ScoreRing in Report, bento homepage + how strip + mini footer, phone mockup, particles halved). iteration_26 40/41 (1 timing flake).
- Then: richer below-hero backdrop (BelowDeco in Bento.jsx: sunset afterglow orbs/rays/petals light; indigo orbs + fireflies dark; meadow flowers at footer). Fixed dark chip contrast + opaque dark cards (glass only on bento tiles).
- Open (optional): Report bars/flags still springy; SVG z glyphs not Geist; mobile theme toggle overlaps content at 390 on landing; how-it-works scroll room; globe bloom disabled.

## DONE 2026-12: Globe glow restored as cheap additive halo sprites (addGlow in globeBeads.js), no post-processing so transparent bg kept. ~530 halos desktop / ~170 phone; off on software GL and when low-end probe trips; frozen under reduced motion; ?glow=1 forces on for testing; box[data-glow]=on|off. Share snapshot unchanged (no glow).

## Homepage hero v-next: "Two dogs leave the name behind" (Dec 2026)
- Replaced the cat-cursor playground entirely (code, /public/play assets, lens, idle mode, objects, custom cursor all deleted). No intro screen / ?intro=1 / session flag.
- New hero in /app/frontend/src/components/run/: RunHero.jsx, engine.js (single rAF, generator scripts: intro, replay, loop + tug/leap/bow/flop), Dog.jsx (SVG parts via data-j), Scenery.jsx, run.css, useNearCount.js (unchanged rules).
- Side-view meadow, grass line 68%, golden + collie gallop in sharing a stick; letters spring up from dog A's live back-paw x; paw dot lands last; copy fades up; click = skip; wordmark click = replay; dog click = bow + woof; dusk dark mode; reduced motion = still scene with sitting dogs.
- Tested: iteration_27 (27/28 pass, no issues; one non-reproducible transient 422 on first load).
- Intentional compromises: phones rest dogs lying below the word and may overlap lower part of last letters during tug/bow; CTAs side by side on phones shorter than 900px; near card is a one-line chip on phones; sub-line hidden below 1180px.
- Backlog: split engine.js; investigate transient 422 for anonymous visitors; guard /map errors in useNearCount.

## 2026-12-11 — Filmed meadow hero + biscuit buttons + new type system
- Hero (`/`) is now video: plate + run.mp4 (letters pop from RUN_TRAIL table, cover-crop maths for x and y; word centred at 52% of video height = tail line), 3s hold after paw stamp + heart + one wag, then play-1/2/3 random (no repeat) with 4–6s gaps; "r" hops when a clip starts; f's wag on hover; fur wisps on pops. `?debug=1` overlay kept.
- Videos re-encoded H.264 + VP9 webm, each <4MB, in /frontend/public/hero/. Biscuit images (AI-generated, cut out, middle docking holes retouched) biscuit-light/dark .png/.webp.
- Hero clean-up: headline, subline, CTA pills, near-you count card (+ useNearCount) removed; theme toggle + small logo hidden while hero on screen; nav white 14px text.
- Two biscuit buttons (make my pet's profile → /create, find pets near me → /swipe): drop-in after hold, hover lift, click bite mask + crumbs, navigate in 0.34s; reduced motion = instant.
- Fonts site-wide: Instrument Serif (headings/.f-hero/.f-display) + Geist 400/500; Nunito/Gluten/Fredoka/Gaegu/Dancing Script/Inter removed; Sniffr Display only for wordmarks.
- Backlog: word is ~30% wide at the requested 12vw/220px (spec also said 50–55%); hidden /font-test page still references Gluten.

## 2026-12-11 (b) — real "i", bone buttons, dog-tag nav
- "i" now uses the real Sniffr Display "i" glyph (font has no "ı"); its dot is clipped at .277em, paw (#D27E60) sits where the dot was.
- Photo biscuits removed. Bone.jsx: flat SVG terracotta bones (300×104 / 250×88), clay 3D on hover/focus (12 stacked edge layers, mouse tilt, highlight), fixed 8° tilt on touch, one SVG-mask bite top-right + squash, navigate after 0.25s.
- TagNav.jsx: hero-only 3D dog-tag nav (cream tags + terracotta sign in, ring, swing on hover, clink, active pressed); mobile = paw button dropping the tags. Desktop top bar hidden while hero is on screen. Mobile bottom tab bar kept.

## 2026-12-11 (c) — die-cut sticker set
- Bone.jsx/TagNav.jsx deleted. New StickerCta.jsx (bone-dog + fish-cat stickers, real Sniffr Display text 21→19px auto-fit, peel-lift + head pop on hover, CSS radial-mask bite top-right + squash, navigate 0.25s) and StickerNav.jsx (5 die-cut badges with overlapping icon stickers; mobile = paw sticker opening a stack).
- Stickers generated on chroma green, keyed to transparent, quantised (<100KB) in /frontend/public/stickers/.
- Mobile CTA width 220px (260 overflowed the tab bar); mobile "made with emergent" moved top-left.

## 2026-12-11 (d) — static stickers, fitted labels, mobile row
- Removed all decorative motion: sticker lift/head pop/split image/squash/drop-in, badge lift/wiggle/tilts, wordmark wag/f-wag/r-hop/heart/paw stamp, fur wisps, scroll-cue bob, mobile menu stagger. Kept: letter pops synced to video, paw dot fade, videos.
- Sticker labels in fixed % text boxes (bone 17/17/55/20, fish 10/31/50/18), auto-fit 18→12px desktop, 13→11px two lines on mobile (<br class="m-only">). Bite instant, navigate after 0.2s.
- Mobile: bone + fish side by side ((100vw-42px)/2), 20px under word; bottom tab bar hidden on homepage (Frame immersive); "made with emergent" bottom centre. Engine clamps word height so stickers keep ≥40px free on short screens.

## Redesign status (Dec 2026) — print-magazine redesign, Parts 1-7
- Done + tested (iteration_29): tokens/nav/footer, /public/art artwork (loaded by filename), PetFrame (9 themes), patterns, share cards (1080x1920 PNG), homepage below hero, 5-step /create, swipe card in frame, match overlay, sign-in gate, hooks (potd, treat jar, badges) in backend/hooks.py, cut-outs removed (real photos).
- Toasts moved to top-center so they no longer cover swipe buttons on mobile.
- NOT yet redesigned: world globe styling, inbox rows, chat playdate-invite card, /swipe editorial header. Swipe button labels sit slightly below fold at 390x844.
- Open review notes: de-dupe quirks in create_pet; first-sniff badge depends on swipe row; unused PetIn.cutout; duplicate testid sidebar-nav-top.
- Art redo sheet: /art-redo-sheet.jpg (bone, fish, parrot, pug, frisbee, sausage toy). User may flag files for swap by filename.
- Data rule: soft delete only; never drop collections.

## Adjust photo (Dec 2026) — tested iteration_30 (no failures)
- Crop {focalX, focalY, zoom, rotation} stored on pet (`crop`); original file untouched. Backend: Crop model, PetIn.crop, SettingsIn.crop via POST /api/pets/{id}/settings.
- frontend/src/lib/crop.js (math + lazy TF.js COCO-SSD autoCrop, tile fallback for small pets), components/PhotoAdjust.jsx (editor + AdjustOverlay), PetFrame.CropImg (single renderer for frames and share cards, CSS container units).
- /create is 6 steps (step 2 "Get the good side"). Owner pet page has "adjust photo".
- All 158 existing pets auto-centred once; seed crops in backend/seed_crops.json (applied by seed() when a pet has no crop, so production seeds get them on deploy).
- Not separately verified: two-finger pinch on a real phone, crop inside exported share-card PNG, map/globe pins (still plain thumbnails).

## Part 6 + near you + fixes (Dec 2026) — tested iteration_31 (no failures)
- Art: 6 redone images approved and live (same filenames).
- /swipe rewritten: editorial header, collar-tag filters, left "Most sniffed this week", right "Parks for a sniff-about" (components/NearYou.jsx: MostSniffed, ParksCol), mobile bottom sheets, edge-pets backdrop. Desktop embedded inbox/chat panes removed (nav "matches" -> /inbox, chats open /chat/:id). Buttons + labels fit 390x844.
- World: flat globe (ocean #DCE6EC, sage land, grain overlay, no beads, no auto-rotate), face-sticker pins, editorial cutest-countries list.
- Inbox rows (PetFrame sm, serif names, hairlines, --paw unread dot). Chat: playdate invite card ("we're in"/"another day", confirmed stamp, share card type 3), restyled picker sheet. Bubble spring animations removed.
- Fixes: quirks unique + disabled when picked (backend de-dupes); first-sniff badge awarded in POST /api/swipe (new_badges); PetIn.cutout + retry-cutout endpoint + frontend cutout refs removed; duplicate testid gone.
- Data check: 116 seeded pets / 41 unique real photos, 0 cut-outs, all have crops.
- Review screenshots: /review/index.html (frontend/public/review) — REMOVE before publishing if not wanted live.
- Not verified end to end in UI: posting a playdate from the sheet (parks service was slow for tester; invites posted via API render correctly), "another day", unread dot.
- Still old-style: PetPage owner/visitor headings, Report page, Top page, FilterSheet labels.

## Final fix round (Dec 2026) — tested iteration_32 + self-checks
- Frames: photo == inner shape in all themes/sizes; lined themes keep lines on the page (.pf-lined) outside the photo; no white mats.
- Near you: EdgePets `clear` keeps centre 60% of the bottom empty; match screen safe zone (paws >= 36px from controls, responsive paw size); gate uses page-level EdgePets, footer heads hidden (Frame plainFooter).
- Share cards: one photo per card; info panel (match/playdate), big critter panel (pet/potd/badge); footer 26px.
- /pet/:id rewritten (7/5 layout, facts, quirks, swipe buttons or owner actions, EditSheet -> POST /pets/{id}/settings now accepts name/breed/age/motto/fav_park/traits/area), sticker book for visitors (pet.badges), MorePets. get_pet_public adds weekly_sniffs + badges.
- Country thumbnails: pets.photo_luma (seed_luma.json applied in seed()); world leaderboard skips luma < 0.35. New user uploads have no luma yet (treated as bright).
- Inbox small-pack panel (<4 matches). Report, /top, filter sheet restyled (old ShareCard/ScoreRing components now unused).
- Playdate: parks.cached_places (instant, 5 nearest), 4s fallback "type a park name" (custom place), `replaces` for "another day" (reopens picker, old card -> swapped); sender can't answer own invite.
- BEFORE PUBLISH (user asked): delete frontend/public/review, art-contact-sheet.jpg, art-redo-sheet.jpg once user has seen the screenshots.
- Test leftovers: hidden TEST_ pets (incl. mhZxIXA9); extra invites in alice/bob test chat.

## Pre-publish round (Dec 2026) — self-tested (screenshots + curl), no testing-agent run
- "demo mode" pill removed from near-you header (demo mode itself still works via /?demo=1).
- Meet-my-pet card quote = pet.motto, else first quirk (seeds have no motto). /kit no longer injects a fake motto.
- 19 seeded photos (studio / green screen / tiny pet) replaced with Pexels outdoor/home photos (seed_data.py: ids without a dash are Pexels). Crops + brightness now keyed by photo URL in backend/seed_photo_meta.json, applied by world.apply_photo_meta() whenever a seeded pet's photo changes (crop_src). seed_crops.json / seed_luma.json removed.
- BUG FIXED: world.seed_world() had been failing since the cut-out removal ('cutout' in both $set and $setOnInsert) so country pets never refreshed and would not seed on a fresh DB.
- Upload stores photo_luma (services.luma); create_pet copies it. Owners can add/change/remove a second photo (SettingsIn.photo2 + photo2_crop, pets.photos) used on the meet-my-pet card.
- Test data removed (narrow filters): 4 +clerk_test users (DB + Clerk dev instance), 61 test/hidden pets, 28 matches, 97 messages, 198 swipes, 23 treat rows, 9 test photo files soft-deleted. Kept: 116 seeded pets, the owner's 2 accounts and pets bajru + flappy. Anonymous guest rows that can't be tied to a tester were left.
- /review, /art-contact-sheet.jpg, /art-redo-sheet.jpg deleted from public.
- Backlog: playdate reminders; map pin crops; crop nudge for old profiles; pet page motto line still falls back to bio first line.
- Follow-up before publish: toasts go through lib/toast.js (queued while the hero intro runs, released when stickers appear), Toaster bottom-centre with offset that lifts above hero stickers / swipe buttons when they sit in the way (App.js Toasts). Hero: stickers appear 1s after the paw dot (~7s), intro skipped for the rest of the browser session (sessionStorage sniffr_intro_seen). "my pet" + bone sticker open the owner's pet page when they have one (useActivePet, re-synced from /me/link). World: loading cover until globe + pins ready; country names fall back to Intl.DisplayNames. Home countries left column sticky (top 120px).

## Front page fixes (Dec 2026) — self-tested (screenshots + measurements), no testing-agent run
- Hero stickers: label boxes bone 22/22/49/27, fish 17/26/50.5/21.5 (% left/right/top/bottom), flex-centred. Stickers grow in (stkGrow .6s, fish +.15s), hero nav fades in with them; skipped (is-instant) on repeat visits / reduced motion.
- Bite (StickerCta.jsx): SVG mask path (crescent + 6 tooth notches) top-right, crumbly ring + speckles overlay, jolt keyframes, 14 canvas crumbs, navigate after 750ms; reduced motion = bite only.
- Two fonts only: Sniffr Display (logo, buttons, stickers, share-card quote) + Instrument Serif (everything else). Geist removed everywhere; FontTest page deleted. Body 19/18px, kickers 15px, tags 16px, inputs 18px; tailwind text-[<16px] bumped to 16 (count bubbles on map/globe pins stay 13-14px).
- Homepage: pet of the day on blush with tilted notepad + scattered props; park section on sage with /art/park-strip.png (2400x360, generated, 3 trees repeated to reach the width); sticker book on butter with props; no gaps.
- Sign in first: bone sticker + "my pet" -> /my-pet (App.js MyPet): signed out -> /sign-in?next=/my-pet (full-screen AuthPage sheet, Clerk card with "continue with Google" / "email me a link" via localization, "not now"); signed in -> own pet page, or /create if no pet. /create redirects signed-out visitors to sign-in (demo mode exempt). Create draft kept in localStorage sniffr_draft and restored.
- /review folder recreated for this round's screenshots: delete before publishing.

## Bug fix round (Dec 2026) — self-tested (API matrix via curl + screenshots), no testing-agent run
- Complete-pet rule (core.py COMPLETE_PET / has_pet / need_pet): photo + crop + name + species + >=1 quirk, not hidden. chat_actor (all /inbox, /conversations/* routes, demo devices too) -> 403 "add your pet to start matching"; /swipe saves the sniff but never matches (returns no_pet); /matches -> [], /matches/{id} 403 for a petless member, /inbox/badge 0; inbox hides matches whose other human has no finished pet. server.promote_saved(): on the first finished pet, saved sniffs become matches (super treats first, max 3; real pets only if mutual).
- Frontend: Inbox "Add your pet to start matching" panel; /chat/* redirects to /inbox; toast after 5 petless swipes once per session (-> /my-pet).
- Swipe buttons: .swipe-act/.swipe-btn stickers 72/64/84, hidden with the keyboard hint when the deck is empty.
- .btn-text is now a small sticker button everywhere (36px, Sniffr Display 15px); icons on open in maps / share / back. Inline links + OSM credit stay text.
- Treat jar: 30 fixed slots, one treat per treat, "30+" tag, mini jar in nav shows treats; jarLine() copy; /kit shows 0/1/5/30/45.
- World: globe painted in code (components/globePaint.js: pastel countries, waves, graticule, ice caps, grain; MeshBasicMaterial), default view fits whole globe at 78% (fitAltitude), hover lightens; pet of the week sits above the countries list.
- /review folder holds this round's screenshots: delete before publishing. Test account + data from this round removed.

## Sticker nav + wallpapers (Dec 2026) — self-tested (screenshots + measurements), no testing-agent run
- DO NOT DEPLOY until the user confirms at the very end.
- Nav (Frame.jsx DesktopNav): .nbadge die-cut badges with hero icons on every page, 84px bar (60px mobile), scalloped bottom edge (.site-nav::after), active = paw fill + 2px lower + paw stamp; jar + avatar as die-cut stickers; mobile sheet lists the badges.
- Backgrounds: Frame picks a pastel by route (TONES) or `bg` prop (pet page: owner butter, visitor frame colour; mauve/taupe mixed 50% with paper for legibility) + /art/wallpaper-doodles.png at 9% (.wallpaper, 520px tile); chat keeps paw-and-heart pattern. Create has a critter row at the bottom.
- CSS url() with /art paths fails in webpack: set such images inline from JSX.
- Kevin -> Pexels 4365561 (luma .33, so never a country thumbnail), Bubbles -> Pexels 41106266.
- Guest data cleared (user request): everything not tied to the two owner accounts, except the device that owns "flappy" (620d8fef..., not linked to an account) pending the owner's answer. /tmp/guest.py logic: delete where device/owner not in kept set; uploads unused; files soft-deleted. Screenshot runs create new guest rows: re-run the same filter before publishing.
- /review folder holds this round's screenshots: delete before publishing.

## Button system B "sticker with a peeking pet" (Dec 2026) — self-tested (screenshots + DOM checks), no testing-agent run
- DO NOT DEPLOY until the user confirms at the very end.
- index.css: .btn = secondary (mint), .btn-red = primary (blush; .btn-lg 56px), .btn-text = small (#FFF8EC, 38px), .btn-danger (red text), .tag/.chip/.pill = chips (white off, butter + paw on; no radio dots), .field inputs (#FFF8EC, 2px #E8D9C4, 16px radius, 48px), focus ring 3px #2F4B7C offset 3px. Disabled buttons are not faded: unavailable actions are hidden with a text hint (create "next", playdate send, report send).
- Peek (Kit.jsx <Peek pet=.. />, /art/peek-{golden,tabby,pug,bunny,indie}.png): create next/save = golden, near-you empty state = tabby, world country view (send a paw / try another country) = bunny, playdate "send the invite" = pug, pet page share card = indie, sign-in gate + sign-in sheet = golden (on the sheet it sits on top of the Clerk card, not on the button).
- Swipe buttons: pass white, treat butter, sniff blush with paw-colour heart. Nav badges: white, active blush.
- Quirks step: 4 suggestions per species (QUIRKS map) + add your own; toggle to unpick; max 3.
- Toast offset: over the match screen toasts go to the bottom (were covering the match buttons).
- /review folder holds this round's screenshots: delete before publishing. Test account + guest rows from the run removed (flappy's device kept pending owner's answer).

## Backgrounds + decor from references (Dec 2026) — self-checked with 1440/390 screenshots, no testing agent run
- User's 7 reference images are in /app/design/refs2 (never in public). New originals: /app/design/gen_bg.py (Nano Banana Pro via emergentintegrations) -> raw2 -> process_bg.py -> /frontend/public/art/*.webp (all < 140 KB).
- Files: scene-garden-wall(-m), bg-pond(-m), bg-starry-swirl (seamless), pattern-lineart (seamless, recoloured in code), pattern-golden-autumn (seamless), ledge-cat-lying/hanging/rolling, ledge-dog-lying, float-dachshund/cat/golden.
- components/Backs.jsx: SceneBack (kind by route in Frame BACKS: create=blobs, swipe=sage, world=pond, inbox/chat=beans, top/match/pet=lineart; `bg="garden"` for the add-your-pet screen; AuthPage uses garden), BlobTrail (SVG blobs + cream lines + paw trails, in code), Ledge (--e = edge line position), LazyBg.
- lib/beans.js: bean-paw SVG tile + single paw (CSS vars --bean-tile / --bean-paw, set in index.js); selected chips use the bean paw.
- Text sits on `.paper-panel` (paper at 95%): top 10, pet page, report, inbox, world title/board, home potd text + sticker book, match screen, sign-in.
- Known: creator demo mode (?demo=1) can no longer match because its Waffles pet is hidden and has no crop (complete-pet rule). Match-screen sticker toasts can still cover the lower buttons for ~3s at 1440.
- BEFORE PUBLISH: delete frontend/public/review.

## One-screen app shell (Dec 2026) — self-checked with /app/design/fit_check.py at 1280×720, 1366×768, 1440×900, 1536×864, 1920×1080, 2560×1440 (0 failures); no testing agent run
- Frame: every non-homepage page is 100dvh = nav + content + FaceStrip (faces + "made with emergent" sticker). Green SiteFooter only on the homepage (immersive). On >=1024px the content area never scrolls (`fit`); `scroll` prop keeps Admin/Kit scrollable inside the content area. Phones still scroll inside the content area.
- Height-driven type in `.app-shell` (t-h1/t-h2/t-h3 clamp with vh). `.scroll-panel` = inner list scrolling with thin scrollbar + bottom fade.
- Create: one wide kraft card, 45% visual / 55% fields, buttons pinned (data-testid create-actions). Near you: header in one row, small swipe buttons under 880px height. Messenger: App.js `Messenger` -> Inbox with Pane={Chat} on >=1024px (320px list + chat), phones keep list -> chat. Pet page: frame + two sub-columns + compact sticker row (+ compact "more pets" when height >= 860). Top 10: 2×5 grid. Report: three columns.
- fit_check.py also saves screenshots to public/review (delete before publish) and needs /tmp/pet.jpg (any pet photo).

## Form placeholders + inline errors (Dec 2026) — self-checked with /app/design/ph_check.py (computed styles + screenshots); no testing agent run
- All inputs start empty; placeholders begin "e.g." (chat: "say hi…"). Global CSS: placeholder Instrument Serif italic 18px rgba(59,42,32,.35), transparent on focus; typed text #1F1B16 18px. Clerk email placeholder set via localization + `.cl-formFieldInput::placeholder`.
- Create: "next" is always the normal primary sticker; `next()` validates, shows `.field-err` (#A32D2D, data-testid error-name/error-age/error-photo) and focuses the field. Area shows "detected nearby · change if wrong" only while it equals the located area. Edit sheet shows the same inline errors (edit-error-name/age) instead of a toast.
- Hero CTA labels (visual edits): `.stk-text` nudged up 0.35em, fitted font size +1px.
- GOTCHA: writing files into frontend/public during a Playwright run makes the dev server reload the page. Save screenshots to /tmp and copy afterwards.

## Phone menu sheet + fixed nav icon sizes (Dec 2026) — self-checked with Playwright at 390×844, 375×667, 1440 (signed out only); no testing agent run
- components/NavSheet.jsx: one shared phone menu (portal to body, `.msheet`), used by DesktopNav (testid sniffr-header-nav) and the hero StickerNav (testid hero-sticker-drop). 2×2 `.mstk` badges (mint/butter/blush/lavender, 64px, 32px icon, active = darker + paw stamp) + full-width account sticker (menu-sign-in / menu-account). Toggle buttons carry `data-menu-toggle`; closes on outside tap, paw tap, Escape, navigation; 150ms fade. LINKS/isOn now live in NavSheet.jsx.
- All nav icons use `img.nav-ico` (32×32, contain, no shrink) on desktop nav, hero nav and the sheet; global guard `img[src*="/stickers/icon-"] { max 48px }`.

## One button colour (Dec 2026) — overrides the style-B button colours. Self-checked with /app/design/btn_check.py (computed fills on every page at 1440 + 390) and fit_check.py (0 failures); no testing agent run
- `.btn`, `.btn-red`, `.btn-text`: all cream #FFF8EC, label #3B2A20, white die-cut border. `.btn-red`/`.btn-lg` = main action = 56px + optional Peek; nothing else differs. Clerk buttons, nav "sign in" badges (inner + hero), treat jar and map zoom buttons are cream too.
- Exceptions kept: selected chips (butter + bean paw), active nav badge (blush), round swipe buttons, phone-menu badges (pastel, requested separately), hero bone/fish.
- MatchScreen: `.match-grid` = four equal 56px buttons, 2×2 on phones, one row of four when the panel is >=700px; "say hi" carries the indie peek.
- Create on phones: step buttons sit on a sticky paper bar (.create-bar) so the main action is always visible; step 6 moves 'back' above the name.

## Full audit of open requests A–O (Dec 2026) — /app/design/audit.py (hero timing, fonts on every screen, sign-in redirects, petless API, jar, world, match toast)
- All of A–O confirmed in place. Only fix needed: full country names ("United States", "United Kingdom") on the world list and the homepage countries section (were "USA"/"UK"). Share card title still uses the short name to fit.
- Open: flappy ownership still unanswered (kept). /review folder kept until the owner approves. NOT deployed.
- Not exercised headlessly: signed-in "Add your pet to start matching" screen (no test users exist; recreate with backend/tests/clerk_token.py).

## Small layout fixes (Dec 2026) — self-checked with /tmp-style Playwright probes + fit_check.py (0 failures at all six laptop sizes); no testing agent run
- Ledge cats: `.app-shell #frame-scroll { padding-top: 24px }` on every app page; lying cat is 40px (20px tail drop) so content keeps >=16px; hanging cat only shows >=1600px wide, in the free margin beside the 1440px page. Near-you edge pets start below the header on laptops (EdgePets `top` prop) and the top row is dropped there.
- World (laptops): globe area fills the whole left column, `fit={0.7}` -> diameter = 70% of content height; title card is absolutely placed top-left. bg-pond(.webp, -m) regenerated with NO animals; seven `paddle-*.webp` sprites placed in World.jsx `Paddlers` at 7.5vh tall around the left/top/right edges of the left column (hidden when the column is too narrow). Phones: no paddlers.
- Create step 1: all step titles use clamp(40px, 6vh, 72px) on laptops; `PhotoTips` shows three real deck pets in mini frames with the three tips.
- Review screenshots must be written to /tmp then copied (dev server reloads when public/ changes mid-run).
- World float (Dec 2026, self-checked by measurement + screenshots): laptops globe area = left column minus 15% (centre 57.5% across), GLOBE_PART 0.68 (~64% of content height); phones GLOBE_PART_M 0.66. World.jsx `Rings` (3 cream ripple ellipses, back + front arcs) and `Reflection` (canvas snapshot, flipped, 15%, blur 4px; needs preserveDrawingBuffer). `Paddlers` drops any pet whose box touches the globe circle.
- Pet page (Dec 2026, self-checked: fit_check 0 failures + screenshots): one info column (max 620px): kicker, name, motto, facts, quirks, swipe row (24px below chips), share card. Owner on laptops: adjust/edit + share card portal into the same spot (OwnerActions `slot`), the rest stays in a right column. Under 800px tall: facts in 3 columns at 14px and smaller single-row chips. MorePets row only >=960px tall.
- Flat labels (Dec 2026, self-checked by computed-style audit on pet page, swipe card, match screen at 1366 + 390): any .tag/.chip/.pill that is not a <button>/<a> is a flat stitched label (dashed #A88468, 8px radius, 32px, Instrument Serif italic 17px #5C544A, leading '·', no shadow). Quirk lists are <ul class="labels"><li class="tag">. Clickable chips stay stickers. Near-you map chip is no longer disabled: with no area it opens the location card.
- Create step 1 tips now use three fixed seeded photos (Saffron close face, Toast bright outdoor, Dumpling filling the frame) hard-coded in Create.jsx TIPS. Phones: two 44px paddlers (corgi, ginger) in the top corners of the globe area. flappy/fwr: owner has NOT answered (brackets left unfilled twice) — do not delete.
- Pet page follow-ups (Dec 2026, self-checked: fit_check pet 0 failures + measurements): phones (<1024px) pin the swipe row (visitor, small buttons) or adjust/edit (owner) in `.pet-bar`, a fixed paper bar above the face strip (portal to body); hidden once the visitor has swiped. Screens >=1000px tall: `tall` mode in PetPage.jsx — frame ~68-69% of content height, text scales on vh, actions/stickers zoom = min(1.5, vh/1000), block vertically centred, page width up to 2100px. flappy/fwr: still unanswered, kept.
- fwr (Hkw6qUsD) soft-deleted on owner's request: pets.deleted=True+hidden, its 2 demo matches set to unmatched. get_pet_public and /pets/mine now exclude deleted pets; PetPage clears a stale active pet. flappy: owner's, keep.

## Pre-publish cleanup (Dec 2026)
- Guest/test rows removed (2 demo pets, 4 swipes, 46 treat jars, 10 ai_usage, 4 orphan messages, 25 upload rows); 118 unreferenced photo files soft-deleted (files.is_deleted). Kept: 116 seeded pets, 2 user accounts + their matches/messages/swipes, flappy, bajru; fwr stays soft-deleted. events (analytics counters, 33 rows) NOT reset.
- frontend/public/review removed. Console check (/tmp-style script): home, near you, world, matches, chat, pet page, profile 1–6 at 1366×768 + 390×844 = no console errors, page errors or failed requests. All "made with emergent" links use EMERGENT_URL in lib/api.js.
- Admin activity counters zeroed before launch (events.n = 0 on all 33 rows, rows kept).

## Button-row alignment (Dec 2026, after first deploy; preview only until redeploy) — self-checked by measurement + fit_check (0 failures)
- Removed the global margin-top push on peeking buttons inside rows. New classes in index.css: `.btn-level` (all pills 56px, margins 0, row gets 36px top padding when it holds a peeking pet), `.btn-row` (centred, 16px gap, main pill wider), `.btn-stack` (<480px: column, equal width).
- Applied: World pet card (send a paw / next pet), World "try another country / see the leaderboard", Create step bar (back/next, make my card/save profile), pet edit sheet save/cancel, photo adjust save/cancel, playdate invite "we're in / another day", report bottom buttons, homepage pet of the day (sniff / share card). Match screen grid was already level.
- World country panel (Dec 2026, preview only until redeploy; self-checked by measurement at 1440×900, 1280×800, 1366×768, 1280×720, 390×844 incl. 6 "next pet" presses each): no back button, single ✕ (Esc also closes), no subtitle, no "demo pet", bio line-clamp 2, quirks one row (`.tags-one`, ellipsis), small italic score line under paws. Laptops: panel is a flex column with no scroll; `FitFrame` sizes the photo from the leftover height (max 32vh). Globe area is its own stacking context and the title card is solid, so pins stay behind it.

## Fast photo upload (Dec 2026, preview only until redeploy) — self-checked with a 10.03 MB EXIF-rotated JPEG in headless Chromium (also under a 5 Mbps upload throttle); HEIC success path NOT tested (no real HEIC file)
- Diagnosis: upload was already multipart to object storage (URL in pet doc), but the ORIGINAL file was sent (up to 12 MB, bigger rejected), "next" was blocked until the server answered, and the face finder ran on the full-size photo (~10 s) before the crop step opened.
- lib/photo.js `shrinkPhoto`: EXIF-aware decode, max side 1600, WebP 0.82 (JPEG fallback), HEIC via heic2any (lazy import), 25 MB limit, friendly errors. Used by Create, pet page second photo, chat photo.
- Create.jsx: instant local preview, background upload with progress bar (`.upload-bar`), one automatic retry then a "retry" button, default crop at once (face finder refines it unless touched), only save waits for the upload.
- Backend: services.normalize/to_webp now 1600px q82; a 400px `_t.webp` thumbnail is saved at upload; GET /api/files/{path}?w=400 serves it (and creates it once for older photos). Frontend `thumbSrc` (api.js) used by PetFrame for sm/md/lg, map markers; xl (profile frame) uses the full photo. Seeded Unsplash/Pexels photos use their own w=400 variant.

## Dec 2026 — My Pet side column spacing + photo crop follow-up
- My Pet right column: one spacing system (`.side-col/.side-sec/.side-row` in index.css): label→content 10px, buttons 12px, sections 24px with centred rule; privacy is a pill switch (`.switch`). Side column min 240px so labels never clip at 1280. Verified by testing agent (iteration_33).
- 12px button gaps also applied in: chat options sheet, match report actions, share card sheet (grid + close), location sheet, icebreaker/playdate confirm row (ChatBits), World country share ratio pills.
- Crop is applied at display time everywhere via `CropImg` (PetFrame); map bubbles + second-photo thumb now use `cropCss` (lib/crop.js); `/api/map` returns `crop`. Globe markers and face strip use illustrated faces, not pet photos.
- Tested: real iPhone HEIC converts in browser (preview takes 4.6–12.7s for HEIC, not instant), save-while-uploading on Slow 3G works (one upload, progress bar, profile opens after), matches list uses 300×400 thumbs with crop. Test accounts/data removed.
- Preview only; not redeployed.

## Dec 2026 — Calm create flow redesign (preview only)
- /create: plain cream back with 5% line-art pattern (SceneBack "quiet"), `.calm-card` (24px radius, soft shadow), `.drop-zone` (1.5px dashed, line icon), 6-segment `.step-bar`, clean 12px-radius tip photos, check badge on picked frame. Removed KraftCard paw border, blobs, ledge pup, doodles. Only the main action button peeks.
- Kept: themed pet frames on steps 2–6 (product content), nav, face strip, upload behaviour. Tested: iteration_34 (100%).

## Dec 2026 — Near you rebuilt as Snap-style map (preview only)
- /swipe = full-bleed MapLibre GL map (`components/SnapMap.jsx`, maplibre-gl 4.7.1, Carto positron vector style repainted in `soften()`; raster fallback). Classic deck at `/swipe?view=cards` ("cards" button; "keep swiping" links go there).
- Pets: `/api/map` (fixed ~100–350 m nudge per pet via geo.fuzz, show_distance only) → avatar pins, clusters (3 faces + count), heatmap glow, bottom sheet with pass/treat/sniff then next pet.
- Places: `backend/places.py` GET `/api/map/places?s&w&n&e` — Overpass (vets, pet shops, groomers, dog parks, named parks, dog-friendly/pet-named cafés), cached per 0.05° cell 24h in `db.place_cells`, pending/failed flags; place sheet with directions link. Playdate sheet lists nearby pet places.
- Filters: pets/cafés/vets/parks/pet shops/groomers chips. Locate-me + change city. Tested iteration_35 (backend 7/7, frontend pass; locate/zoom overlap fixed after).
- Old Leaflet MapView removed (leaflet deps still in package.json, unused).
- Follow-up: cafés with `outdoor_seating=yes` shown as "likely pet-friendly" (dashed pin, `likely` flag, place cache keys now `v2:`). Place sheet has "plan a playdate here" → pick a match (GET /inbox) → PlaydateSheet with `preset` place; playdate POST accepts optional lat/lon/kind for custom spots. Self-tested in demo mode (invite lands in chat with map link); not run through testing agent.

## Dec 2026 — Near you: deck default again, map behind "view the map", shared places cache (preview only)
- /swipe = card deck (default). Map at /swipe?view=map, opened by "view the map" in the parks panel (hover preloads the lazy SnapMap chunk; `lib/places.js` loadMap). Map chip removed from filter row.
- `GET /api/nearby?lat&lon` (places.py): parks (3) + confirmed pet cafés (≤3, ≤5.5 km) from the same 24h `place_cells` (v3) cache as `/api/map/places`; non-blocking (≤2.5 s, `pending` flag, client polls). Left column: cafés section + top 3, else top 5. Park/café rows show "~N km away" + small open-in-maps.
- Overpass only from backend: 8 s per mirror (overpass-api.de → kumi → others), 3 s head start then Nominatim fallback (fewer places, kept 2 h), stale cells served while refreshing. Map asks pets + ~5 km places box immediately on mount; thin progress bar while places load.
- Measured: deployed (old Leaflet map build) map 1.3 s, pets 1.3 s, places 13–22 s (Overpass via /api/places). Preview after: map 0.6 s after click, places 0.9 s, pets 1.5–2.1 s (cached area). Not yet redeployed. Tiles still Carto CDN (no key); MapTiler/Stadia key not provided yet.
- Tested: iteration_36 (backend 11/11, frontend all pass).

## Dec 2026 — Near you rework: one filters button, map on demand, spread side panels (preview only)
- Header: single `btn-filters` (sliders icon, "filters · N") beside the title opens `FilterMenu` dropdown (near me 5 km / whole city, species all/dog/cat/bunny/other, looking for, pack switch, clear + apply; applies only on "apply"). Chip row removed. Phone: text links "most sniffed" / "parks & map".
- `/api/deck` species accepts bunny (species other + breed rabbit/bunn) and other.
- Left panel: top 3 + "see the top 10" pinned bottom. Right panel (`.side-panel/.side-mid/.side-foot`, `.spot-row` min 12px padding, rows flex to fill): parks, optional "Pet cafés nearby" (2 parks + 2 cafés at ≥860px tall, 2+1 at ≥760, none below; no cafés → 3 parks), then "view the map", note, OSM credit pinned bottom. "open in maps" is small, Instrument Serif.
- Map (/swipe?view=map): "filter" button top-left → checklist with colour keys; "back to pets" ✕ top-right. Places wait for pet pins (max 1.2 s). Optional `REACT_APP_MAPTILER_KEY` switches tiles to MapTiler positron (falls back to Carto); key not provided yet, untested.
- Tested: iteration_37 (all pass; tester added missing `import re` in server.py). Side-panel spread self-tested only (no scroll at 1440×900, 1280×800, 1280×720).

## Dec 2026 — Fonts + favicon (preview only)
- Type system: Sniffr Display = logo only (.f-wm, .rh-word); Bricolage Grotesque 500/600 (`--ui`, Google Fonts) = all controls (buttons, chips, nav, inputs, placeholders, toasts, counters, Clerk widget); Instrument Serif = headings/reading text, kickers, read-only dashed quirk labels. Button sizes: 56/18 (.btn-red/.btn-lg), 44/15 (.btn), 30/13 + 14px icon (.btn-text/.btn-sm). Tested iteration_38 (pass; tester fixed Clerk social button/input font).
- Favicon: public/favicon.ico, favicon.svg, apple-touch-icon.png, icon-192.png, icon-512.png, site.webmanifest; head links + theme-color #3B2A20 in public/index.html.

## Dec 2026 — Voyage button font (preview only)
- `--ui` = 'Voyage' (Sensatype, single Regular file self-hosted at public/fonts/Voyage-Regular.woff2, registered for 400 and 500, preloaded), fallback Instrument Serif, Georgia. Bricolage Grotesque removed. Per user: all --ui text is bold (font-weight 700, browser-synthesised since only Regular exists). Sizes: large 20px, medium 17px, small 14px; letter-spacing 0. Inputs, placeholders, toasts back to Instrument Serif. Sniffr Display = logo only.
- Licence note: uploaded font EULA is personal/demo use only; user chose to use it anyway.
- Hero fish sticker label aligned with bone label (.stk-fish .stk-box top 47% / bottom 25%). Self-tested only (font scan + fit_check FAILS 0).
- Hero stickers: 224px wide (70%), 48px apart, label kept at 19px and centred in bone bar / fish body, ~32px under logo, hover scale 1.03; phones stack vertically 16px apart. Self-tested (1440×900, 1280×800, 390×844).

## Dec 2026 — Homepage hero video rebuild (preview only)
- `components/run/engine.js` rewritten: pets-run once → loops play-2 → 3 → 4 → 1 forever; run video + two stacked loop `<video>`s crossfade (0.4s run→loop, 0.6s between), next clip armed only while current plays. Clips are public customer-assets URLs in `CLIPS`; `VERTICAL = {}` hook for 9:16 files on portrait (`clipSrc`).
- Logo trail: fixed TIMES [2.06…2.46] vs run currentTime (rAF); word width = video x 576→1344 via cover maths; y = video 835 lifted so stickers fit. Portrait: logo at top third, same times. Cream #F5EEDF letters, shadow 0 4px 14px .25, soft `.rh-shade` band (18%).
- Old /hero run/play files deleted; plate.jpg/webp regenerated from new footage; debug overlay removed. Tested iteration_39 (all pass).
- Hero v3: two pre-edited clips (`CLIPS.intro` 3.6s once, `CLIPS.loop` 23.8s with `loop` attr). Loop video sits paused on frame 0 under the intro; at intro end (ended or t ≥ duration−0.05) loop.play() then intro hidden, no fade. Letter trail unchanged, driven by intro currentTime. Old pets-run/pets-play assets set back to private. Self-tested (frame-diff at swap and loop wrap, no dark frames).

## Dec 2026 — World: rating = send a paw (preview only)
- "send a paw" button removed. `POST /api/world/rate` takes `send_paw` + `from_country` and returns `paw: "sent" | "limit"` (shared `add_paw()` in world.py; `/world/paw` kept). Real owners: one in-app note (`/world/notifications` toast on near-you) + one email per pet/device/day; seed pets only counted in `db.paws`.
- Panel: "tap to rate + send a paw" → "paw sent to X" ~1.1s → next pet; rated pets show "you gave N paws · M ratings so far"; "next pet" centred. Max 2 quirks shown whole (drops to 1 if they don't fit). Self-tested 1440×900 / 1280×800.

## Dec 2026 — Pre-deploy check (preview)
- All 12 items verified (iteration_40 + own scripts in /tmp/pre): world paw limit toast, fonts, hero intro→loop, near-you, map timing (0.5s map, 0.9–3.4s pins), create flow phone/laptop, My Pet spacing 10/24/12 + switch, favicon files/tags, 10 MB upload (preview 0.04–0.18s), crop on frames/map pins, no scroll at 1440×900/1280×800, emergent links. No code changes needed. Test pets/ratings/paws/devices removed.
- Notes: TEST_ pets are hidden from public lists (NOT_TEST), so matches-list crop was checked by code path (Inbox uses PetFrame) not a live match this round. `/api/locate` body is `{query}` not `{city}`.

## Dec 2026 — World paw tap made instant (preview only)
- Cause: globe drew idle frames forever (and any pointerup on the page woke it for 1.2s), blocking the main thread; "paw sent" waited for the server.
- Fix: optimistic rate in `CountryPanel.rate` (fill + note on tap, save in background, revert + "couldn't save, try again" on failure, limit → toast and stay); plain CSS paw buttons (`.paw-row/.paw-btn/.paw-pop`); `WorldGlobe` memo'd, no idle frames unless auto-rotating, `off()` ignores taps elsewhere; next 2 thumbnails preloaded; auto-advance 0.7s. Owner email is a background task.
- Measured (headless): tap→filled+note 18–36ms (was note at 1.3–3.1s), frames 17ms (was 300–750ms), next card ~1.27s with photo ready. Tested iteration_41 (all pass; tester saw 99ms desktop / 55ms phone under its own polling).

## Dec 2026 - Places reliability (preview, NOT deployed)
- Prod RCA: all Overpass mirrors failing (502/504/403, kumi/private.coffee return 200 + HTML error page), Nominatim 629, `place_cells` empty.
- backend/places.py: small 3 km parks query (`pk1:` 7-day ~2 km grid cache, stale served on failure), mirrors overpass-api.de > kumi > private.coffee (10s, one retry), non-JSON 200 = failure.
- Fallback order: Overpass (all mirrors) -> Geoapify (`GEOAPIFY_API_KEY`, user's own key, cached 7 days) -> Nominatim (2h) -> old `park_cache` for the parks list. Geoapify 429 -> cached results or "napping" state.
- `/api/places/health` lists the last outbound attempts (no keys).
- Attribution "Powered by Geoapify" in the parks panel footer and the map attribution control.
- Self-tested only (Lisbon with Overpass forced off; simulated 429). Testing agent not run for this change.

### Update (iteration_42) - Geoapify first
- Order now: 7-day cache -> Geoapify (ONE request per area: parks, dog parks, vets, pet shops, groomers, cafes; `conditions=named`, limit 500, proximity bias) -> Overpass (3 mirrors) -> Nominatim (2h) -> old `park_cache` for the parks list.
- Fixed after iteration_42: Geoapify numeric names crashed parsing (Lisbon/Whitefield fell through to Nominatim/park_cache); httpx request logging silenced (URLs carried the Geoapify key); cells left empty by a cut-off (500) Geoapify answer are cached 2h instead of 7 days.
- Known: cafes share the 500 limit, so dense cities get fewer parks/vets/groomers than a pets-only request (Lisbon 81 kept of 500). Dog-friendly cafes from Geoapify are rare; section hidden when empty.
- Open from iteration_42: Overpass retry loop can take up to ~60s when mirrors hang; cached_places not distance-filtered; `retired:` test cache docs in `place_cells` are inert.
- GEOAPIFY_API_KEY saved in both test and live slots (live reaches production on next publish). Key appeared in preview backend log before logging was silenced: rotation recommended.

### Update (iteration_43) - two Geoapify requests + distance filter
- Geoapify per area: (a) parks/dog parks/vets/pet shops/groomers, named, limit 300; (b) dog-friendly cafes, limit 20; both in the same 7-day cells. Cafe request failing does not block (a).
- /api/nearby re-filters from the user's actual point: parks <= 3 km, cafes <= 5 km, nearest first. Small Overpass parks query only when the area load failed.
- httpx request logging silenced (no URLs with the key in logs); key rotated by user, set in test + live.
- iteration_43: backend 13/14 (one external Geoapify ReadTimeout on Lisbon main request -> Overpass fallback served parks), frontend all green. NOT exercised: phone /create flow and World paw rating (no active Clerk test user in test_credentials.md).
- Open: Geoapify main request 15s timeout occasionally hit; no overall deadline across the fallback chain; `retired:`/`retired2:` inert cache docs in place_cells.

### Update - pre-republish tweaks (self-tested)
- Geoapify main request limit 300 -> 100; overall 20s budget (`BUDGET`) across Geoapify -> Overpass -> Nominatim, then cache or "napping"; nearby no longer starts a second Overpass parks fetch after a failed area load (serves the `pk1:` cache only).
- `retired:` / `retired2:` cache docs removed (57) at the user's request.
- Sanity: Edinburgh uncached -> parks in 6.8s, no console errors; budget test stops at 20.0s with failed=true.

### Update - match screen background
- MatchScreen: bean (sticker paw) tile removed; plain cream bg; `MatchLegs` = hand-drawn legs on edges only (7 top/bottom, 3 left/right; phones 5 top/bottom), same size, +-10deg tilt, 0.4s slide-in, >=80px from the card (69px on short laptops). Self-tested via screenshots with a mocked match; not deployed.
