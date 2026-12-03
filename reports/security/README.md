# Dependency vulnerability scan and remediation

Date: December 3, 2026. Environment: Node.js 24.20.0 and npm 12.0.2. Checks performed by the AI coding agent; human review remains pending.

## Result

The initial `npm audit --json` reported **5 high-severity affected-package findings**, caused by **2 underlying advisories**. After remediation, the full dependency audit reports **0 known vulnerabilities**. This covers the lockfile's production and development dependency graph, including platform-optional packages. See the saved JSON for exact dependency counts and advisory data.

| Advisory | Initial finding | Remediation |
| --- | --- | --- |
| [GHSA-v775-f652-7rv6](https://github.com/advisories/GHSA-v775-f652-7rv6) | Engine.IO below 6.6.12 could terminate the server on an unhandled error during an invalid upgrade. Installed: 6.6.11. | Updated Engine.IO to 6.6.13. |
| [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) | `ws` 8.x before 8.23.0 could exhaust memory by buffering automatic pong responses. Installed: 8.21.3. Affected paths included Engine.IO server/client and the Socket.IO adapter. | Updated every resolved `ws` instance to 8.23.1 and the adapter to 2.5.9. |

## Why an override is present

A normal `npm audit fix --ignore-scripts` updated Engine.IO and the adapter, leaving the Engine.IO client chain affected. `engine.io-client@6.6.8` declares `ws: ~8.21.0`, excluding the patched 8.23.x release. npm's remaining automatic suggestion was a breaking downgrade to `socket.io-client@4.2.0`.

Instead, package.json contains a scoped override of Engine.IO client's `ws` to **8.23.1**. The Socket.IO server and client remain **4.8.4**. This updates within the WebSocket library's existing major version; runtime compatibility is verified by the project's transport and browser checks. Review/remove the override when an upstream Engine.IO client release permits a patched `ws` version. Future security updates may require revising this exact pin.

Installation used `--ignore-scripts`; no newly downloaded package lifecycle scripts were executed during remediation. No application or puzzle-rule code changed.

## Saved evidence

- `npm-audit-before.json`: original full scan, 5 high findings / 2 advisories.
- `npm-audit-after.json`: full scan after fixes, zero findings.
- `npm-audit-production-after.json`: separate runtime-dependency scan.
- `dependency-tree-after.txt`: installed networking dependency versions.
- package.json and package-lock.json: reproducible fix and scoped override.

## Reproduce

From the repository root:

```sh
npm ci
npm audit
npm audit --omit=dev
npm test
npm run test:e2e
npm run build
npm run lint
```

`npm audit` exit code 1 on the original scan represented reported vulnerabilities, not an unavailable scan. The post-fix scan exits 0. Audit results are time-sensitive and depend on the registry's advisory database.

## Scope and limits

This is a dependency advisory scan and compatibility regression, not a penetration test or a complete source/deployment audit. No active denial-of-service stress test was performed. A clean dependency audit does not establish that application logic, credentials, deployment, accessibility, or asset licensing is fully reviewed. Public hosting hardening and independent human review remain separate work.

## Compatibility verification actually performed

- `npm test`: all 48 rule/transport cases passed (5.5 seconds), including real Socket.IO clients.
- `npm run build`: passed; repeated after the test-harness/fixture correction.
- `npm run lint`: passed; repeated after the correction.
- First full browser attempt: stopped after loss of the watching backend connection; not counted as a successful full run.
- Stable non-watching backend run: 11 of 12 browser cases passed (5.1 minutes). The remaining scroll fixture still assumed the hatch keypad was available before the newly required repairs.
- Corrected that fixture to perform the actual partner-guided repairs, and increased its timeout from 60 to 120 seconds to cover the additional interactions. Its existing scroll-position assertions remain unchanged.
- Changed the test-launched backend to run without watch mode, retaining the explicit development lifecycle flag needed for test-only skips. Production skip gating is unchanged.
- Targeted rerun through the updated normal Playwright configuration: scroll regression passed (29.7 seconds; runner 46.5 seconds).

All 12 browser cases were therefore verified across the stable run and corrected targeted rerun, rather than claimed as a single all-green full-suite run. No application authorization rules were relaxed. The reflection draft was updated to reflect the completed dependency scan, and its changed pages were rendered and visually reviewed. PDFs are marked binary in .gitattributes to avoid treating PDF internals as source whitespace.
