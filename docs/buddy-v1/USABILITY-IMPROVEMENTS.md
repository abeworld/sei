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

## Follow-up: response progress and deliberate question reuse

The Buddy status now separates model/research work from audio delivery. Per-request activity is transient metadata: an internal turn identifier, work phase, audio phase, timestamps, whether the turn was requested and attached image count. It contains no question, screenshot or source text. Existing diagnostics IPC carries this state, so no new public channel or provider was introduced. While the shared-screen call is live, the panel reads local metadata every 1.5 seconds, with a single-flight guard. This does not create model/search requests. The status remains visible with the settings collapsed and reports unavailable metadata instead of inventing progress after an IPC error.

The activity owner follows the arbiter's controller/turn tag. A brief research lead can complete playback while research remains active. Final voice preparation and actual playback are separate states; a multi-part answer stays active until its queued parts finish. Playback acknowledgment updates progress before waiting for transcript persistence. Stopped, failed and obsolete turns cannot revive current progress. Focus preserves requested work, while profile changes clear progress for the prior context. Clearing diagnostic events does not stop an active request or remove its live progress.

Renderer preparation has its own disposable ownership token. Each await before submission revalidates it along with the existing share/profile guards. Stop/barge-in invalidates that token, and a late capture completion cannot clear a newer token. Local preparation ends when the request is submitted, so an explicitly awaited web/region answer does not remain mislabeled as screenshot preparation for its whole duration. Existing source/profile validation and frozen-image expiry remain in force.

Question reuse intentionally copies recognized text into the editable field rather than spending another request immediately. Existing Inspect, selected-region and online actions perform the subsequent explicit submission. No image is saved or retained for replay; existing voice recognition state supplies the copied words. The field's length limit is enforced without silently truncating a long question. This path does not alter credentials, voice identity, game profiles or provider limits.

Meaningful checks include work/playback state transitions, completed-lead vs unfinished research, multi-part delivery, slow transcript persistence, stale/canceled callbacks, focus/profile boundaries, pre-send cancellation and account reset. The real Electron fixture exercises status while collapsed, the slow-answer notice, stop-before-send ownership, reuse without a request and the existing source/region controls. IPC/provider responses remain mocked; this pass adds no live model, speech or network benchmark. Full microphone-to-answer timing and actual TTS latency remain unverified.

Fresh checks for this pass: 67 selected files / 824 tests passed, typecheck passed and build passed. The actual built-app startup smoke confirmed a visible main window, working preload/settings IPC, isolated smoke data and successful region-shortcut registration in that run. The updated controls screenshot was visually reviewed. Logs: C:/Temp/buddy-status-tests.log, buddy-status-typecheck.log, buddy-status-build.log, buddy-status-ui.log and buddy-status-startup.log. The inherited whole-repository failures remain documented in VERIFICATION.md. No owner-session restart, installed-Sei change, credential copy or paid inference was performed.

## Follow-up: game brief, play mode and useful quick questions

Added a compact read-only brief near the top of the panel with direct access to the existing profile editor. The brief uses only manually saved title/version, player context, goal and help preference. A new optional Play mode field distinguishes solo leveling, group PvE, PvP, exploration/relaxed and mixed activities. Old profiles remain valid with mode unset. The main prompt quotes that mode as potentially outdated user-entered context and does not treat it as current telemetry or assume all activities have the same priorities.

Quick buttons and natural short voice requests share one deterministic intent parser. Next-step help requests one useful action/why/prerequisite, comparison help requests visible evidence and a trade-off, and mechanic help requests a plain explanation plus practical use. Missing evidence calls for one specific clarification. Unrelated conversation remains the primary referent when appropriate. Only whole actual user utterances activate the quick guidance; quotations and game dialogue do not set this intent. Next-step/comparison phrases request source detail and adaptive reasoning without an extra classifier call. The standard reasoning setting remains authoritative.

Quick actions use the existing single arbiter, share/profile guards, voice and provider path. They await the generation outcome and report a stopped/dropped/failed attempt rather than claiming success; microphone and automatic ticks remain nonblocking. There is no automatic retry. Each new quick action returns to the saved profile spoiler preference, so an earlier full-solution override does not silently carry into the next question.

For next-step questions, local note lookup also searches the selected manual goal; the same lookup supplies both the renderer preview and model reference text. The existing source labels, eight-hit/4,000-character cap and unverified-data boundaries remain. No other profile is searched. A missing profile selection now displays an unset brief rather than silently showing the first profile while the backend has no matching selected profile.

No automatic character/quest progress tracking, WoW addon, universal quest database, billing change or new external service was added. Class, level, goal and mode are never invented or imported from another game installation. This pass makes no live model, audio or game-capture benchmark; answer usefulness and actual recognition of the spoken phrases still need live validation.

Fresh verification: 68 selected test files / 844 tests passed, typecheck passed and build passed. The real Electron controls fixture passed saved-mode/goal display, editor access, all three quick-help routes and resetting the previous question's spoiler override, alongside the existing controls checks. It uses synthetic video and mocked IPC. The updated screenshot was visually reviewed. The built-app startup smoke confirmed a visible main window, working renderer/preload, isolated smoke data and region-shortcut registration. Logs: C:/Temp/buddy-session-tests.log, buddy-session-typecheck.log, buddy-session-build.log, buddy-session-ui.log and buddy-session-startup.log. Existing whole-repository failures remain documented in VERIFICATION.md. The owner session was not restarted; installed Sei, credentials, voice and Hermes were not modified.
