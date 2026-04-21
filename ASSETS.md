# Catan UI Asset Prompts — Nano Banana Pro

One prompt per asset. Generate, save to the exact **path** shown, and commit. The UI already references these filenames with CSS fallbacks, so the look upgrades the moment each file lands.

Sort order matches the 5-phase rollout in `.claude/plans/i-want-to-completely-indexed-lovelace.md`. Start with Phase 1 and Phase 2 — those give the biggest visible jump.

---

## Phase 1 — Foundation (5 assets)

These unlock the painterly backdrop + parchment/wood/stone/bronze surfaces everywhere.

### 1. `apps/client/public/textures/backdrop-menu.jpg` — 3840×2160

> Cinematic painted matte painting, bird's-eye-angle of a lush medieval settlers' archipelago at golden hour: rolling green hills, timber villages with smoke curling from chimneys, small sailing ships gliding on a deep teal sea, distant sunlit mountains, warm sunset rim-lighting, volumetric god rays, painterly brushstrokes, Northgard / Settlers / Age of Empires III menu aesthetic, rich saturation, dramatic composition with the horizon in the upper third, no UI, no text, 16:9, 4K

### 2. `apps/client/public/textures/parchment-tile.png` — 512×512, seamless-tileable

> Seamless tileable texture of aged parchment paper, hand-made cotton fiber, subtle wax stains and ink bleeds, warm cream-ivory color #f3e4c4, no creases near edges so it tiles perfectly, top-down scan, high detail, photoreal, 512x512, no text

### 3. `apps/client/public/textures/wood-tile.png` — 512×512, seamless-tileable

> Seamless tileable texture of aged dark walnut wood planks, weathered grain, rich warm brown #3b2416 to #5a3a22, subtle knots, hand-polished surface, top-down, photoreal, 512x512, perfectly tiling

### 4. `apps/client/public/textures/stone-tile.png` — 512×512, seamless-tileable

> Seamless tileable texture of dark weathered slate stone with subtle chisel marks, cool grey-brown #4a4540, faint moss flecks, top-down, photoreal, 512x512, tiles perfectly

### 5. `apps/client/public/textures/frame-bronze.png` — 512×512, transparent (9-slice border)

> Ornate bronze medieval frame border, filigree corners with leaf and scroll motifs, aged patina, polished bronze #b58c3f with dark recesses, centered on transparent background, designed as a 9-slice UI border with symmetric corners and straight bordered edges, top-down flat render, high detail, no text, 512x512 PNG with transparency

---

## Phase 2 — Menu & Lobby (7 assets)

Paired with the hero/lobby refactor already shipped.

### 6. `apps/client/public/menu/logo-catan.png` — 2048×768, transparent

> Game logo for 'CATAN', hand-painted medieval wordmark, bronze and gold letters with aged patina, carved stone relief texture, decorative flourishes with crossed axes and a small sailing ship beneath the word, dramatic sunset rim lighting, centered on transparent background, high detail, painterly, not photoreal, 2048x768 PNG with transparency, no additional text

### 7. `apps/client/public/menu/tile-host.png` — 800×600, transparent

> Painted illustration of a medieval settler raising a banner on a hilltop, warm sunset lighting, painterly style, centered composition, decorative border with bronze corners, transparent background, game UI button art, 800x600

### 8. `apps/client/public/menu/tile-join.png` — 800×600, transparent

> Painted illustration of a hand holding a sealed parchment scroll with a wax seal, firelight glow, painterly medieval fantasy, centered composition, transparent background, game UI button art, 800x600

### 9. `apps/client/public/menu/tile-browse.png` — 800×600, transparent

> Painted illustration of an open wooden chest overflowing with maps and rolled parchments, warm tavern lighting, painterly medieval fantasy, centered composition, transparent background, game UI button art, 800x600

### 10. `apps/client/public/menu/wax-seal.png` — 256×256, transparent

> Top-down view of a crimson wax seal with a stylized hexagon island crest imprinted, dripping edges, shiny reflection, centered on transparent background, photoreal, 256x256

### 11. `apps/client/public/menu/crest-blank.png` — 256×320, transparent

> Blank heraldic shield template, medieval painted style, slight 3D bevel, bronze rim border, neutral cream center so player colors can be overlaid via CSS, soft drop shadow, transparent background, 256x320 PNG

### 12. `apps/client/public/menu/particle-ember.png` — 64×64, transparent (optional)

> Soft glowing ember particle, warm orange-yellow, soft bloom, transparent background, 64x64 PNG, suitable for particle system loop

---

## Phase 3 — In-Game HUD (5 assets)

Wood dock rail, phase banner plank, bronze medallions, parchment scroll frame.

### 13. `apps/client/public/textures/banner-wood.png` — 1920×240, transparent

> Carved dark walnut wood plank suspended by two bronze chains, long horizontal banner shape, subtle engraved grooves where text will go, warm torch glow, transparent background, 1920x240 PNG

