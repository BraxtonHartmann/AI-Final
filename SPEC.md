# Co-op Escape Room

## Purpose and status

Build a two-player browser escape room for the CS 3810 Applied Generative AI capstone, primarily under Track A, Web Design & Interactive Applications. Players receive different information and must communicate to escape a submerged research station.

This is the initial specification, dated November 16, 2026. The browser platform, co-op concept, and React stack were discussed with the project owner. The underwater setting, puzzle rules, recovery policy, and scope below are working proposals to review during development. The current build includes the two-player lobby and all four initial puzzles, a shared escape outcome, and two-player replay. Broader validation and capstone packaging remain pending. The project owner expanded the plan to four puzzles so each player operates two systems. The initial power difficulty revision uses a longer symbol-only on/off procedure. Further difficulty tuning remains subject to playtesting.

## Players and experience

Two players open the website on separate devices. One creates a room and shares a short room code. The second joins, and the players take the equipment and control-room roles. Each player sees information and controls specific to their role.

The intended first playthrough was initially approximately 5–10 minutes; exploration adds travel and this estimate needs playtesting. Players communicate in person or through a voice call they arrange. The experience uses a 2D illustrated control-panel interface with keyboard-operable controls. Mistakes produce feedback and allow another attempt. Completion of one puzzle unlocks the next. Apply, submit, reset, and in-puzzle stage updates must not move focus to the puzzle heading or jump the page back to the top. Initial puzzle focus uses preventScroll, and outcomes remain announced through live status messages.

## Station exploration

Each player explores a different project-owner-supplied 10×10 maze. Equipment uses maze seed 333881122, starting at G1. Control uses seed 483626146, starting at E1. The source layouts retain exit tiles at H10, but final release now completes the run without another maze traversal. Coordinates use columns A–J left to right and rows 1–10 top to bottom. Original SVGs live in server/mazes; normalized walls and passage graphs are in server/maze-layouts.ts. All original walls are preserved. The approved mazes are fixed; the main puzzles retain their existing randomized variants.

Before power is fully restored, each maze has a compact field of view reaching at most 1¾ cells from the character's center. Rays stop at the existing maze walls, closed colored gates, and closed progression seals; the light does not bend around corners. An inner clear area fades toward the range limit. Unseen areas, including areas left behind, are dark again rather than stored as explored history. This reuses the existing own-maze geometry without a separate visibility dataset or new maze progression rules.

Both players' illumination still follows the server-derived lightsOn flag from actual power completion. Partial sequences, trips, resets, and fresh power runs stay dark. Restoration fades away the fog and reveals the full map for both players before the next puzzle transition. Later testing skips that complete power begin lit. Powered maps stop recalculating visibility while moving; objective text and controls remain readable outside the fog. Reduced-motion preferences remove the reveal transition. This is visual occlusion, not a new authorization boundary or collision rule.

WASD and arrow keys move one cell, with on-screen buttons for touch. Movement controls stay visually steady while requests are in flight. Players must stand on their current numbered station and press E, Enter, or its named Open button. Back to station map preserves puzzle state. Refresh restores position and panel access. Movement pauses during partner disconnects. Panels preserve the no-forced-page-scroll policy.

| System | Equipment station | Control station |
| --- | --- | --- |
| Power | F3 — Breaker panel | F3 — Breaker reset instructions |
| Pressure | E6 — Pressure gauges | H4 — Pressure valve panel |
| Transmitter | H5 — Transmitter panel | H7 — Transmitter decoding instructions |
| Hatch | I9 — Hatch instructions | H9 — Hatch release panel |

Colored plates control matching gates in the partner's maze. Each gate sits on an existing passage boundary. It opens only while the partner occupies its matching plate and any prerequisite system is complete. It closes immediately on release, even after someone has crossed. There is no latch, permanent gate checkpoint, or teleportation. Boundary gates cannot close around an avatar inside a cell.

