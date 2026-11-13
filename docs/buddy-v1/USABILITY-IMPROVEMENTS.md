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

## Follow-up: explicit game context, help depth and reference provenance

Added optional, manually entered Player context (1,500 characters) and Current goal (1,000 characters) per game profile. Older profiles remain valid and both fields initially display empty. A clear button removes the current field values while preserving notes and other settings. No external app, credentials, game files or screenshots supply these fields. The prompt labels them as quoted user-entered data that can be stale; Buddy must not assume completion or silently update the goal. Existing profile-change cancellation and snapshot invalidation cover edits to the new fields. Clearing them is not deletion of previous chat history.

Panel questions can explicitly request one hint or a full solution while preserving the profile's saved spoiler preference. Default hints guidance covers puzzle/quest/story solutions without withholding ordinary item identification. Only explicit per-question prefixes select an override; reference text cannot alter the saved preference.

The new text follow-up route bypasses the on-demand compositor, detail capture and shared-game-audio transcript flush. It does not stop the existing sharing loop. Main also strips any tick images/details/game transcript on this route and prevents resending the previous grid. The prompt clearly distinguishes conversation from visual evidence and cannot claim to re-read an earlier image from text history. The existing turn arbiter, model selection, provider quotas and delivery guards remain in force. Failed/dropped follow-ups report an error without an automatic retry.

Local reference lookup now removes common question words, ignores request-style prefixes and carries each matching line's section heading, exact note line, pinned version and user-supplied source. Sources after a fact in the same Markdown section are retained; another section's source is not borrowed. Both the model formatting and renderer preview use the same results, capped at eight hits and 4,000 formatted characters. Rendered note text is escaped. The UI and prompt label all matches as local, unverified notes. No network lookup or new runtime service was added.

Verification for this follow-up: 62 relevant test files / 717 tests passed, including real settings-file round-trip/clear, context isolation, spoiler depth, source scoping and the model-request boundary for screenshot-free follow-ups. Typecheck and build passed. The real Electron fixture passed manual field edit/clear, source preview, hint/full-solution choice and follow-up submission, in addition to the existing correction/region tests. IPC/provider and game stream remain synthetic in that fixture. A separate source review pass found and fixed request-prefix contamination of reference matches; no additional independent agent review was run for this follow-up.

The rebuilt app also passed startup smoke in the separate Buddy V1 Smoke profile: visible main window, working preload/settings IPC, isolated data path and registered region shortcut. Logs: C:/Temp/buddy-context-tests.log, buddy-context-typecheck.log, buddy-context-build.log and buddy-context-startup.log. The unchanged inherited whole-suite failures remain documented in VERIFICATION.md. Actual answer quality, adherence to hint depth, microphone accuracy, game capture and provider/TTS latency still require live validation. This pass made no paid inference calls and did not restart the owner's running Buddy session.
