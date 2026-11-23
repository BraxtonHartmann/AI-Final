# Below the Surface

A two-player browser escape room for the CS 3810 AI capstone. Players work from separate equipment and control-room screens to escape a submerged research station.

The current build includes the real-time two-player lobby and all four initial puzzles, followed by a shared escape outcome and consensual replay. The four-puzzle plan alternates primary controls so each player operates two systems. The full initial gameplay flow is playable. Difficulty will be increased after the initial flow is built.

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
6. Choose **Enter station**. The operator sees four breaker switches. The analyst sees a wiring diagram and a damaged-circuit warning.
7. Choose **Leave room** to release the seat. The remaining player returns to the lobby.

A third player receives a room-full message. Invalid codes produce a readable error. A disconnected seat is reserved for five minutes. A room expires after thirty minutes without an accepted state change. Restarting the backend clears all rooms. A reconnect then returns the player to room entry with an expiration message.

## First puzzle walkthrough

Equipment sees eight symbol-only switches. Control sees two private instruction blocks, each with a small completion lamp. Each new run selects one of six valid paths and differs from the preceding run. Start with every switch off and follow the analyst’s current instructions. One example is:

- Auxiliary startup — raise △, raise ≈, lower △, raise ○, raise ⊥, lower ≈.
- Airlock transfer — raise ◇, lower ○, raise △, lower ⊥, raise □, raise ≈.

Switches can be turned on and off repeatedly. A wrong move trips the panel. **Reset panel** returns every switch to off and restarts both instruction blocks. The lamp is red until the complete procedure is correct, then turns green automatically. There is no check-circuit button or step counter. Each analyst block lamp starts red and turns green after that block is completed. A trip or reset clears both block lamps, so the full procedure must be restarted. Accessible names describe the symbols for screen readers, while the visible panel uses symbols only.

Refresh restores current switch positions, sequence progress, and the selected path. Reset and retry keep the same path. A new game or testing jump selects a different path. **Continue to airlock** becomes available once power is restored. Puzzle actions use unique IDs and expected versions so an accepted request cannot toggle a switch twice when repeated.

## Jump directly to a puzzle while testing

Run `npm run dev` or `npm run dev:server` with NODE_ENV unset or set to development. After both players join and choose roles, use **Testing tools · skip to puzzle**, select a puzzle, and choose **Skip to puzzle**. Both players move together. Each jump starts a fresh run at that puzzle with its prerequisite systems completed. You can jump again from any puzzle without replaying the earlier ones.

The server enforces this development capability. Production startup and the default server factory disable it. The **Leave room** link sits beneath the station connection indicator in the header.

## Second puzzle walkthrough

Control operates six symbol-marked valves, each with **Closed**, **Half**, and **Full** positions. Equipment reads three gauges, each chamber's safe band, and a private pipe diagram showing pressure change per valve notch. Each valve affects two chambers, so players coordinate adjustments and observe all three results.

1. **Equalize inner chambers.** Bring all three gauges into 47–53 kPa, then choose **Run pump**.
2. **Prepare outer airlock.** The outer circuit changes the pressure load. Bring A into 50–54, B into 55–59, and C into 52–56 kPa, then run the pump again.

There are six randomized starting configurations with different valve positions and pressure loads. Each new run uses a different configuration from the preceding one. All configurations have validated solutions. Closing reverses a valve's contribution, and pressure changes only when a setting or stage changes.

**Reset stage** restores the current stage's starting settings. During stage two, it returns to the accepted first-stage configuration and preserves that completed stage. Refresh restores the current stage and valve settings. Both players must remain connected to operate controls. An unsafe pump attempt produces an interlock message and preserves progress.

After both stages are complete, choose **Continue to transmitter**.

## Third puzzle walkthrough

Equipment operates the radio while Control reads a private transmission chart. Control identifies the **Rescue** service and reads out **5.6 MHz**, **west**, and signal code **7314**. Equipment selects those values, chooses **Apply settings**, then **Transmit applied settings**.

