GOAL:    Make hackathon judges feel the midnight Wuxia thrill of outwitting a living grandmaster and immediately want to play secret-realm-heist.vercel.app.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    90.0 s x 30 fps = 2700 frames; score ~96 BPM (18.75 frames per beat; drop & bronze bell around Beat 5 S.T.A.R. moment)
LOOK:    Ground: abyssal teal #0d171d, slate panels #15242c / #1a2d36;
         Trim: aged brass #c89e4e, highlight #ebd089, dark shadow #7d5f2b;
         Ink: warm parchment #f3e6c4 (secondary #93aeb8);
         Accents: jade #4fd1a5 (Swordsman / safe path / victory), cyan #6ef2ff (relic / Jade Thunder), crimson #e65c53 (sentinels / Elder traps), violet #c07bff (Rival / Shadow Thief);
         Display face: Cinzel 700/900, 64-96 px, tracking -0.02em;
         Body/caption face: Alegreya Sans 500/700, 32-44 px (italic 500 for The Elder's quotes);
         Medium: crisp 16-bit live isometric gameplay + painted Wuxia archipelago backdrop + brass Huiwen corner ornaments;
         Depth: 10% edge vignette, soft drop shadows on title bands, pixelated rendering on game portraits.
OBJECTS: Hero key art (hero-page.png), real captured gameplay clips (Run 1 Abyssal Sanctum, Run 2 Elder Counter ambush, Run 3 Shadow Veil + Jade Thunder, Sky Palace), pixel-art portraits (hero_portrait.png, elder_portrait.png), verified path schematic (Start -> Relic -> Exit invariant).
MOTION:  Enter: power3.out / power4.out (14-20 frames); Camera push: sine.inOut (full scene duration, subtle 1.0 -> 1.06); Wipe transitions: expo.inOut (12-18 frames); Sharp cuts on Elder bell & Thunder hit.
SHOTS:   1. s01_hook (0-s1): hero-page.png push-in -> golden ink wipe into live clip_run1_heist.mp4; read "MIDNIGHT INFILTRATION" -> "WIT OVER BRUTE FORCE"; ink whoosh.
         2. s02_pain (s1-s2): desaturated frozen patrol corridor + cracked red line; read "MEMORIZE ONCE. TENSION DIES."; low pulse.
         3. s03_reveal (s2-s3): brass Huiwen frame snaps in around live realms teaser; read "SECRET REALM HEIST"; rising guzheng + whoosh.
         4. s04_run1_rival (s3-s4): full-bleed clip_run1_heist.mp4 with punch-in on Rival race & Qi Strike; read "RUN 1 · OUTRUN THE RIVAL"; Qi slash SFX.
         5. s05_elder_read (s4-s5): clip_run2_elder_counter.mp4 (TRAPS 2/4, real trap hit) -> silence + bronze bell -> crisp elder_portrait.png + verbatim Elder quote card.
         6. s06_bluff_payoff (s5-s6): clip_run3_bluff_thunder.mp4 (Shadow Veil + Jade Thunder) -> clip_sky_palace.mp4 (Celestial Sword); veil whoosh + thunderclap.
         7. s07_fair_play (s6-s7): live gameplay beside animated Start -> Relic -> Exit path verification schematic; read "ADAPTIVE. NEVER UNFAIR.".
         8. s08_endcard (s7-90.0): performed end card over softly lit hero-page.png; brass corners draw in, SECRET REALM HEIST centered, CTA pill secret-realm-heist.vercel.app held >= 2.5s; temple gong decay.
BANNED:  Black void with tiny floating UI; generic neon glow orbs/floating particles; cream-paper-serif-mono template; 3-card feature rows; bullet slides; corner-docked logo; text drifting while read; invented UI mockups; CSS transform conflicts on GSAP targets.
QA:      Verify Frame 0 (non-black hero art), every scene midpoint, Elder S.T.A.R. moment portrait & quote readability, Thunder/Sky Palace frames, fair-play schematic alignment, end card hold & safe margins, loudness -14 LUFS +/- 1 LU, peak <= -1 dBTP.