### 14. `apps/client/public/textures/dock-wood.png` — 2560×320, transparent

> Long horizontal medieval wood dock rail with bronze studs and iron reinforcement brackets, dark walnut, subtle torch-lit wear, transparent background, 2560x320 PNG, seamless left-right edges

### 15. `apps/client/public/pieces/medal-longest-road.png` — 256×256, transparent

> Bronze medallion with a carved road / winding path motif, polished bronze with aged patina, red ribbon beneath, transparent background, 256x256 PNG, game award icon

### 16. `apps/client/public/pieces/medal-largest-army.png` — 256×256, transparent

> Bronze medallion with crossed swords and a helmet, polished bronze with aged patina, red ribbon beneath, transparent background, 256x256 PNG, game award icon

### 17. `apps/client/public/textures/scroll-panel.png` — 512×512, transparent (9-slice, optional)

> Open parchment scroll with rolled ends on left and right, aged cream paper, subtle ink stains, hand-painted, centered on transparent background, 9-slice compatible with clear straight edges, 512x512 PNG

---

## Phase 4 — Board Art (13 assets)

Hex tiles are **top-down pointy-top hex shape, 512×592 with transparent pixels outside the hex**.

### 18. `apps/client/public/tiles/wood.png` — 512×592

> Top-down hand-painted hexagonal game tile showing a lush pine forest, deep green canopy, soft shadows between trees, small stump clearings, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, warm sunlight from upper left, 512x592 PNG

### 19. `apps/client/public/tiles/brick.png` — 512×592

> Top-down hand-painted hexagonal game tile showing a red clay brick pit with terraced pools of iron-rich earth, warm red-orange tones, wooden scaffolding, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, 512x592 PNG

### 20. `apps/client/public/tiles/sheep.png` — 512×592

> Top-down hand-painted hexagonal game tile showing rolling green pasture with small white sheep dotted across the hills, low stone fences, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, 512x592 PNG

### 21. `apps/client/public/tiles/wheat.png` — 512×592

> Top-down hand-painted hexagonal game tile showing golden wheat fields with sheaves and furrows, warm yellow tones, a small farmhouse edge peeking in, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, 512x592 PNG

### 22. `apps/client/public/tiles/ore.png` — 512×592

> Top-down hand-painted hexagonal game tile showing a rocky mountain with grey granite peaks and exposed ore veins, snow dustings, cool grey-blue tones, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, 512x592 PNG

### 23. `apps/client/public/tiles/desert.png` — 512×592

> Top-down hand-painted hexagonal game tile showing sunbaked desert dunes with a bleached skull and cracked earth, warm tan-ochre tones, painterly Catan board game style, pointy-top hexagon shape, transparent pixels outside the hex, 512x592 PNG

### 24. `apps/client/public/pieces/robber.png` — 256×320, transparent

> Top-down-angled painting of a hooded black-cloaked thief standing still, menacing silhouette, glowing red eyes, painterly medieval fantasy, drop shadow beneath, centered on transparent background, 256x320 PNG

### 25. `apps/client/public/pieces/harbor-3to1.png` — 256×256, transparent

> Top-down hand-painted wooden pier with a small trading ship and a 3:1 flag banner, painterly Catan style, centered on transparent background, 256x256 PNG

### 26. `apps/client/public/pieces/harbor-wood.png` — 256×256, transparent

> Top-down hand-painted wooden trading pier with a barrel of pine logs and a small flag showing a wood icon, painterly Catan style, centered on transparent background, 256x256 PNG

### 27. `apps/client/public/pieces/harbor-brick.png` — 256×256, transparent

> Top-down hand-painted wooden trading pier with a stack of red clay bricks and a small flag showing a brick icon, painterly Catan style, centered on transparent background, 256x256 PNG

### 28. `apps/client/public/pieces/harbor-sheep.png` — 256×256, transparent

> Top-down hand-painted wooden trading pier with a bundle of white sheep wool and a small flag showing a sheep icon, painterly Catan style, centered on transparent background, 256x256 PNG

### 29. `apps/client/public/pieces/harbor-wheat.png` — 256×256, transparent

> Top-down hand-painted wooden trading pier with a sack of golden wheat and a small flag showing a wheat icon, painterly Catan style, centered on transparent background, 256x256 PNG

### 30. `apps/client/public/pieces/harbor-ore.png` — 256×256, transparent

> Top-down hand-painted wooden trading pier with a crate of grey ore chunks and a small flag showing an ore icon, painterly Catan style, centered on transparent background, 256x256 PNG

---

## Phase 5 — Cards, Dice, Polish (18 assets)

### 31. `apps/client/public/cards/resource-wood.png` — 512×768, transparent

> Vertical trading card illustration of wood logs, painterly medieval fantasy, ornate bronze card frame with small resource name banner at bottom, aged parchment card back showing through, transparent background outside card shape, 512x768 PNG

