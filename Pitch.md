## Inspiration

Growing up on Wuxia and Xianxia stories, some of our favorite scenes were never loud battlefield clashes—they were tense midnight infiltrations into forbidden sect pavilions where two clever cultivators race for the same treasure, lay traps, and bluff each other over which scroll is real. We wanted to capture that *cat-and-mouse relic heist* inside a crisp 16-bit isometric browser game where every round feels like a fresh mind game instead of a memorized puzzle.

In most stealth games, the moment you learn a patrol route, the tension disappears—the map becomes a static obstacle course you solve once and repeat on autopilot. **What if the realm itself remembered how you play?**

## What It Does

**Secret Realm Heist** is a fast-paced Wuxia infiltration game where you don't just steal a sacred relic and escape—you outwit two living rivals at once:

- **A Rival Cultivator** racing you in real time for the very same treasure across floating sanctums (*Abyssal Sanctum* and *Sky Palace*), turning every heist into a high-stakes sprint of timing, stealth, and sabotage.
- **The Elder**, an adaptive sect master watching silently from the shadows. Every run, The Elder studies your habits—whether you hug stone railings, dash across arched bridges, slip along cliff ledges, or repeat the same winning path—and reshapes the realm on the very next run by shifting sentinels and stringing traps right where you feel safest.

No long lore dumps. No chat boxes. Just one chilling whisper from The Elder after every run that proves it read your mind:

> *"You cling to the stone railings like a shadow. Watch for blood-silk wire."*

Armed with **Qi Strike**, **Shadow Veil** stealth, and **Relic Thunder**, your goal isn't just to survive the realm—it's to **bait The Elder into expecting one move, then beat it with another.**

## How We Built It

We built the entire game around one design rule: **every loss must feel readable, fair, and immediately fuel "one more try."**

1. **Smallest Playable Heist First:** Before adding atmosphere or polish, we locked in the core loop—sneak in, grab the relic, survive the escape, and reset in seconds—across two distinct multi-route realms with risky shortcuts, flanking ledges, and central bridges.
2. **Readable Stealth & Guard Awareness:** Sentinels combine patrolling sight cones with close-range footstep awareness (which **Shadow Veil** bypasses). A guard detects a cultivator at position $\mathbf{p}$ from guard position $\mathbf{g}$ with facing unit vector $\hat{\mathbf{f}}$ when both distance and field-of-view conditions hold:

$$\|\mathbf{p} - \mathbf{g}\| \le R_{\text{vision}} \quad \text{and} \quad \frac{(\mathbf{p} - \mathbf{g}) \cdot \hat{\mathbf{f}}}{\|\mathbf{p} - \mathbf{g}\|} \ge \cos(\theta_{\text{fov}})$$

3. **Habit Profiling & Counter Selection:** At the end of each run, the game summarizes your movement tendencies (ledge flanks, bridge shortcuts, wall-hugging, and repeated hot tiles) and selects a targeted counter for The Elder—either repositioning a sentinel's patrol or placing a Bell-Stun, Mire-Bind, or Blood-Silk trap.
4. **Mathematical Fair-Play Guarantee:** An adaptive opponent only feels thrilling if it never cheats. Before The Elder commits any new counter layout $L$, the game verifies that a valid navigable path still exists from the entrance ($S$) to the relic ($R$) and out to the exit ($E$):

$$\exists\, \pi_1(S \to R \mid L) \;\land\; \exists\, \pi_2(R \to E \mid L)$$

If a counter would ever seal off the realm, it is rejected automatically—guaranteeing that every escalated run remains winnable by a sharper route.

## Challenges We Ran Into

- **Smart vs. Unfair Adaptation:** Early versions of The Elder stacked too many traps too quickly, turning clever counterplay into a frustrating wall. Capping active counters and enforcing the path-solvability check transformed frustration into a fair duel of wits.
- **Instant Readability Without Clutter:** In a fast heist with patrolling sentinels, a racing rival, and newly placed traps, players need to understand *why* they were caught in under a second. Tuning guard sight cones, hit feedback, and The Elder's single post-run line took constant iteration to keep the screen clean and tense.
- **Designing Real Choices, Not Linear Corridors:** An adaptive adversary is pointless if a map only has one hallway. Crafting floating realms with genuine risk-reward trade-offs—fast exposed bridges vs. narrow cliff ledges vs. guarded plazas—was essential so both the player and The Elder have meaningful moves to make.

## What We Learned

- **Players love being outsmarted—when they can see how it happened.** The moment a player reads The Elder's one-liner and realizes *"Wait, it actually trapped the exact ledge I used last round!"*, the game stops feeling like a solo puzzle and starts feeling like a rivalry.
- **Clarity beats complexity.** Stripping away menus, dialogue trees, and bloated mechanics let the core mind game shine within the first 30 seconds of play.
- **Constraints sharpen creativity.** Building for a tight, replayable heist loop forced every single tile, ability, and trap to earn its place—turning a simple stealth premise into a game that makes you say, *"Okay, one more run—this time I'll fool The Elder."*

---

*Think you're unpredictable? Step into the Abyssal Sanctum, claim the relic, and see how many runs it takes before The Elder learns your footsteps.*