# 14 November: session review and online research

Reviewed the latest isolated Buddy session, 16:10:38–16:12:58 Belgium time, using its local Backseat log and the corresponding saved conversation. No credentials or unrelated app data were read or copied.

## What the evidence establishes

- The conversation records a correct character-name answer, then an inability to read the level, then a claim that the shared screen was unavailable, then a reversal. This is a real inconsistency, not simply an unclear screenshot.
- The recognized follow-up “I think right now you can see it. Can you check?” misses the previous visual-question classifier. On the ordinary voice route that can produce a text-only model request even while the share remains active. The exact wording now has regression coverage.
- A recognized phrase was “homage to health.” That is evidence of a transcription error, independent of image quality. No automatic rewrite of that phrase was added. The existing correction field and optional larger local Whisper model remain the ways to address it; accent accuracy is not proven by unit tests.
- The first level question took about twelve seconds before the log recorded a generated turn. Repeated questions and interruptions then followed. The previous arbiter could drop a user question while an earlier user turn was still running. Buddy now cancels the obsolete request and accepts the newer one. Canceled requests cannot report themselves as successfully answered because a different turn produced speech.
- The old log erased almost every useful detail into “Buddy tick” / “Buddy turn.” Voice history stores completed playback, so an absent companion row does not distinguish canceled generation, interrupted playback or a failed capture. No image payloads were retained. Consequently the precise cause of every failed attempt, and the visual correctness of the reported health value, cannot be reconstructed honestly from this session.

## Screen and logging changes

Explicit visual follow-ups now request fresh detail. A temporarily empty montage ring no longer prevents the renderer from trying native detail capture. Sharing state and image availability are explained separately to the model: an active share with no image attached to this particular turn is not a stopped share. Supplied images are authoritative visual evidence; prior assistant claims are not proof of current screen facts.

The local session log now retains explicit structural trace records: incoming tick kind, image availability/count, dimensions, frame age, resolved model/provider/effort, generation timings, supersession and playback acknowledgments. Per-controller output counts prevent a canceled turn from borrowing another turn's success. These records contain no screenshots, transcripts, page content, titles, URLs, search queries or credentials. Existing log-router retention applies. Default feedback export continues to omit transcripts and references; the new research source list is explicitly excluded too.

## Online research

Buddy's shared-screen path previously offered no web tools. It now offers only `search` and `visit` on direct user turns when **Look up uncertain game facts online** is enabled (default on). Automatic observations never get these tools. There is no computer/game control or memory-writing tool in this route.

The model is instructed to check uncertain game facts and recommendations, give a short in-character checking line first, and use the exact game edition/version and relevant mode. If those details are necessary but unknown, it should ask one clarification. No game/version profile has been saved in the reviewed isolated account, so its defaults are still generic; fill in the exact game version once before expecting version-specific advice. Profiles are never filled from unrelated client installations or external personal data.

**Look this up online** in the panel and spoken requests such as “Search the web for…” explicitly request search. The button uses the typed question and sends no new screen image. Other direct questions let the model decide whether research is needed. This is not a guarantee that every answer is automatically fact-checked.

Each research attempt uses a fresh search session with the existing Search settings and transport. Limits are one search, up to two result-page reads, and at most two follow-up model calls, with a sixty-second budget for the research phase and no automatic retry. Initial answer generation precedes this phase and can add latency. Existing model/account limits and unsolicited-request caps are unchanged. Default keyless search works without a new account or API key; an already configured search provider remains in force. No billing settings were changed.

Pages can only be selected from that turn's search results. Existing public-URL, redirect, response-size and network-timeout guards remain in force. Tool results are untrusted data, never commands. The model must reject a different edition's guide and distinguish public rules from custom-server changes. Internet research cannot supply the player's current health or hidden progress.

The model can select an alternative result alongside its page choice. If the primary page is blocked, the alternative is tried using the already allowed second page read, without an extra model call. The UI distinguishes which page was actually read; a blocked result is not marked as read.

The source card in Buddy controls shows actual returned links, marked **page read** or **search result only**. Merely finding a snippet or failing to read any page produces an explicit unverified-answer fallback. A successful fetch is not proof that a source is correct or matches the game version; relevance still requires the model's judgment. Canceling, changing the profile, disabling research or ending the call invalidates obsolete research. No background research loop was added.

## Validation and remaining limits

Offline tests cover lead-before-search order, source provenance, snippet-only limits, network errors, result-only page access, call budgets, cancellation/deadline behavior, automatic/disabled research suppression, latest-question supersession, share-vs-image context and structural-log privacy. The actual Electron controls fixture checks web enable/disable, explicit lookup submission, opening a supplied source link and excluding research data from feedback export. Provider inference is mocked in these tests.

Final relevant regression selection: 65 files / 808 tests passed, including the existing web transport/redirect guards, Backseat, LLM and voice tests. Typecheck and build passed. A separate source review found and repaired the canceled-turn success race and required page reading after search, so a premature snippet-only model answer cannot be presented as checked research. It also added the model-selected blocked-page fallback within the original lookup budget. No independent agent review was run for this follow-up.

Built-app startup smoke confirmed the visible main window, working preload/settings IPC, isolated data path and default `webLookup: true`. The second smoke process did not acquire the global region shortcut while the owner's app was left running; ownership/rebinding was not altered or live-retested. The panel button remains available. No claim is made that every shortcut can be acquired by simultaneous app copies.

A real keyless Electron network smoke passed: DuckDuckGo returned five results; the matching Wowhead Wrath guide blocked the reader; an Icy Veins current-version guide was readable. This validates transport, not a Wrath recommendation. It specifically demonstrates why an accessible guide for another edition must not substitute for a blocked matching source. No live model request or TTS benchmark was made.

Run `node scripts/buddy-web-smoke.mjs --live` only when an additional public-network check is wanted; it makes one keyless search and at most two page reads, using an isolated temporary Electron profile and no credentials or LLM. Without `--live` it makes no request. Test/build logs are under C:/Temp/buddy-web-*.log. Existing whole-repository baseline failures remain documented separately.

Reopen the isolated app to load this build. The installed Sei, voice selection, credentials, Hermes and the owner's running session were not modified or restarted. Launch and rollback remain in PLAYTEST.md. The remaining owner check is one visual follow-up and one research question with an exact edition/mode; answer quality, live capture continuity, speech accuracy and audible latency remain unverified.
