# Secret Realm Heist

**Pitch:** A top-down pixel-style Wuxia heist game where you sneak into secret realms, grab relics, and escape while an AI cultivator—**The Elder**—studies your habits and adapts between runs. Character models and art assets are flexible during prototyping.

---

## Core Mechanics

* **Adaptive AI ("The Elder"):** Tracks your routes and habits after each run, then repositions guards and places traps to counter them (e.g., tripwires along a consistently hugged wall).


* **No Chat:** Controls center on movement and abilities; The Elder signals its read through a single post-run line (e.g., *"You like the vents."*).


* **Fair Play:** Trap choices come from a fixed pool, and validation checks guarantee an escape path always exists.


* **Settings:** Kingdoms, jade palaces, sky temples, and similar Wuxia realms.


* **Modes:**
* **Daily Heist:** Shared map for all players.


* **Endless:** Continuous adaptation by The Elder.


* **Ghost:** Heist a realm defended against a friend's recorded habits.




* **Replay Hook ("One More Try"):** Losses feel readable—predictability gets punished, creating immediate motivation to bait and fool the AI on the next run.



---

## Planned Features & Constraints

* **Wuxia Kit & Survivability:** Abilities for stealing relics plus an HP buffer so a single hit does not end a run.


* **Relic Combat:** Stolen relics can be used to fight back; carry limit is **1 relic at a time**.


* **Guard Abilities:** Patrols have active guarding skills rather than basic sightlines alone.


* **Level Design:** Go beyond a Pac-Man-style maze (reference the layout from the picture provided in reference).


* **Presentation:** Include an opening intro; visual references are in the attached screenshot.



---

## Prototype Scope (2-Minute Demo)

* **Single Replayed Stage:** Keep one fixed realm so judges immediately see The Elder's counters stacking on corridors and shortcuts you favor.


* **Minimal Progression Rule:** Remember player habits across runs on that stage, and introduce **dash** on Stage 2 to demonstrate scaling without building the full system.



---

## Multi-Stage Progression (Post-Prototype)

* **Fixed Layouts:** Each stage keeps a deterministic map so routing adjustments and retries stay meaningful.


* **Persistent Memory:** The Elder's habit profile carries across realms, punishing early tendencies on later maps.


* **Carryover State:** Retain The Elder's memory, relics, unlocked tools (e.g., dash, pebbles), and best stage times.


* **Escalation Arc:**
1. **Early Stage:** Establishes baseline habits; The Elder counters your default route, pushing a style shift.


2. **Mid Stages:** Punishes old habits immediately while unlocking new tools—which The Elder then begins countering.


3. **Final Stage:** Deploys The Elder's cumulative profile from all prior stages as the payoff.