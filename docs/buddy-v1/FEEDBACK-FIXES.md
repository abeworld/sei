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
