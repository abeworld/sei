# Buddy V1 candidate verification â€” 13 November 2026

## Scope and revision

For the subsequent implementation and fresh full-suite qualification, see
[15 November reliability upgrade](RELIABILITY-UPGRADE.md). Earlier counts below
remain as historical evidence.

Branch `buddy/v1-integrated`, based on `e0d0277509ada6c66b522cab15b1c7b271d41a8c` (Sei 0.6.12). See `git log` for resulting revision and small scoped commits. No push, publication or installed-app migration occurred. All production changes are committed; build outputs remain ignored in `dist` and are available for the launcher.

## Executed checks

- Local Node 22.23.5 downloaded with checked SHA256; machine default Node untouched.
- `npm ci --ignore-scripts --no-audit --no-fund` succeeded. Selected Electron/esbuild hooks, required package patches, and Live2D core fetched separately. No native Minecraft-rendering rebuild was needed for the read-only Buddy surface.
- `npm run typecheck`: passed on final code.
- `npm run build`: passed on final code (Electron main, preload and renderer).
- Focused Vitest command below: **42 files / 543 tests passed** on final code.
- `node scripts/buddy-ui-smoke.mjs`: passed, actual Electron rendered UI with offline IPC fixtures. Clicked focus, sociability, PTT, inspection, profile creation/edit, feedback and diagnostic deletion. Screenshot uses fixture content only: `../buddy-v1-controls-smoke.png`.
- `node scripts/smoke-buddy.mjs`: passed actual built application startup, renderer/preload availability, validated Buddy defaults through real IPC. Resolved app identity `Buddy V1 Smoke`, data `%APPDATA%/Buddy V1 Smoke`, `app.isPackaged=false`. Production launcher applies the same mechanism with name `Buddy V1`; updater initialization is guarded by `app.isPackaged`.
- `git diff --check`: passed.

Focused command:

```text
node node_modules/vitest/vitest.mjs run src/main/backseat src/main/knowledge src/main/llm/chatgptResponses.test.ts src/shared/buddyPolicy.test.ts src/shared/backseatIpc.test.ts src/renderer/src/lib/backseat src/renderer/src/lib/voice src/renderer/src/lib/stores/useBackseatStore.test.ts src/renderer/src/lib/stores/useFaceStore.test.ts src/renderer/src/components/backseat/BuddyControls.test.tsx --maxWorkers=2
```

## Broad regression result and baseline

Full `npm test -- --maxWorkers=2` is **not green** in this Windows environment. Candidate run: 528 passed files, 26 failed files, 3 skipped; 6472 passed assertions, 24 failed, 17 skipped. It ran before the final settings-serialization/timing and playback-playing-boundary refinements; those refinements are included in the final focused/type/build/UI runs above.

An untouched archive of the exact base revision was separately extracted under a temporary directory and run with the same patched dependencies. Base: 522 passed files, 27 failed files, 3 skipped; 6429 passed assertions, 25 failed, 17 skipped. Comparing every `FAIL` title found **no new failure title** in the candidate broad run. One inherited update-progress timing failure did not reproduce in the candidate; do not interpret this as a fix.

Inherited failures cover Windows/POSIX path assumptions, unsupported test-runner suites, fixture/native/game-pack availability, and existing onboarding/date/vision/source-contract assertions. They remain outside this Buddy change and prevent a claim that the whole repository test suite passes. Initial bootstrap failures before package patches were applied are not used as the comparison baseline.

Logs for this machine: `C:/Temp/buddy-targeted-final.log`, `buddy-typecheck-final.log`, `buddy-build-final.log`, `buddy-smoke-final.log`, `buddy-ui-final.log`, `buddy-v1-final-tests.log`, `buddy-v1-base-verified.log`.

## Acceptance mapping

All rows are implemented. Offline verified means orchestration/policy/storage or UI behavior was exercised; model intelligence and actual device behavior are not established by mocks.

