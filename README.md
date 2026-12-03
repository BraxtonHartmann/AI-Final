# Below the Surface

A two-player browser escape room for the CS 3810 AI capstone. Players work from separate equipment and control-room screens to escape a submerged research station.

The game includes a real-time two-player lobby, separate cooperative mazes, four puzzle systems, a timed escape finale, and consensual replay. Power, pressure, transmitter, and hatch repairs use randomized configurations. Primary controls alternate between roles, while both players repair the final hatch and exchange tools.

## Run locally

Requires Node.js 24 or later and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:5173. This command starts Vite on port 5173 and the Node.js lobby server on port 3001. Vite proxies Socket.IO traffic to the lobby server. Both ports must be available. Stop both processes with Ctrl+C.

For two players on one laptop, open the URL in a regular browser window and a private window, or use two different browsers. Each browser tab stores its private reconnect credential in sessionStorage. Duplicating an existing tab can copy that credential and reclaim the original player's seat, so use a fresh browser session for the second player.

The default setup runs locally. Public hosting and access from other devices require a deployment configuration. The backend binds to loopback. If changing the frontend origin, set CLIENT_ORIGIN on the server to its exact origin and adjust the Vite proxy target if the backend port changes. Public deployment requires HTTPS/WSS and a proxy that forwards Socket.IO traffic.

## Lobby walkthrough

1. In the first browser, choose **Create a room** and note the six-character code.
2. In the second browser, enter that code and choose **Join room**.
3. Choose **Equipment operator** in one browser and **Control room analyst** in the other. A claimed role becomes unavailable to the partner.
4. Choose **Ready up** in both browsers. **Enter station** becomes available only when both players have roles, are connected, and are ready.
5. Refresh one browser. Its seat and role return, and its ready status resets. Mark it ready again.
6. Choose **Enter station** to start the shared timer and enter the separate mazes. Navigate together to the first numbered stations and open the consoles. Equipment operates eight symbol-only breaker switches; Control reads two private instruction blocks.
7. Choose **Leave room** to release the seat. The remaining player returns to the lobby.

A third player receives a room-full message. Invalid codes produce a readable error. A disconnected seat is reserved for five minutes. A room expires after thirty minutes without an accepted state change. Restarting the backend clears all rooms. A reconnect then returns the player to room entry with an expiration message.

## Navigate the station

Before power is restored, each player sees only about 1¾ cells around their character, with walls and closed gates blocking sight. Light follows open corridors rather than showing through partitions; areas left behind go dark again. Complete the full power sequence to restore both mazes' lighting; partial progress and trips keep them dark. Puzzle panels and the movement controls remain readable. Start a normal run to see the dark opening, since later-puzzle testing skips already complete power.

A normal start uses the two approved 10×10 SVG mazes, with **Equipment at G1** and **Control at E1**. Columns run A–J and rows 1–10. Click the maze and use **WASD / arrow keys**, or the movement buttons. Step onto the current numbered station, then press **E**, **Enter**, or its **Open** button.

**Colored plates open matching gates in the other player's maze. Gates close immediately when the holder steps off, with no latching—even after someone crosses.** Round lettered markers are plates, bars are gates, and dashed colored bars are open gates. Players trade who holds and who moves:

| Before puzzle | Control holds | Equipment then holds | Paired stations: Equipment / Control |
| --- | --- | --- | --- |
| Power | Blue at C1 | Red at C3 | F3 / F3 |
| Pressure | Green at H1 | Gold at D7 | E6 / H4 |
| Transmitter | Purple at B10 | Cyan at H6 | H5 / H7 |
| Hatch | Pink at E8 | Orange at I10 | I9 / H9 |

For example, Control holds Blue while Equipment crosses the Blue gate and reaches Red. Equipment then holds Red while Control crosses its Red gate and reaches the power instructions. Once Control is across, Equipment can release Red and walk to the breaker panel. Coordinate before releasing each plate.

Equipment's stations are **Breaker panel → Pressure gauges → Transmitter panel → Hatch instructions**. Control's are **Breaker reset instructions → Pressure valve panel → Transmitter decoding instructions → Hatch release panel**. Completing each system opens the next progress seals. Use Continue or **Set next objective** to advance the objective, then navigate the next handoff.

**Back to station map** preserves puzzle progress. Refresh restores location and panel state; gates always reflect the partner's current plate occupancy. Routine wall, closed-gate, and progress-barrier collisions are silent: the character stays in place. Connection, session, server, and puzzle feedback remains visible. Movement pauses while a partner reconnects. After confirmed hatch release, the door-opening animation plays before the results screen; there is no final maze walk. Replay restores the original starts. Testing-only skips still land at open target stations, without latching any gate.