| Color / letter | Pressure plate | Partner gate |
| --- | --- | --- |
| Blue / B | Control C1 | Equipment J2–I2 |
| Red / R | Equipment C3 | Control D3–E3 |
| Green / G | Control H1 | Equipment E4–D4 |
| Gold / Y | Equipment D7 | Control G3–G4 |
| Purple / P | Control B10 | Equipment F7–G7 |
| Cyan / C | Equipment H6 | Control H5–H6 |
| Pink / M | Control E8 | Equipment J6–J7 |
| Orange / O | Equipment I10 | Control H8–H9 |

Four handoffs lead to the paired puzzle stations. Control first holds Blue so Equipment can reach Red. Equipment holds Red while Control crosses to its power station, then Equipment returns to its own power station. The same pattern repeats with Green/Gold, Purple/Cyan, and Pink/Orange. Plates use side branches of the actual mazes. Color letters, position labels, held-state text, and solid/dashed gate bars supplement color.

Separate progress seals keep the puzzle order. Power unlocks Equipment E4–D4 and Control F3–F2; pressure unlocks Equipment F7–G7 and Control H4–I4; rescue acknowledgment unlocks Equipment J6–J7 and Control H7–H8. Continue or Set next objective closes both panels while retaining positions. Accepted hatch release ends the run and freezes its server-recorded completion time. Clients show a dedicated door-opening sequence before results and replay; they do not return to the maze. Replay returns to the lobby and resets positions and plate state for a fresh run.

The server validates movement, walls, plate ownership, current partner position, progression, station occupancy, session ownership, connectivity, and run identity. Snapshots contain only the player's own maze and role-specific puzzle information. Movement IDs deduplicate accepted steps and reject reuse for another direction. Movement has a separate 600-per-minute connection budget, preserving the 120-per-minute puzzle budget; the run allows 4096 accepted movement commands. Development skips place both players directly at their current open stations with prerequisites completed. Skips never latch or permanently open colored gates.

The implemented movement rules are exhaustively checked across reachable joint states, including puzzle progress, with no unrecoverable states. The proof assumes orthogonal single-cell movement, boundary gates, and solvable puzzles at paired stations. Integration tests still cover actual network input, panel access, reconnect, exit, and replay behavior. Project-owner playtesting, broader browser/accessibility review, and final capstone packaging remain pending.

## Initial scope

- One station scenario with four sequential puzzles, alternating the primary operating player.
- Two players per room, with one seat per role.
- Room creation, joining, role selection, ready status, and starting a session.
- Server-validated actions and role-specific state updates.
- Recovery after temporary disconnection or browser refresh.
- A shared escape outcome and an option to replay after both players agree.
- Responsive layouts, with desktop and laptop play as the primary demo target and usable controls on narrow screens.

Accounts, matchmaking, built-in voice chat, additional rooms, 3D movement, and AI-generated puzzles are deferred beyond the initial scope. A countdown is also deferred while puzzle difficulty is evaluated.

## Puzzle design

### 1. Restore power

Equipment operates eight symbol-only switches. Descriptive symbol names are provided only as accessible labels. Control receives two private instruction blocks containing twelve ordered on/off actions. Both blocks remain visible throughout the puzzle, with no per-step highlighting or progress count. Each analyst block has a small completion lamp that turns green at the end of that block. A trip or reset clears both block lamps. These indicate completion within the current attempt, without saving an intermediate checkpoint.

All switches start off. The server selects one of six valid symbol-mapped procedures per run. One example is:

- Auxiliary startup — raise △, raise ≈, lower △, raise ○, raise ⊥, then lower ≈.
- Airlock transfer — raise ◇, lower ○, raise △, lower ⊥, raise □, then raise ≈.

Two of the eight symbols are distractors in each path. The unused symbols vary with the selected path. Every click toggles a switch, including switches already on. The server tracks the full ordered procedure separately from the current switch positions. An incorrect action trips the circuit and requires Reset panel, which clears both positions and procedure progress. This retains the initial reset-on-error behavior as the selected feedback policy for this iteration.

