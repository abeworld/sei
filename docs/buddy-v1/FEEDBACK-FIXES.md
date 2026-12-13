# Playtest feedback fixes — 13 November 2026

## Delivered

- Natural weapon/equipment/quest questions (including “What weapon am I having?”) now request detailed evidence. Source capture allows up to3840x2160 for Buddy. Direct visual requests preserve a <=2560-pixel overview and, for larger sources, up to4 overlapping native-resolution crops copied before downsampling. Referent remains a timestamped overview; current crops are labelled as regions of one screen. No montage duplicates accompany detailed evidence. Payloads and retained image count remain bounded. Diagnostics include actual source/overview dimensions and crop count without images or transcript text.
- Local microphone transcription quality is selectable: Fast (existing English Tiny), Balanced (multilingual Base), Accuracy (multilingual Small). Buddy defaults to Balanced for local microphone Whisper. Existing non-Buddy and screen-audio paths retain stock behavior. Models use CPU/WASM q8 and at most4 threads. Applies next call and downloads/caches the selected model on first use; actual accent accuracy and latency have not been benchmarked.
- Adaptive game-help reasoning is enabled by default. Direct strategy/advice/comparison questions use a supported higher effort on the current ChatGPT model. A separate game-help model may be selected from the account catalog. Automatic commentary and ordinary trivia/banter retain the baseline. The explicit “Think through this question” button forces the deliberate route for the entered question. No extra classifier model request, no provider switch or billing-limit change. Unsupported/unlisted/non-vision alternates keep the baseline and expose fallback. Non-ChatGPT providers retain their existing configuration. Deliberate answers have a bounded1000-token text target and60-second timeout, versus650/normal timeout for ordinary direct turns.

## How to use

Close and reopen the isolated app using Launch Buddy V1.cmd. In the Buddy call panel, try Local Whisper quality = Accuracy; end/restart the call to apply it. This may improve recognition at the cost of download size and CPU latency; it is not a measured guarantee. Keep ordinary model Luna if that is your baseline. Set Game-help reasoning = Adaptive; select Terra in the deeper-help list only if your authenticated account actually offers it. With no alternate selected, supported effort increases on the current model.

For another visual trial, hold an item tooltip or quest-log panel open while asking a specific question. Inspect view remains available. Pin exact WoW edition/version before expecting edition-specific recommendations. A stronger model cannot establish your quest progress, level or unseen objectives from absent evidence.

## Verified

- Typecheck passed.
- Relevant57files /689tests passed, including route selection, supported effort, fallback for missing catalog/vision, native crop forwarding, STT model/worker setup and existing voice/Backseat regressions.
- Build passed.
- Interactive Electron fixture smoke passed local-quality selection, deeper-model selection, explicit deliberate request, and existing focus/PTT/profile/feedback controls. IPC is mocked; no live provider calls.
- Actual Electron worker experiment encoded and decoded a synthetic3840x2160 image into a2560x1440overview plus4 native1936x1096overlapping crops. This verifies geometry, not real tooltip intelligence.
- Independent review repaired alternate-catalog validation and preserved ordinary model-connection testing behavior.

No authenticated model requests, raw speech tests, desktop screenshots, billing changes, credential copies or installed-Sei changes were performed. Restart the running experimental app to load the rebuilt assets; no automatic restart interrupts an active session.

## Transcription boundary

The ChatGPT-plan sign-in integration does not support audio or transcription; the ChatGPT application's own dictation is not an interchangeable subscription endpoint. Official source: https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations

OpenAI offers a separate transcription API, but enabling it would require supported API authentication and explicit spending configuration. It was not added or enabled. Existing ElevenLabs Scribe is another separate cloud transcription option, also not automatically enabled here. Speech recognition produces text, so acoustic tone/prosody is not preserved merely by selecting a larger Whisper model.

## Next useful improvements

1. Small user-visible WoW state integration through a supported read-only addon: equipped item IDs, player level/zone and current quest-log entries, with exact client/server/version identified first. This could remove guessing from small-screen text without process-memory access or game-input automation. Proposed only, not implemented.
2. Version-specific sourced quest/item reference pack and explicit progression goals. Relevant facts should be looked up by stable identity rather than guessed from a silhouette or assumed current patch. Proposed only.
3. A transcript correction/replay comparison using a few consented sample utterances can distinguish segmentation, accent recognition and model-answer errors. No microphone recording or external upload was performed by this change.

## 14 November: character-name visual input fix

The reported screenshot visibly shows “Abeworld” in the character-panel header. Source inspection found that the visual-question whitelist omitted character/name/level/class/stat queries. A regression test reproduced an actual character-name turn reaching the mocked provider with zero images. This establishes a code defect; the redacted runtime log does not establish the exact input of the owner's failed turn.

Fixed the shared capture/prompt routing for character, char, toon, level, class, stats and targeting questions, including common French forms. Ordinary banter and trivia still avoid detailed uploads. Explicit inspection wins over topic exclusions, and the Inspect button/shortcut now always marks the submitted question as an inspection while preserving the hint/solution prefix. Local note lookup removes that wrapper so its preview still matches what is supplied to the model.

Native text crops no longer depend on whether the overview happened to be resized. A 2560x1440 source now supplies its overview plus four overlapping 1296x736 native crops. The existing 4K source, four-crop limit and combined 8,000,000-character data-URL cap remain. An empty failed detail capture also retains the montage fallback instead of suppressing every image. Diagnostics now identify detail/montage/no-image input and the actual image count, with dimensions for native detail. They do not save image pixels.

The real Chromium VideoFrame/capture worker was exercised with the owner's supplied PNG entirely locally: 2549x1429 source and overview; four 1291x731 native crops; 5,373,115 combined encoded characters, within the existing cap. The top-left decoded JPEG was visually inspected and “Abeworld” remains legible. The actual ChatGPT-plan wire mapper preserved all five image data URLs without changing their bytes. No inference was made. The supplied screenshot and its crop are not committed to the repository or imported into a game profile.

Reproduce the pixel-path check with Node 22 and `node scripts/buddy-visual-smoke.mjs` (synthetic 1440p fixture), or add `--image "C:/path/to/screenshot.png"` for an explicitly selected local image. `--evidence` optionally writes one crop under a dedicated temporary directory for visual inspection. It does not use a microphone, capture the desktop, authenticate or call a model. Normal runtime requests still use the selected provider and its existing limits; more crops can consume more input allowance on direct visual questions.

After reopening the isolated Buddy app, open the character panel and ask “What's my character's name?” directly, or use Inspect. If it still fails, refresh diagnostics: image count and source dimensions now distinguish missing capture from a model reading failure. The screenshot-free follow-up button deliberately sends no picture and should not be used to identify new screen details. Model accuracy and live game-capture behavior remain unverified by the offline fixture.

Final checks for this fix: 62 relevant files / 738 tests passed; typecheck and build passed; real Electron controls fixture passed (including inspection wrapper and spoiler preference). Both the synthetic 1440p worker fixture and the owner's actual supplied PNG passed the native crop/wire checks. Logs: C:/Temp/buddy-name-tests.log, buddy-name-typecheck.log, buddy-name-build.log, buddy-name-ui.log, buddy-name-visual.log and buddy-name-synthetic.log. The whole-repository baseline failures in VERIFICATION.md were not reclassified as passing. The running Buddy session, installed Sei, voice, credentials and Hermes were not changed or restarted.