The source SVGs are preserved in `server/mazes/`; their exact walls are checked against `server/maze-layouts.ts`. Fixed layouts replace the earlier clearance/latching prototype. The main puzzles continue to randomize as documented below.

## First puzzle walkthrough

Equipment sees eight symbol-only switches with recessed metal mounts, animated chrome handles, symbol lighting, and pilot lamps. The panel briefly dips on a trip and its supply lights come online after restoration. Reduced-motion preferences disable these effects.

Control sees two private instruction blocks, each with a small completion lamp. Each new run selects one of six valid paths and differs from the preceding run. Start with every switch off and follow the analyst’s current instructions. One example is:

- Auxiliary startup — raise △, raise ≈, lower △, raise ○, raise ⊥, lower ≈.
- Airlock transfer — raise ◇, lower ○, raise △, lower ⊥, raise □, raise ≈.

Switches can be turned on and off repeatedly. A wrong move trips the panel. **Reset panel** returns every switch to off and restarts both instruction blocks. The lamp is red until the complete procedure is correct, then turns green automatically. There is no check-circuit button or step counter. Each analyst block lamp starts red and turns green after that block is completed. A trip or reset clears both block lamps, so the full procedure must be restarted. Accessible names describe the symbols for screen readers, while the visible panel uses symbols only.

Refresh restores current switch positions, sequence progress, and the selected path. Reset and retry keep the same path. A new game or testing jump selects a different path. **Continue to airlock** becomes available once power is restored. Puzzle actions use unique IDs and expected versions so an accepted request cannot toggle a switch twice when repeated.

## Jump directly to a puzzle while testing

Run `npm run dev` or `npm run dev:server` with NODE_ENV unset or set to development. After both players join and choose roles, use **Testing tools · skip to puzzle**, select a puzzle, and choose **Skip to puzzle**. Both players move together. Each jump starts a fresh run at that puzzle with its prerequisite systems completed. You can jump again from any puzzle without replaying the earlier ones.

The server enforces this development capability. Production startup and the default server factory disable it. The **Leave room** link sits beneath the station connection indicator in the header.

## Second puzzle walkthrough

Control operates six symbol-marked valves, each with **Closed**, **Half**, and **Full** positions. Equipment reads three needle gauges with red/amber/green zones, each chamber's safe band, and a private pipe diagram showing pressure change per valve notch. Each valve affects two chambers, so players coordinate adjustments and observe all three results.

1. **Equalize inner chambers.** Bring all three gauges into 47–53 kPa, then choose **Run pump**.
2. **Prepare outer airlock.** The outer circuit changes the pressure load. Bring A into 50–54, B into 55–59, and C into 52–56 kPa, then run the pump again.

There are six randomized starting configurations with different valve positions and pressure loads. Each new run uses a different configuration from the preceding one. Each stage has 3–5 valid valve combinations out of 729 (under 1%). First-stage solutions require at least three valve changes; stage two requires at least two more. The green bands and valve effects remain narrow and unchanged. Closing reverses a valve's contribution, and pressure changes only when a setting or stage changes.

Valve wheels and gauge needles animate smoothly between settings, with reduced-motion preferences respected. Each dial's green arc is its exact safe band. Red and amber are unsafe. Readings and safe-range text remain available alongside the needles. **All three needles must be in green, then Control presses Run pump. Completion is manual**, not automatic.

**Reset stage** restores the current stage's starting settings. During stage two, it returns to the accepted first-stage configuration and preserves that completed stage. Refresh restores the current stage and valve settings. Both players must remain connected to operate controls. An unsafe pump attempt produces an interlock message and preserves progress.

After both stages are complete, choose **Continue to transmitter**.

## Third puzzle walkthrough

Equipment operates the radio while Control reads a private relay directory and decoding key. Each run selects one of six relay/reply variants.

1. Equipment reports the **beacon identifier**. Control looks it up and supplies the matching frequency and antenna direction. Turn the **Coarse dial** (100 kHz per step) and **Fine dial** (10 kHz per step) by dragging clockwise/counterclockwise around each knob, pressing arrow keys, or using the −/+ buttons. Each knob rotates independently while both adjust the same frequency. Choose **Apply settings**, then **Locate relay**. No code is needed yet.
2. Equipment reads the received four-symbol **Relay challenge**. Control translates it with the private symbol key. Enter all four digits, apply, then **Send decoded challenge**.
3. Equipment reads the new **Rescue reply**. Control translates the symbols, rearranges the digits using its displayed position order, and adds the displayed shift to each digit, wrapping 10 to 0. Keep leading zeroes. Apply the resulting code and choose **Transmit distress packet**.