A red lamp indicates an unfinished or tripped procedure, and green indicates restored power. Each analyst block lamp is red until its block is complete, then green. Text and accessible status announcements accompany the lamp. The final correct action automatically turns the lamp green and unlocks continuation. There is no check-circuit button, intermediate checkpoint, or visible sequence-progress counter. Only Control receives the two instruction blocks. Neither role receives the internal progress index.

The breaker panel uses recessed metallic switch mounts, chrome grips, eased physical handle motion, illuminated symbols, and individual pilot lamps. A wrong move produces one brief panel brightness dip and a steady tripped indication. Full restoration softly lights the panel's supply bank and faceplate; this is cosmetic feedback, not a step counter or extra acceptance test. Instruction-block lamps retain their server-defined completion boundaries. All effects respect reduced-motion preferences.

Puzzle actions require Equipment, an active session, and both players connected. Accepted action IDs and version checks prevent a duplicated switch request from toggling twice, including after reconnects. A temporary disconnect or refresh preserves positions and sequence progress. Reset restarts the entire twelve-action sequence with the same path. Refresh and reconnect also preserve the path. Starting a new game or using the testing skip tool chooses a different path from the preceding run. Selection uses server-side randomness, and the path identifier stays private to the server.

### Balanced player responsibilities

| Puzzle | Primary controls | Partner information | Status |
| --- | --- | --- | --- |
| 1. Restore power | Equipment room | Control-room wiring diagram | Implemented |
| 2. Drain the airlock | Control room | Equipment-room pressure gauges | Implemented |
| 3. Send a distress signal | Equipment room | Control-room transmission chart | Implemented |
| 4. Release the hatch | Control room | Equipment-room status and maintenance instructions | Implemented |

Room identities stay the same throughout the game. Operating and guiding responsibilities alternate. Both players participate in every puzzle, and each has the primary controls in two. The transmitter follows the alternating split. The hatch completes the requested operating-role balance.

### 2. Drain the airlock

After restoring power, either connected player can continue to the airlock. Control operates six symbol-marked valves with Closed, Half, and Full positions and the pump. Equipment receives three analog-style pressure gauges with moving needles, red/amber/green zones, separate safe bands for each chamber, and a private pipe diagram showing how one valve notch affects the chambers. Numerical gauges, target bands, and pipe effects are private to Equipment. Valve positions are private to Control.

The puzzle has two stages. Equalize inner chambers targets 47–53 kPa in all three chambers. Once all gauges are safe, Control runs the pump, completing the first stage and opening the outer circuit. Prepare outer airlock changes the pressure load and targets A at 50–54, B at 55–59, and C at 52–56 kPa. A second safe pump action completes drainage. An unsafe pump action is rejected without changing state.

Each notch changes two chambers. Triangle changes A/B by −8/+6 kPa, Circle changes B/C by −7/+5, Diamond changes A/C by +6/−8, Square changes A/C by −5/−4, Waves changes B/C by +4/+6, and Star changes A/B by +5/−4. Closed is zero notches, Half one, and Full two. Closing reverses the contribution. Pressure is derived from valve positions and the selected stage load, with no time-based drift.

The server selects one of six prevalidated starting configurations per run. Each determines starting positions and pressure loads for both stages. Consecutive runs avoid repeating the same configuration. Reset and reconnect preserve it. Every configuration has 3–5 valid valve settings per stage out of 729 possibilities, and all settings keep readings within 0–100 kPa. Green bands and valve effects stay unchanged. Every first-stage solution requires changes to at least three initial valve positions. Every second-stage solution differs from every accepted first-stage setting in at least two valve positions; stages have no shared valid setting. Multiple solutions are accepted whenever all three gauges satisfy their green bands.

