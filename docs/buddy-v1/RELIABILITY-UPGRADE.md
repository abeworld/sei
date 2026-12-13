# Buddy reliability upgrade — 15 November 2026

Local implementation following the review at `85418fcc`, branch
`buddy/v1-integrated`. Electron, React, Zustand, capture workers, typed IPC and
isolated game processes remain the foundation. ChatGPT is the qualification
target; existing alternative providers are retained.

## Implemented ownership boundaries

- Share startup has a generation owner. Stop/hangup cancels pending startup,
  and obsolete cleanup cannot end a replacement share. Production capture
  ticks carry the owning session UUID.
- Async profile operations carry immutable account scope, a generation check
  and an abort signal. Paths stay pinned even when an upstream ignores abort;
  commit guards reject stale results.
- Avatar imports stage complete trees, preserve the previous tree until commit,
  roll back failures and recover interrupted swaps. Download/decompression caps
  are enforced while streaming. Authentication dictionary transactions serialize
  reads, writes and removals with random private temporary files.
- Main and game memory mutations use one cross-process transaction API backed
  by the existing `proper-lockfile` dependency, now declared directly. Model
  calls run outside locks; compaction rechecks its snapshot before commit.
  Real subprocess tests cover concurrency, first writes, imports and process
  death. Whole-directory reset/move retains the existing session-shutdown gates.
- Provider completion reasons are normalized before compaction; partial model
  responses cannot replace complete memory chunks. Request cancellation remains
  attached throughout response-body consumption.

## Evidence, conversation and delivery

- Event-review questions retain chronological imagery alongside the current
  view. Explicit conversation-only follow-ups remain free of screen imagery
  and game audio.
- Same-ID profile edits invalidate preparing questions and queued/playing
  advice using the selected profile's contents, capture identity and session.
- Tool-free requested answers stream guarded sentences. Research, trivia and
  automatic reactions retain full-response checks. All successful delivery
  paths update visual context; silent and aborted work does not.
- Guards preserve hypothetical, quoted, idiomatic and negated explanations.
  Unsupported assertions about the player's current state remain blocked.
- Event salience is separate from busy admission. Focus, quiet mode, recent
  conversation, request/output caps and backoff remain authoritative.
- Shortcut handling belongs to the application lifetime. Acquired global keys
  survive navigation and stopping a share while its Buddy call remains active.
  Hangup resets deliberate microphone input.
- macOS audio taps have UUID leases: stale startup, readiness, timeout, exit,
  PCM and renderer cleanup cannot affect a replacement tap.
- Diagnostics distinguish model first text, queued speech and actual first
  audio acknowledgment. Synthetic timing is not a real-device benchmark.

## Repeatable offline qualification

Run `npm run verify:buddy`. It checks application and harness TypeScript,
the full Vitest suite, production build, real Electron capture/worker behavior,
interactive controls, a complete local journey and built-app startup. Logs,
source hashes and machine-readable results go into a fresh temporary evidence
directory. Source must remain unchanged throughout the run.

The journey uses production renderer stores, the capture worker, preload IPC,
main services, persistence, ChatGPT Responses adapter and audio queue. Devices,
speech recognition/synthesis and the loopback model endpoint are synthetic.
Its ten assertions cover image delivery, transcription correction, navigation,
focus/PTT, screenshot-free follow-ups, timeline evidence, interruption,
same-ID profile edits, failures without retries and teardown.

Windows CI runs the same offline command and retains evidence. Its new remote
job has not been executed in this local session. Existing native/proprietary
test skips remain explicit. Windows fixture repairs preserve behavioral checks,
including requested archive permissions on Windows and real exec bits on POSIX.

## Live ChatGPT evidence

The opt-in `npm run quality:buddy -- <explicit arguments>` requires a six-request
cap and a fresh exclusive report. It uses the configured ChatGPT strategy
model, journals dispatch before inference and disables refresh, retry, web,
TTS, provider fallback and owner conversation/memory writes.

Initial preflight stopped with zero model requests because the saved access
token had expired. A model-catalog check in the updated production app then
refreshed the existing sign-in through its normal session manager. This was
ordinary credential rotation; no account was added or removed.

Exactly six requests ran on `gpt-6.1-terra`, high effort. The synthetic panel
separates Mira, a level-22 Warrior, from Vex, a level-28 Rogue. Cases cover
visual identity, hypothetical death, retained correction, insufficient fight
history, independent preference and practical tactics. Generations took
approximately 2.7–4.3 seconds, excluding microphone/STT/TTS.

Original screening was 4/6. The actual responses exposed a remaining guard
false positive on "It doesn't mean you've died now" and a checker that missed
the curly apostrophe in "can't". Both were repaired with captured-response
regressions. The original report is retained; a separate replay runs the final
guard/checks against the same six answers without further model requests.

Owner config, Buddy settings, character/persona/voice definition and ElevenLabs
key hashes stayed unchanged. The ChatGPT vault changed through the normal
sign-in refresh. Tests do not establish real microphone accuracy, audible voice
quality, continuous gameplay understanding or subjective companionship.

## Earlier reliability qualification receipt

The later knowledge-pack and speech/death-review checkpoint has separate results
and remaining qualification work in [KNOWLEDGE-PACKS.md](KNOWLEDGE-PACKS.md).
The successful receipt below applies only to its recorded source hash.

- `npm run verify:buddy`: all nine stages passed; 584 test files and 6,899 tests
  passed, with three skipped suites/nine environment-specific skipped tests.
- Application/harness typechecks, production build, capture, interactive UI,
  ten-step journey and visible built-app startup passed.
- Source SHA256 before/after qualification matched:
  `3bc00bc1a90fafb6f5dcd941f7f6c50611da0623318e8b5c8703faf68293838d`.
- Captured live-answer replay: 6/6 passed, zero additional inference requests;
  the original six-request report and its original 4/6 screening are preserved.
- Evidence: `%TEMP%/sei-buddy-qualification-complete-20261115/verification.json`,
  its adjacent logs/`journey.json`, and
  `%TEMP%/sei-buddy-acceptance-replay-qualified-20261115.json`.
- Stardew pack dry-run passed. Minecraft pack dry-run remains blocked by the
  pre-existing missing `gl/build/Release/webgl.node` and
  `canvas/build/Release/canvas.node` in this checkout. Its MUST_KEEP check was
  retained; no Minecraft native-pack release is qualified by the Buddy checks.

## Ordinary play acceptance

Use the rebuilt isolated launcher and the sequence in `PLAYTEST.md`. Try two
contrasting games and judge supported observations, recent-event review,
conversation, corrections, interruption and audio timing. Keep feedback tied
to concrete examples. The normal installed Sei remains the existing rollback.