### 32. `apps/client/public/cards/resource-brick.png` — 512×768, transparent

> Vertical trading card illustration of red clay bricks, painterly medieval fantasy, ornate bronze card frame with small resource name banner at bottom, aged parchment card back showing through, transparent background outside card shape, 512x768 PNG

### 33. `apps/client/public/cards/resource-sheep.png` — 512×768, transparent

> Vertical trading card illustration of white sheep, painterly medieval fantasy, ornate bronze card frame with small resource name banner at bottom, aged parchment card back showing through, transparent background outside card shape, 512x768 PNG

### 34. `apps/client/public/cards/resource-wheat.png` — 512×768, transparent

> Vertical trading card illustration of golden wheat sheaves, painterly medieval fantasy, ornate bronze card frame with small resource name banner at bottom, aged parchment card back showing through, transparent background outside card shape, 512x768 PNG

### 35. `apps/client/public/cards/resource-ore.png` — 512×768, transparent

> Vertical trading card illustration of grey ore chunks, painterly medieval fantasy, ornate bronze card frame with small resource name banner at bottom, aged parchment card back showing through, transparent background outside card shape, 512x768 PNG

### 36. `apps/client/public/cards/dev-knight.png` — 512×768, transparent

> Vertical trading card illustration of a medieval knight in chainmail with sword raised, painterly, ornate bronze frame, 'KNIGHT' banner at bottom, transparent background outside card, 512x768 PNG

### 37. `apps/client/public/cards/dev-monopoly.png` — 512×768, transparent

> Vertical trading card illustration of a robed merchant king holding a golden scale, piles of coins around him, painterly, ornate bronze frame, 'MONOPOLY' banner at bottom, transparent background outside card, 512x768 PNG

### 38. `apps/client/public/cards/dev-year-of-plenty.png` — 512×768, transparent

> Vertical trading card illustration of a cornucopia overflowing with wheat, fruit, sheep wool, painterly, ornate bronze frame, 'YEAR OF PLENTY' banner at bottom, transparent background outside card, 512x768 PNG

### 39. `apps/client/public/cards/dev-road-building.png` — 512×768, transparent

> Vertical trading card illustration of workers laying a cobblestone road into the distance, painterly, ornate bronze frame, 'ROAD BUILDING' banner at bottom, transparent background outside card, 512x768 PNG

### 40. `apps/client/public/cards/dev-victory.png` — 512×768, transparent

> Vertical trading card illustration of a golden crown on a velvet cushion, rays of light, painterly, ornate bronze frame, 'VICTORY POINT' banner at bottom, transparent background outside card, 512x768 PNG

### 41. `apps/client/public/dice/face-1.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 1 pip, ivory cream color, dark sunken pip, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 42. `apps/client/public/dice/face-2.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 2 pips, ivory cream color, dark sunken pips, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 43. `apps/client/public/dice/face-3.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 3 pips, ivory cream color, dark sunken pips, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 44. `apps/client/public/dice/face-4.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 4 pips, ivory cream color, dark sunken pips, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 45. `apps/client/public/dice/face-5.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 5 pips, ivory cream color, dark sunken pips, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 46. `apps/client/public/dice/face-6.png` — 256×256, transparent

> Top-down view of a single aged bone die face showing 6 pips, ivory cream color, dark sunken pips, subtle cracks and patina, soft shadow, centered on transparent background, 256x256 PNG

### 47. `apps/client/public/chits/chit-wood.png` — 256×256, transparent

> Top-down carved wooden disc, polished oak with concentric ring grooves, bronze rivet border, blank cream painted center ready for a number, subtle drop shadow, transparent background, 256x256 PNG

### 48. `apps/client/public/menu/win-banner.png` — 2048×1024, transparent

> Wide horizontal painted victory banner: crossed swords behind a golden laurel wreath encircling an empty crest area, billowing red silk banner unfurled behind, golden rays of light, painterly medieval, transparent background, 2048x1024 PNG

---

## Notes

- **Keep filenames exact.** CSS and components already reference these paths.
- **Directories to create** (drop files into these, parent `public/` exists):
  - `apps/client/public/textures/`
  - `apps/client/public/menu/`
  - `apps/client/public/tiles/` (already exists — will overwrite current flat pngs)
  - `apps/client/public/pieces/`
  - `apps/client/public/cards/`
  - `apps/client/public/dice/`
  - `apps/client/public/chits/`
- **Priority**: Phase 1 (#1–5) + Phase 2 (#6–12) first. Those give the "holy-shit this looks like a real game" jump. Ship those to me and I'll tune placement/sizing in-browser before starting Phase 3.
- **If a generation misses** (wrong aspect, text artifacts, not tileable): re-prompt with the stricter phrasing from the plan file, or tell me which one and I'll revise the prompt.