| Cases | Capability | Offline evidence | Owner live validation |
|---|---|---|---|
| A01â€“A04 | Silence, initiative, unanswered-opener and engagement backoff | Pure admission and delivery tests; single arbiter | Natural timing and avoiding excessive silence |
| A05â€“A06 | Topic preservation and interruption | Shared context plus engaged-topic focus/resume integration test | Natural continuation quality |
| A07â€“A09 | Focus, direct answers and trusted controls | Exact-command tests; held generation/delivery tests; rendered focus control | Spoken-command recognition, audible stop |
| A10â€“A11 | Conservative availability and independent advice | Busy/unknown/expiry checks; no stillness=availability rule; controls | Two different game genres/cutscenes |
| A12 | Checked trivia, answer keys and non-repetition | Three stable FIDE-sourced items; delivered paraphrase key and discarded-question tests | In-character phrasing and fair paraphrase assessment |
| A13â€“A16 | Before-downsample detail, referent/current timestamps, uncertainty and screenless fallback | Bounded worker/controller implementation; source lifecycle tests | Real Windows source resolution, readable labels and source-loss behavior |
| A17â€“A20 | Manual profiles, bounded sourced lookup, spoiler preferences and correction context | Profile-scoped lookup tests; UI creation/edit; game-change invalidation | Factual accuracy, spoiler restraint and conversation continuity |
| A21â€“A24 | Cancellation through persistence, provider/TTS and playback | Delayed-write and delayed-model integration tests; per-clip queue guards including actual playing event | Real audio interruption and slow synthesis |
| A25 | Compaction conflicts, backups and safe restore | 27 knowledge/extraction tests incl mutations, cancellation, account change and failures | Optional normal UI restore check |
| A26 | Quotas/retries and unknown consumption | Request caps, retry-zero provider test, quota tests; usage shown unknown | Actual provider/ElevenLabs limits and messages |
| A27 | Deliberate input while with friends | Input-gate tests, rendered PTT toggle | Global shortcut plus microphone/STT segmentation in game |
| A28 | Avoid unnecessary detail on social questions | Deterministic visual-intent routing and bounded capture | Ambiguous spoken requests |
| A29 | Isolation and rollback | Real Electron startup/path/preload smoke; non-packaged updater guard | First supported sign-in and working Buddy/voice selection |
| A30 | Feedback and minimal diagnostics | Actual UI fixture feedback/export metadata path and deletion | Mark a useful/annoying live interaction |

## Independent review

A separate reviewer implemented storage protections, then reviewed scheduler/storage/privacy integration. Findings repaired: late emissions, duplicate/obsolete work, competing loops, disabled computer-control tools, post-capture profile race, stale focus visibility, direct-answer preservation across focus, delivery-based trivia context, uncounted follow-up requests, settings-write ordering and diagnostic content leakage. Focused integration tests were added rather than relying only on source assertions.

## Remaining limits

No authenticated model catalog was inspected because credentials were deliberately not copied into the isolated profile. Actual account model/effort and voice become known after normal owner sign-in. No live provider/model/TTS benchmark ran and no latency or FPS improvement is claimed.

Availability is conservative, not universal game understanding. The initial trivia pack has three chess questions. References are small bounded lexical lookup, not encyclopedic retrieval. PTT is globally toggle-to-talk; Right Alt hold is app-focus-only. The candidate is a private development build requiring this checkout/local runtime, not a redistributable installer. Detailed screenshots, actual STT, voice synthesis, account transitions and game frame-time overhead still require the consolidated live playtest.

No mandatory capability is deliberately deferred to a later release; the remaining acceptance gaps are the explicitly unrun live validations above, plus inherited whole-repository test failures. See PLAYTEST.md for the single owner round and safe rollback.

## Launcher visibility correction

Owner reported a console-only launch. The PowerShell launcher used WindowStyle Hidden; corrected to Normal because Electron is the interactive application. Second-instance activation now explicitly shows the main window. Rebuilt successfully and launched through the actual PowerShell entry point: native desktop observation confirmed the visible onboarding window. Earlier direct-Electron smoke bypassed this launcher and did not establish launcher visibility. Smoke now also asserts that the main renderer window is visible.