Gauge faces use a 270-degree 0–100 kPa scale, with green exactly matching the inclusive server-side safe range. Amber covers nearby unsafe values and red covers values farther outside it. Numeric readings, target labels, condition text, and semantic meters supplement the visual needles. Needles and valve wheels use smooth eased transitions between settings; a rim marker makes wheel rotation clear. Reduced-motion preferences disable these transitions. All three needles being green does not advance automatically: Control must press Run pump, and the server accepts only when all three current readings are in range.

Reset stage restores that stage's starting positions. Stage one starts from the randomized configuration. Entering stage two saves the accepted first-stage valve positions as its checkpoint. Resetting stage two preserves the completed first stage. Refresh restores the stage, current settings, and checkpoint. Controls pause during a partner disconnect. Leaving, replay, or testing skip begins a fresh run.

The puzzle retains role authorization, expected versions, action-ID deduplication, runtime validation, and filtered snapshots. A valid second pump locks the completed puzzle and enables Continue to transmitter. The testing skip tool prepares both pressure stages through the same rules when selecting a later puzzle.

### 3. Send a distress signal

After draining the airlock, either player can continue to the transmitter. Equipment operates a radio with two spinning frequency dials, antenna direction, a four-digit packet field, Apply settings, and stage-specific transmit actions. Control receives a private six-relay directory and decoding references. The server selects one of six relay/reply configurations for each run, avoiding the previous selection. Reset and reconnect retain the configuration.

1. Identify relay — Equipment reads its beacon identifier. Control matches it to the directory and supplies the frequency and direction. Frequencies range from 4.00–8.00 MHz in 10 kHz increments. The coarse dial moves 100 kHz and the fine dial moves 10 kHz. Both support pointer dragging, arrow keys, and increment/decrement buttons. Locate relay checks the applied frequency and direction without requiring a packet code.
2. Decode challenge — Only Equipment sees the four-symbol relay challenge. Only Control sees the randomized symbol-to-digit key. Control translates the reported symbols left to right. Equipment sends the resulting four digits to establish contact.
3. Decode rescue reply — Equipment receives a different four-symbol reply. Control receives an ordering rule that rearranges the four translated digits, followed by an addition of 1–3 to each digit, wrapping modulo ten. Leading zeroes must be retained. The correct packet, frequency, and direction receive rescue acknowledgment.

Each completed exchange creates a checkpoint. Reset stage restores the frequency and antenna accepted at stage entry and clears the packet code, retaining completed exchanges. Wrong transmissions produce No acknowledgment and preserve the current stage and checkpoint. Applied settings survive refresh; unsaved dial/form edits remain local drafts. The server keeps the configuration, checkpoint, and solution private and sends each role only its own directory/key or beacon/message/settings.

All three exchanges require Equipment, both connected players, matching versions and run identifiers, and unique action IDs. Completion locks the transmitter and unlocks Continue to hatch. The testing skip tool completes all three exchanges through the normal rules when selecting the hatch. The radio uses ridged metal tuning knobs with independent animated pointers and circular dragging (clockwise increases; counterclockwise decreases), an amber glass frequency display, a raised transmit button, and three checkpoint lamps driven by confirmed server stages. Text accompanies lamp colors and reduced-motion preferences disable transitions. These frequencies and radio protocols are fictional game mechanics. Six authored variants are the current replay pool; further difficulty tuning remains subject to playtesting.

### 4. Release the hatch

Before code entry, the hatch has two server-authoritative repair stages. Stage one requires both maintenance covers open using the shared screwdriver. Equipment starts with screwdriver and wrench; Control starts with wire cutters. The one-slot transfer box accepts only a tool owned by the depositor. Either player can collect its contents. Tools never disappear or get consumed, and ownership plus contents persist across reconnects. Session, console, connectivity, run-ID, action-ID, and version checks apply to all repair and transfer actions.