For example, translated digits 2, 7, 0, 5 with order 3 → 1 → 4 → 2 and shift 1 become 1368. Use your run's actual key and rules.

A wrong transmission preserves completed stages. **Reset stage** restores the current checkpoint's frequency/direction and clears the code. Refresh restores applied settings, the current reply, and completed stages. Unsaved changes are local drafts. Both players must be connected to operate the radio. Successful rescue acknowledgment enables **Continue to hatch**. Frequencies and protocols are fictional game settings.

## Final hatch and replay walkthrough

Before the keypad unlocks, both players repair their maintenance panels:

1. **Access stage:** Equipment starts with the screwdriver and wrench; Control starts with wire cutters. Equipment opens their panel, deposits the screwdriver in the shared transfer box, and Control collects it to open their own panel.
2. **Repair stage:** Each player reads their partner’s isolation-switch settings, wire color, and coupling symbol from a private maintenance record. Pass the cutters to isolate and cut the correct wire on each side, then share the wrench to secure both couplings. Tools are reusable, the box holds one at a time, and either player can retrieve its contents. A wrong or unsafe cut or wrong coupling trips the local interlock; **Reset repair interlock** preserves open covers, tools, and completed wire repairs. Completed repairs remain saved through keypad resets and reconnects.

Both repair stages must finish before the existing code, arming, and release sequence becomes available. Tool transfers and repairs require both players connected and their objective consoles open. Each run selects one of six server-side repair configurations. Both players’ isolation patterns, wire colors, and coupling symbols change from the preceding run. Resetting or reconnecting keeps the current instructions; replay and testing skips select a new configuration. Tool starting positions and the final code sequence remain unchanged.

Equipment reads the ordered plate **Triangle → Wave → Anchor → Ring** and uses its private maintenance legend to guide Control to code **4826**. Control can type the code or use the on-screen keypad, then choose **Authorize release**. A wrong code gives both players rejection feedback and permits another attempt.

Each player then arms their own side. Control chooses **Release hatch** once both sides are armed. Both players must be connected. Refreshing or disconnecting withdraws the affected player's arm, so that player must arm again after returning. Authorization remains saved. **Reset keypad and arms** clears the code authorization and both arms without losing earlier systems.

A shared timer starts on **Enter station** and stops when the server accepts **Release hatch**. The door opens before **You escaped** appears with the final completion time; there is no return to the maze. Reduced-motion users go directly to results. Refresh preserves the recorded time; replay or a testing skip starts a fresh timer. Time includes partner disconnections, and testing skips measure only the new testing run. Each can choose **Play again** or cancel their request. Once both agree, they return to the same room's lobby with their seats and roles retained. All puzzle progress and readiness reset, and the players can switch roles before starting again. A disconnected player's replay vote is withdrawn.

Run identifiers rotate when a run resets through replay, leaving, or seat expiration. The server rejects commands tagged for the previous run, preventing a delayed action from affecting the next game. The browser automatically includes the current identifier on puzzle and transition requests.

## Four-puzzle roles

| Puzzle | Equipment room | Control room |
| --- | --- | --- |
| Restore power | Operate eight symbol-only breakers | Read two private instruction blocks |
| Drain the airlock | Read three gauges and pipe diagram | Operate six three-position valves and pump |
| Send a distress signal | Tune the radio and send packets | Read relay directory, symbol key, and decoding rules |
| Release the hatch | Repair own panel, exchange tools, guide partner, and read final code clues | Repair own panel, exchange tools, guide partner, and operate keypad/release |

## Architecture

```mermaid
flowchart LR
    A[Equipment browser] <-->|Same-origin Socket.IO proxy| V[Vite development server]
    B[Control browser] <-->|Same-origin Socket.IO proxy| V
    V <-->|Socket.IO| S[Node.js lobby server]
    S --> L[Lobby rules and in-memory rooms]
```

- `src/` contains the React interface and reconnecting Socket.IO client.
- `shared/protocol.ts` defines messages and public room snapshots.
- `server/lobby.ts` owns room capacity, roles, readiness, expiration, session ownership, and authorized puzzle actions.
- `server/navigation.ts` validates maze steps, hold-only colored gates, and station access.
- `server/maze-layouts.ts` contains the approved geometry and gate/plate/station placements; `server/mazes/` preserves the original SVGs.
- `server/power.ts` implements the deterministic breaker rules and builds role-specific puzzle views.
- `server/pressure.ts` derives pressure from valve settings, enforces the pump interlock, and filters readings and controls by role.
- `server/transmitter.ts` selects relay/reply variants, validates three checkpointed exchanges, and filters decoding material by role.
- `server/hatch.ts` validates tool ownership, the shared one-slot transfer box, two repair stages, private partner instructions, code authorization, individual arming, and release.
- `server/server.ts` validates network requests, limits actions per connection and room-entry attempts per address, and sends room snapshots only to their members.
- `tests/` contains rule, transport, and browser tests.