The radio starts at 4.2 MHz/north with an unset code. An incorrect transmission gives both players a **No acknowledgment** message and allows another attempt. **Reset radio** restores the initial settings while retaining completed power and drainage. The radio transmits the last applied configuration. Unsaved form edits are drafts, and only applied settings return after a refresh. Signal codes contain exactly four digits.

A correct transmission gives both players a rescue acknowledgment and locks the radio. Choose **Continue to hatch** to enter the final puzzle. The frequencies and codes are fictional game settings for this first version.

## Final hatch and replay walkthrough

Equipment reads the ordered plate **Triangle → Wave → Anchor → Ring** and uses its private maintenance legend to guide Control to code **4826**. Control can type the code or use the on-screen keypad, then choose **Authorize release**. A wrong code gives both players rejection feedback and permits another attempt.

Each player then arms their own side. Control chooses **Release hatch** once both sides are armed. Both players must be connected. Refreshing or disconnecting withdraws the affected player's arm, so that player must arm again after returning. Authorization remains saved. **Reset keypad and arms** clears the code authorization and both arms without losing earlier systems.

Both players see **You escaped**. Each can choose **Play again** or cancel their request. Once both agree, they return to the same room's lobby with their seats and roles retained. All puzzle progress and readiness reset, and the players can switch roles before starting again. A disconnected player's replay vote is withdrawn.

Run identifiers rotate when a run resets through replay, leaving, or seat expiration. The server rejects commands tagged for the previous run, preventing a delayed action from affecting the next game. The browser automatically includes the current identifier on puzzle and transition requests.

## Four-puzzle roles

| Puzzle | Equipment room | Control room |
| --- | --- | --- |
| Restore power | Operate breakers | Read wiring diagram |
| Drain the airlock | Read three gauges and pipe diagram | Operate six three-position valves and pump |
| Send a distress signal | Operate transmitter | Read transmission chart |
| Release the hatch | Read status and maintenance instructions | Operate keypad and release |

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
- `server/power.ts` implements the deterministic breaker rules and builds role-specific puzzle views.
- `server/pressure.ts` derives pressure from valve settings, enforces the pump interlock, and filters readings and controls by role.
- `server/transmitter.ts` checks radio settings, handles unanswered/acknowledged transmissions, and keeps the chart separate from the applied settings.
- `server/hatch.ts` validates code authorization, individual arming, release, and role-specific maintenance instructions.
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

Rule tests cover capacity, role ownership, ready/start gates, private recovery, readiness reset, expiration, and room isolation. Transport tests connect actual Socket.IO clients to verify competing role claims, unauthorized actions, malformed requests, and credential-based seat recovery. Power tests cover the twelve-action solution, on/off loops, wrong inputs, reset, hidden progress, private instruction blocks, stale requests, duplicate actions, partner disconnection, and refresh recovery. Pressure tests enumerate all 729 valve settings for both stages of all six configurations, verify bounded readings and solvability, and check safe pumping, checkpoint reset, randomized starts, private views, reconnects, and completion. Transmitter tests verify exact rescue settings, unanswered attempts, resets, private chart delivery, stage gates, malformed settings, duplicate IDs, stale versions, and reconnect recovery. Hatch and replay tests cover code rejection, authorization, individual arming, premature release, disconnect disarming, private manual delivery, replay cancellation and agreement, and stale requests from a completed run. Playwright tests exercise the lobby and all four puzzles in separate Chromium contexts, reject a third player, synchronize outcomes, verify a replay can start again, and check keyboard interaction and narrow-screen overflow.

Automated checks are AI-run evidence. Project-owner code review, keyboard and screen-reader review, and manual Chrome/Firefox/Safari verification remain to be recorded. The complete accessibility and security reviews described in SPEC.md remain capstone milestones.

## Capstone records

[SPEC.md](SPEC.md) defines the working scope and acceptance criteria. [PROMPT_LOG.md](PROMPT_LOG.md) records prompts, decisions, checks, and remediation. The presentation, reflection PDF, CI pipeline, and final reproducible deployment are future milestones.

The interface loads Barlow fonts from Google Fonts and falls back to Arial when unavailable. The station illustration is drawn with CSS.