Stage two requires each player to set three symbol-marked isolation switches, cut the correct colored wire with the cutters, and secure the correct marked coupling with the wrench. A player receives only their own repair state and their partner’s maintenance guide (revealed when the partner opens their panel). The server selects one of six authored configurations for each run. Each gives both roles distinct isolation-switch patterns, wire colors, and coupling symbols. New selections differ from the previous configuration in all three target categories for both players. Resets and reconnects preserve the selected configuration; replay and testing skips select anew. The configuration identifier and own solution remain server-private. All variants retain the same reusable tools and two repair stages, and require three isolation switches ON across both panels in total. Wrong/unsafe cuts and wrong couplings trip the local repair; reset clears the trip and unfinished isolation settings while preserving tools, open covers, completed cuts, and the partner’s progress. A secured coupling completes that side. There are no irreversible failures or consumable tools.

Both secured couplings unlock the final keypad and Equipment’s symbol plate/legend. Keypad reset clears authorization and arms but preserves repairs and tools. Starting a new run resets all repairs and tool positions. Interaction uses native buttons and explicitly labeled controls for keyboard, mouse, and touch; drag-and-drop is not required.

Either connected player can continue after rescue acknowledgment. Control operates the keypad, reset, and final release. Equipment sees a private ordered plate of Triangle, Wave, Anchor, and Ring symbols and a maintenance legend mapping them to 4, 8, 2, and 6. The initial release code is 4826. This fixed mapping is an assistant-selected first-version mechanic and remains open to later difficulty tuning.

Control can enter the code through the keyboard or on-screen numeric keypad. A wrong four-digit code produces shared rejection feedback and permits another attempt. The correct code authorizes release. Each player must then arm their own side. Only Control can release the hatch, and only while both sides are armed and both players are connected. Reset keypad and arms clears authorization and both arms while retaining prior completed systems.

A disconnect or seat reclaim withdraws that player's armed state. Code authorization survives a temporary disconnect or refresh, but the returning player must arm again. Hatch actions use the existing runtime validation, role checks, action IDs, and expected-version checks. Simultaneous actions with stale versions are rejected and can be retried against the current snapshot.

The hatch console uses raised numeric keys with press feedback, an amber glass code input, and separate server-confirmed arming lamps with Armed/Not armed text. Control releases the hatch with a large lever-style button that supports pointer and keyboard activation. After confirmed release, a dedicated finale displays bolt retraction, wheel rotation, and the sliding door for about 2.1 seconds before results. Reduced motion skips the sequence and shows results immediately. The animation is presentation only; it does not add to completion time.

Successful release completes the run. A server-recorded timer starts on maze entry and stops on accepted hatch release; it continues during disconnections and is preserved by reconnect and puzzle resets. Both clients display the same frozen completion time on the shared You escaped outcome after the opening sequence. Replay clears timing; development skips start a new timer for that testing run. The results list all four completed systems. Either player can request or cancel a replay. Both connected players must request it before the room returns to the lobby. The room code, seats, and chosen roles are retained, while all puzzle progress, readiness, and replay votes reset. Players may switch roles in the lobby before starting again. Disconnecting or reclaiming a seat withdraws that player's replay vote.

Each room snapshot includes a run identifier. Puzzle and transition requests from the browser carry it. Returning to the lobby through replay, a player leaving, or seat expiration rotates the identifier and rejects stale or untagged puzzle requests from the previous run. Legacy untagged actions remain supported during the initial run. Replay requests always require the matching run identifier.

## User stories and acceptance criteria

