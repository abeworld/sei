# Offline usability improvements — 13 November 2026

Base for this pass: 8642d4ff, branch buddy/v1-integrated. Existing installed Sei, credentials, voice and Hermes were not modified. Running owner sessions were not restarted. Rebuilt outputs are available to the existing isolated launcher.

## Added

### Correct what Buddy heard

The call's Buddy panel now shows the latest recognized words and an editable Corrected question. Send correction is explicit: typing never makes a request. It interrupts obsolete output and routes one new user turn through the existing voice/Backseat machinery. The earlier recognized quote accompanies the correction, so a newer spoken utterance cannot silently change what the edit refers to. History is preserved rather than destructively rewritten. Drafts are local UI state; sending is available only during the intended live call and uses normal provider limits.

### Inspect a chosen area

Ctrl+Alt+Shift+I freezes a preview while the pointer remains over a game tooltip; the Choose screen region button is the alternative. This freezes one frame from the stream already selected for sharing. It does not open another source picker or request a new capture permission. A larger preview supports drag selection and keyboard percentage fields. Send selected region sends the overview plus native selected-area crop(s), labelled with the original timestamp and as frozen evidence, through the existing single turn arbiter. Up to four crops are used for a large selection; small tooltips remain one native crop. No model call is made by opening a preview or changing the rectangle.

The native canvas is disposed on explicit discard, completion, expiry (one minute), call/share changes, and profile edits. Async callbacks check source identity, full pinned-profile definition, local generation and expiry before sending. Snapshots are not written to disk or diagnostics. No new automatic screenshot stream or model loop was added. If an explicit request is dropped or fails, the preview remains available until its normal expiry; no automatic retry spends allowance. The app reports that failure instead of claiming an answer was sent.

### Bound local transcription work

The local Whisper worker now allows one inference and one latest waiting clip. A newer waiting clip replaces the older one and resolves its waiter, avoiding overlapping WASM inference or an accumulating audio backlog. Results older than 15 seconds are discarded; individual input clips are capped at 30 seconds. When recognition falls behind, the call exposes a notice suggesting a pause or Balanced quality. This is a bounded degradation policy: it can skip speech when the machine cannot keep up and does not guarantee better accent recognition. There is no new cloud transcription service or billing change.

Correction and inspection controls are near the top of the Buddy panel for access during play. Existing sociability, model, voice and profile controls remain available.

## Verified

- Typecheck passed.
- Relevant regression selection: 60 files / 706 tests passed. Includes local inference concurrency/expiry, actual worker overload protocol, correction targeting/live-call guards, native selection geometry, snapshot lifecycle/expiry, and existing Backseat/LLM/voice tests.
- Build passed. Actual built-app smoke confirmed a visible graphical window and registration of the region-freeze shortcut.
- Real Electron interactive fixture passed correction entry/send, pointer-drag and keyboard region selection, JPEG decode at expected native dimensions (4K source -> selected 768x432 crop at x2688/y1512), profile invalidation and existing controls. Source is a synthetic canvas MediaStream; IPC is mocked, not a live provider.
- Separate reviewer added snapshot lifecycle tests and checked source/privacy/async boundaries. Findings about stale correction targets, same-profile edits and truthful request outcomes were repaired.
- Existing whole-repository failures documented in VERIFICATION.md remain; this pass does not claim the entire repository suite is green.

Logs on the build machine: C:/Temp/buddy-usability-typecheck.log, buddy-usability-tests-final.log, buddy-usability-build.log and buddy-usability-ui.log.

## Remaining live checks

No real microphone sample, desktop/game capture, provider inference or TTS benchmark was run. Recognition accuracy, larger-model latency, game performance and the quality of answers about actual tooltips remain unverified. Selected frozen imagery is sent to the configured model only when explicitly submitted; local previewing itself makes no inference request.

Close/reopen the isolated app when convenient to load the new build. No owner testing is required before continuing other offline development. Launcher and rollback remain in PLAYTEST.md. No universal game knowledge or quest database was added in this pass.