Room codes permit joining open seats. Separate random credentials authorize seat recovery. Public snapshots omit those credentials. The server validates role ownership, puzzle versions, and allowed actions. Each connected player receives a separately filtered snapshot. In-memory storage supports one server process. State-changing lobby setters are idempotent where applicable, snapshots carry increasing revisions, and puzzle actions are deduplicated across reconnects.

## Verification

```bash
npm test
npm run build
npm run lint
npx playwright install chromium
npm run test:e2e
npm audit
```

The build checks frontend and backend TypeScript and produces frontend assets in dist. Production serving and deployment are pending. To preview the built frontend, start the backend with `CLIENT_ORIGIN=http://localhost:4173 npm run dev:server` in one terminal and run `npm run preview` in another. Stop the development backend first so port 3001 is available.

Maze tests compare the supplied SVG walls, exercise all eight gates closing after release and crossing, and exhaustively verify reachable joint states can finish. Raw lobby/transport checks cover station occupancy, movement replay protection, reconnect, and server-recorded completion timing and release ending the run. Browser tests execute the actual four handoffs and the complete maze/puzzle/escape/replay route.

Rule tests cover capacity, role ownership, ready/start gates, private recovery, readiness reset, expiration, and room isolation. Transport tests connect actual Socket.IO clients to verify competing role claims, unauthorized actions, malformed requests, and credential-based seat recovery. Power tests cover the twelve-action solution, on/off loops, wrong inputs, reset, hidden progress, private instruction blocks, stale requests, duplicate actions, partner disconnection, and refresh recovery. Pressure tests enumerate all 729 valve settings for both stages of all six configurations, verify bounded readings and solvability, and check safe pumping, checkpoint reset, randomized starts, private views, reconnects, and completion. Transmitter tests solve all six relay/reply variants, reject incorrect settings and packets, preserve checkpoints, verify private decoding material, and cover stage gates, malformed settings, duplicate IDs, stale versions, and reconnect recovery. Hatch and replay tests cover mandatory repairs, tool ownership and transfer, local trip recovery, private partner guides, malformed tool inputs, duplicate transfers, code rejection, authorization, individual arming, premature release, disconnect disarming, private manual delivery, replay cancellation and agreement, and stale requests from a completed run. Playwright tests exercise the lobby and all four puzzles in separate Chromium contexts, reject a third player, synchronize outcomes, verify a replay can start again, and check keyboard interaction and narrow-screen overflow.

The December 3 dependency scan and remediation are documented in [reports/security/README.md](reports/security/README.md), with before/after audit JSON. The initial five high-severity affected-package findings (two advisories) were fixed by patching the networking dependencies, including a scoped Engine.IO-client WebSocket override. The full post-fix audit reports zero known vulnerabilities. This is a dependency scan, not a complete security audit.

On December 3, the project owner confirmed that local setup works. The latest AI-run verification passed 48 rule/transport tests, build, and lint. All 12 Chromium browser cases were verified across the stable full run and the corrected scroll-test rerun; details are in the security record. Independent source-code review, screen-reader review, and broader Chrome/Firefox/Safari verification remain to be recorded. The complete accessibility and security reviews described in SPEC.md remain capstone milestones.

## Capstone records

- [SPEC.md](SPEC.md): scope, architecture, and acceptance criteria.
- [PROMPT_LOG.md](PROMPT_LOG.md): requests, decisions, actual checks, and remediation.
- [Reflection report](output/pdf/Below_the_Surface_Reflection_Draft.pdf): six-page PDF; editable content and generator are in [reports/](reports/).
- [Dependency security record](reports/security/README.md): scan findings, fixes, and before/after evidence.

The project owner reports the presentation is complete. The final presentation files and gameplay recording are not currently tracked here; include them or their submission links when packaging the course deliverables. The classroom repository is the primary remote, with the original repository retained as a backup. Automated CI, public deployment, and the remaining broader review work are not claimed as completed.

The interface loads Barlow fonts from Google Fonts and falls back to Arial when unavailable. The station illustration is drawn with CSS.