| ID | User story | Acceptance criteria |
| --- | --- | --- |
| AC-01 | As a host, I can invite a partner. | Creating a room displays a code. Joining with that code connects the second player to the same lobby. Invalid, full, or expired rooms produce a clear message. |
| AC-02 | As a player, I can take a role and start with my partner. | Each role has one occupant. Concurrent requests for the same role yield one owner. Starting requires both roles to be occupied and ready. |
| AC-03 | As a player, I receive my role's information. | The server sends only the clues and controls available to the player's current role and phase. Another room cannot receive this room's state. |
| AC-04 | As a team, we can solve the power puzzle. | The documented solution advances the phase. Incorrect input trips the panel. Reset restores its initial puzzle state without losing the room. |
| AC-05 | As a team, we can solve the pressure puzzle. | Control operates six three-position valves. Equipment reads three private gauges, target bands, and a pipe diagram. Both stages require all three readings in range. Stage-two reset preserves stage-one completion, and random configurations remain stable on reconnect. |
| AC-06 | As a team, we can escape. | After the distress signal, the documented hatch code, both arming steps, and both connected players enable release from the control room. Disconnect withdraws the affected arm. After release, both players see the hatch-opening sequence followed by the escape outcome and recorded completion time, then can jointly request replay. Both players receive the completion state. Early release requests are rejected. |
| AC-07 | As a player, my browser stays synchronized. | Valid actions update both connected players' appropriate views without refreshing. Concurrent or repeated actions cannot bypass phase requirements or apply one accepted action twice. |
| AC-08 | As a disconnected player, I can return. | Refresh or a temporary disconnect allows the same browser to reclaim its seat using a private session credential. A fresh state snapshot restores the correct view. The partner sees connection status. |
| AC-09 | As a keyboard or screen-reader user, I can play. | All controls have accessible names, visible focus, and keyboard operation. Status changes are announced appropriately. Clues convey meaning through text or symbols in addition to color. |
| AC-10 | As a reviewer, I can reproduce the demo. | The README documents installation, starting client and server, automated checks, and a two-browser walkthrough from room creation to escape. |
| AC-11 | As a team, we can send a distress signal. | Equipment identifies a randomized relay using Control's directory, then decodes two private replies with Control's key and packet rules. Coarse/fine frequency dials and three checkpointed exchanges lead to hatch preparation. |
| AC-12 | As either player, I get to operate two puzzles. | Equipment has primary controls in puzzles 1 and 3. Control has primary controls in puzzles 2 and 4. The partner supplies necessary information in every puzzle. |

### Maze acceptance criteria

- Normal starts place Equipment at G1 in the first supplied maze and Control at E1 in the second, preserving all source walls.
- Only the owner can move their avatar or operate their role's panel. A panel opens only while standing on its approved station.
- Each of the eight colored gates opens only when the partner stands on its exact matching plate and puzzle prerequisites are met. Leaving closes it immediately, including after a crossing or reconnect. No latch or gate-checkpoint state is stored.
- The four approved handoffs lead to the four paired stations in order, and all reachable joint movement states remain recoverable with cooperation.
- Accepted hatch release freezes the shared completion timer and triggers an opening sequence before results, without another maze walk. Replay restores the two original starting cells and a new run identifier.
- Keyboard movement does not flicker movement buttons or force a page scroll. Color letters and coordinate labels supplement visual color cues.

## Local testing controls

When started through npm run dev or npm run dev:server in a non-production environment, the server advertises a testing-only Skip to puzzle selector. Either connected player can choose Power, Pressure, Transmitter, or Hatch once both seats have roles. Ready status is not required. Skipping moves both players, resets the run with a fresh identifier, initializes the selected puzzle, and prepares completed prerequisite systems using their existing rules.

The server rejects skip requests unless this development capability is enabled. The default server factory and production startup keep it disabled. A normal game still follows the sequential puzzle gates. Leave room is placed directly below Station connected in the header throughout a session.

## Architecture

```mermaid
flowchart LR
    A[Equipment player browser] <-->|Socket.IO| S[Node.js game server]
    B[Control player browser] <-->|Socket.IO| S
    S --> R[In-memory rooms and sessions]
    S --> G[Deterministic puzzle rules]
```

- React and TypeScript render the browser interface. Vite provides development and production builds.
- A Node.js server using TypeScript and Socket.IO owns room membership, roles, puzzle state, and transitions.
- Shared TypeScript message definitions describe client actions and server responses. Runtime validation checks incoming data because TypeScript types do not validate network input.
- Puzzle rules remain independent of transport and UI so they can be tested directly.
- The browser requests actions. The server checks session ownership, role, phase, and payload before changing state.
- The server produces a filtered view for each role. Private clues stay on the server until that role needs them.
- Each accepted state change receives an increasing revision. Action identifiers support duplicate detection within a session, and reconnecting clients receive a current snapshot.

Initial room storage is in memory. Proposed recovery reserves a disconnected seat for five minutes and expires rooms after thirty minutes of inactivity. Server restart ends active sessions and should produce a clear recovery message. Durable saves and multi-server scaling are deferred. These timing values need confirmation through playtesting.

## Security and accessibility

- Generate unpredictable room codes and separate private session credentials. A room code permits joining an available seat, while reclaiming an occupied seat requires its credential.
- Enforce capacity and role ownership on the server, including simultaneous join attempts.
- Validate message types, values, sizes, and allowed actions. Limit room creation, join attempts, and action rates.
- Limit actions to 120 requests per connection per minute and room-entry attempts to 120 per address per minute. Restrict production origins, use HTTPS/WSS for public hosting, and keep credentials out of logs and Git.
- Review dependency vulnerability findings and asset licenses, recording remediation or justification.
- Target WCAG 2.1 AA for the app interface. Verify contrast, keyboard navigation, focus management, reduced motion, and status announcements with automated checks and manual review.

## Validation plan

Follow the assignment's test-driven validation requirement by writing meaningful rule and failure-case tests before their corresponding implementation.

1. Unit tests verify each puzzle's solution, invalid moves, reset behavior, and phase transitions.
2. Server integration tests verify room isolation, capacity, role ownership, unauthorized actions, malformed messages, duplicates, and reconnect behavior.
3. Two-browser end-to-end tests verify the full playthrough, simultaneous role selection, and refresh recovery.
4. Run build, lint, dependency scanning, and relevant automated tests in CI. Add automated accessibility checks and manually inspect keyboard and screen-reader behavior.
5. Manually play through in current Chrome, Firefox, and Safari. Record tested versions and any limitations.
6. The project owner reviews AI-generated changes, runs verification, and records findings and decisions. AI-run checks alone do not establish human verification.

## AI tooling and workflow

Codex is the coding assistant used so far, with terminal tools for scaffolding, dependency installation, and verification. Record actual model identifiers and additional tools when known. Autonomous multi-agent work has not been used in this chat.

Use SPEC.md as the scope reference and PROMPT_LOG.md as the chronological record. Before implementation, establish repository agent instructions covering architecture boundaries, validation commands, and log maintenance. Provide agents with the relevant acceptance criteria, current files, and expected checks for each bounded task.

For each generation or remediation task, record the prompt or transcript location, context provided, output, verification, human review status, and unresolved issues. Preserve representative raw or sanitized transcripts for the reflection appendix. Tag primarily AI-generated commits with [AI-assisted]. Capture genuine bugs and remediation as they occur for the two required reflection case studies.

## Milestones and capstone packaging

1. Review this specification and establish agent instructions and validation tooling.
2. Implement and verify the two-player lobby and server-owned session lifecycle.
3. Implement each puzzle with its rule tests and role-specific views.
4. Verify the complete playthrough, reconnect behavior, security boundaries, accessibility, and browser support.
5. Provide reproducible run commands, an architecture diagram, verification evidence, and a demo walkthrough in the README. Select and document hosting if a public demo is desired.
6. Prepare the 4–6 page reflection PDF with tooling, workflow, two actual failure/remediation case studies, human oversight, and a representative prompt/transcript appendix.
7. Prepare the ten-minute presentation covering the problem, architecture, live demo, agent workflow, and engineering lessons.

The final submission includes the private GitHub repository, working technical artifact, reproducible execution evidence, presentation, and reflection PDF.
