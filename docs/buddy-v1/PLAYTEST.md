# Buddy V1 â€” one consolidated playtest

## Launch and one-time setup

Double-click `Launch Buddy V1.cmd` in the repository root. This opens the built app with the dedicated **Buddy V1** development profile. It uses `%APPDATA%/Buddy V1`, not `%APPDATA%/Sei`. The installed Sei app and Hermes are untouched. Close the experiment before launching another copy of it.

On the first launch, complete the ordinary onboarding and sign in through the supported UI. Select your existing Buddy from your account/library, or use the existing supported character import if you have an export. Keep his persona and voice selection. Re-enter any required ElevenLabs secret through Settings yourself; no credentials or token files were copied. Select your existing ChatGPT-plan connection and inspect its available model list. The reported Luna baseline is a preference, not a claim about authenticated availability. Existing model/voice settings remain available in Settings.

Start a voice call with Buddy, share a game window, and open **Buddy** at the top right of the call. Configure before returning to the game. The profile panel is in the main call window; use global shortcuts while the game is foreground.

## Essential controls

- **Ctrl+Alt+F:** toggle focus. Focus cancels unsolicited work/audio while direct questions remain available.
- **Ctrl+Alt+I:** inspect the shared view using the inspection question entered in the panel. A readable current detailed snapshot is attached; an armed referred-to view can accompany it.
- **Ctrl+Alt+Space:** toggle deliberate microphone input when push-to-talk is enabled. Press to begin, speak, press to finish. This is toggle-to-talk, not a global hold key. Right Alt also works while the app itself has keyboard focus.
- Mic mute, output mute, stop speaking and stop sharing remain separate. Focus does not mute the microphone or stop selected-window capture.
- Spoken exact commands include `focus`, `let's chat`, `just keep me company`, `less commentary`, `ask me a trivia question`. Quoted/game dialogue does not invoke these commands.

Shortcuts may be unavailable if another application has reserved them. The panel buttons remain the fallback. No automatic speaker/addressee recognition is promised: enable deliberate input when chatting with friends.

## Defaults and usage

The 15 November [reliability upgrade](RELIABILITY-UPGRADE.md) adds session-owned
capture, timeline evidence for event review, guarded sentence streaming and
shortcuts that stay available while navigating during a Buddy call. Automatic
event candidates remain bounded by focus/quiet, backoff and usage caps.

Balanced sociability; advice on request; checked trivia enabled; hints first; generic profile; clips off. Automatic model requests are locally bounded (60-second minimum for Chatty, 120 seconds for Balanced, increasing engagement backoff, 6 per ten minutes and 60 per share session). Unsolicited playback is capped at two exposed turns per ten minutes. Direct requests bypass those unsolicited limits, not provider or account quotas. Turning on focus suppresses automatic inference; silence still counts toward request admission.

Unknown attention is conservative. Say **let's chat** to invite initiative; recent direct input also supplies a bounded invitation. Busy cues suppress it. These are coarse interruptibility hints, not reliable combat/cutscene recognition. Do not judge success solely by the number of remarks.

Selected images and text are sent to your chosen model provider; speech synthesis may use ElevenLabs. Local capture does not make those requests local. Diagnostics show actual resolved model/provider/effort where known, fallback and metadata. Unknown consumption stays unknown. This candidate runs no automatic paid benchmark. For the first live smoke check, choose one direct question, one inspect request and one trivia exchange; further ordinary play uses your normal provider limits. Do not enable an automated benchmark without an explicit spending/request cap.

## One ordinary-play round

Use two contrasting games you already own. No new installation is needed.

1. Share a window and have an ordinary conversation. Invite chat; leave room for one unsolicited opener. Ignore it and check that Buddy does not nag or immediately replace it.
2. Tell him something unrelated to the screen. Change scenes; check the conversation is preserved.
3. During demanding play, toggle Focus. Ask a direct question. Release focus when ready, without expecting a burst of queued remarks.
4. Show a readable item, quest panel or settings page and use Inspect. Then show something ambiguous. Look for a useful supported answer and honest limits. Start referring to one view and switch before finishing to test the referent/current distinction.
5. Pin a profile with title/version, hints-first preference and a small sourced note. Optionally enter your character/build in **Player context** and what you want to do in **Current goal**. Check a hint, a full solution, and a text follow-up using the panel. Switch profiles; the manual context and reference matches should follow the selected profile.
6. Request trivia, answer it, then ask something unrelated. It should use the checked answer key without forcing the topic back.
7. Enable deliberate input while speaking to friends. Outside the input window, no new Buddy microphone turn should be created.
8. Mark one interaction useful, annoying or wrong. Refresh diagnostics and export feedback from the panel. Export contains metadata, no screenshots, transcripts, reference text or credentials. Clear diagnostics when finished.

Give one consolidated verdict: enjoyable, useful, distracting, inaccurate or too slow, with a few marked examples. Evaluate companionship and visual help separately. Mock tests cannot establish either subjective result.

## Safe rollback

Close Buddy V1 and reopen your normal installed Sei shortcut. No installation or update channel was replaced. Disable **Buddy V1 experiment** in the panel to compare the stock Backseat path inside the isolated profile. Keep quiet/on-request settings as another comparison.

Keep `%APPDATA%/Buddy V1` for continuation. If you later want to remove experimental data, close the experiment and rename that exact folder first; no deletion is necessary for rollback. Do not delete or modify `%APPDATA%/Sei`. Knowledge restore is in the panel and refuses to overwrite knowledge changed since compaction.

## Developer recheck

Use the local Node 22 runtime from `C:/Temp/buddy-v1-runtime/node-v22.23.5-win-x64` in the current shell PATH, then `npm run typecheck`, targeted tests, and `npm run build`. `node scripts/smoke-buddy.mjs` launches a separate smoke profile without signing in or making model requests; `--evidence` explicitly opts into a local screenshot. See VERIFICATION.md for exact completed checks and inherited failures.


## Additional correction and region tools

The Buddy panel now shows Heard you say and Corrected question. Edit and press Send correction to submit an explicitly targeted correction; earlier history is retained.

For hover tooltips, keep the pointer over the game and press Ctrl+Alt+Shift+I to freeze the view. Alternatively, Choose screen region opens a frozen local preview of your selected shared window. Drag a rectangle (or use percentage fields), then Send selected region. Opening/editing a preview makes no model request. Discard/Escape closes it, and it expires after one minute. Share, call or pinned-profile changes clear it. No screenshot is saved by this feature.

If local speech processing cannot keep up, it drops stale/queued work and displays a notice; pause between questions or try Balanced quality. See USABILITY-IMPROVEMENTS.md for offline test evidence and limits.

## Optional game context and follow-up help

Player context and Current goal start empty. They contain only what you type into that game profile; no other apps are scanned and screenshots do not automatically populate them. For example, you could enter “level 22 mage, mostly solo” and “finish quests in this zone.” These are examples, not preloaded facts about your character. Fields save locally with the profile and are sent as quoted, potentially outdated context to your configured model when Buddy responds. Update them as you progress, or use Clear player context and goal. Clearing fields does not erase earlier conversation history.

Help for this question lets you choose the saved spoiler preference, one hint, or a full solution. This control applies to questions submitted from the panel; it does not change the saved profile or spoken questions' default preference. Inspect and selected-region requests can use that choice too.

Ask follow-up without screenshot submits the panel question using existing conversation and local references. It attaches no new image or shared-game audio and makes one ordinary user request. The selected-window capture loop continues under your existing sharing settings. This is useful for “why?” or “explain that recommendation”; use an inspection again if Buddy needs exact screen details. Earlier images are not retained as searchable visual memory. A live call and share are required for this panel route. There is no automatic retry if a request fails or is dropped.

Preview matching local references shows the same bounded lexical matches used for the panel question, with profile/version, note line and any supplied source. It makes no web or model request. In notes, use Markdown headings for separate topics and a `Source: https://…` line within each section. URLs are labels supplied by you, not proof that the content was fetched or checked. The feature is a small local reference lookup, not a universal game guide database.

For the character-name reading regression, reopen the isolated app to load the updated build, show the character panel and ask “What's my character's name?” or use Inspect. Character/name/stat questions now request detailed imagery, and 1440p sources include native text crops. Refresh diagnostics if it still fails: `visual:input` reports detail/montage/none and image count; `visual:source` reports dimensions and crop count. These fields contain metadata, not screenshots. See FEEDBACK-FIXES.md for the offline check using the supplied screenshot and the remaining live-model limitation.

## Online questions and visual follow-ups

The latest build also requests detail for “Can you see it now?” / “Can you check?” and tells Buddy explicitly that a share can remain active even when no image was attached to a particular turn. A newer question supersedes an older Buddy request; no discarded turn should count as a completed answer. Local session logs now retain structural capture/timing/playback metadata so further failures can be diagnosed without saving screenshots or adding transcripts to diagnostic logs.

For online help, enter the exact game version in the profile, enable **Look up uncertain game facts online**, and ask a specific question with the mode—solo leveling, dungeon DPS or PvP, for example. Buddy can choose search when facts need checking. To request it explicitly, say “Search the web for…” or put the question in the panel and press **Look this up online**. Expect a checking line, a bounded wait, and source links in the Buddy panel. A search snippet is not a verified page; sites can block automated readers. A blocked or mismatched source must lead to an honest limitation rather than a guessed answer. Public guides do not establish private-server tuning.

Research uses the existing Search settings and provider limits. Each attempt permits one search, two page reads and two additional model calls, with no automatic retries. It is direct-request behavior, not background browsing. Disabling lookup, changing profiles, stopping the answer, asking a new question or ending the call cancels obsolete work. Source URLs and titles are excluded from feedback export. See LOG-REVIEW-AND-WEB.md for the reviewed session, confirmed causes and live-test limits.

## Response progress and deliberate retry

During a Buddy call with an active share, a compact status stays below the Buddy button even when its settings are collapsed. It distinguishes preparing the question, thinking with or without an attached screen image, checking online, preparing voice, actual playback, completion and interruption/failure. The elapsed counter measures response work after the backend accepts the request; it does not benchmark microphone transcription. “Reading screen and thinking” means the request includes an image, not that every small label was successfully read. There are no invented progress percentages or completion estimates.

For a long answer, the status offers **Stop answer** and a reminder after fifteen seconds that nothing retries automatically. Stop also invalidates local capture work that has not yet been submitted, preventing a stopped question from being sent after an image finishes encoding. A research checking line finishing playback does not mark the main answer finished. The status tracks the current request; old turn callbacks cannot replace a newer request's progress.

**Reuse last voice question** copies the latest recognized words into the existing inspection-question field, with the saved spoiler preference selected. It sends nothing. Review/edit those words, then explicitly choose Inspect, a fresh selected region, or Look this up online. New inspection uses current evidence; this control does not replay a saved screenshot. For questions over the inspection field's 1,000-character limit, use Corrected question instead. Ordinary voice calls without an active share retain their existing call UI.

One useful check when convenient: ask a visual question and watch the status change through generation and playback; ask an online question and verify the short checking line does not finish its progress; then reuse a recognized question and confirm that no response starts until you submit it. Live timing and spoken quality still need an owner playtest.

## Game brief and quick in-game help

The top of the open Buddy panel now shows a **Game brief**: the selected game's title, edition/version, saved player context, goal, play mode and spoiler preference. It is a view of your manually entered profile, not an AI summary or live game telemetry. Nothing is filled automatically. **Edit game brief** jumps to the existing profile editor. Choose a Play mode such as Solo leveling, Group PvE, PvP or Exploration / relaxed; leave it unset when unknown. The brief persists with that game profile and can become outdated, so update the goal as you progress. No missing field blocks ordinary conversation or inspecting a readable label.

Three buttons ask directly using a fresh shared view:

- **Next useful step:** one useful action toward your saved goal, why it helps, and a prerequisite if needed. If essential progress/location is missing, Buddy should ask for that one detail rather than invent a route.
- **Compare choices:** identify the visible choices and relevant stats, recommend one for your goal/mode, and explain the main trade-off. If only one option is visible, Buddy should ask to see the other.
- **Explain mechanic:** explain the selected/highlighted mechanic in plain language and give one practical use. Ambiguous referents should trigger a clarification, not a guessed ability name.

With a game shared, you can also say **“Buddy, what's next?”**, **“Compare these”**, or **“Explain this mechanic.”** These short requests now ask for detailed visual evidence. Next-step and comparison requests use the deeper route when Adaptive reasoning is enabled. Explanations retain the normal route unless explicitly asked to think more deeply. An unrelated ongoing conversation still takes precedence over game assumptions.

Quick buttons use the profile's saved spoiler preference and reset an old per-question override. They also load their question into the editable field, so you can change it and select a different hint/solution preference before a later explicit submission. Each click makes one user request under existing provider limits; opening/editing the brief makes no model request. Requests that are stopped, dropped or fail are reported, without automatic retry.

For a generic next-step question, local reference lookup also uses the selected profile's manually saved goal to find relevant notes. The preview and model use the same bounded, unverified local matches. A reminder lists missing game title, edition/version or mode for recommendations; it does not infer them from another app or assume that a public guide describes a custom server.

## Screen-context repair after the 14 November playtest

Ordinary speech while sharing now attaches a fresh overview of the selected shared window, even for short follow-ups such as “Do you see the rogue here?” or “Do you think I can kill him?” Native crops are added for visual/tactical requests. The phrase classifier controls extra crops, not whether Buddy gets an image at all. If detail capture fails, an available montage remains a fallback. **Ask follow-up without screenshot** and **Look this up online** keep their explicit screenshot-free behavior.

Short fight-assessment questions also use the saved deeper-model route when Adaptive reasoning is enabled. The Standard setting remains authoritative. Opening the panel does not make a model call, and no additional automatic calls, retries or screenshot files were added. Ordinary shared voice requests now carry an image, which can consume more provider allowance per request than the previous text-only path.

For the next focused check, share a game and ask “Do you see my screen?”, identify a visible opponent/object, then ask a short follow-up about it. The answer status should say **Screen image included** for each ordinary shared question. A prior view is earlier evidence: an opponent visible only there must not be described as currently visible. The app samples screenshots; it cannot promise continuous observation of a fast fight or that the situation is unchanged when the answer plays.

## Useful help and independent opinions — 15 November

No new configuration step is required. During a shared Buddy call, a plain statement such as **“I'm playing World of Warcraft 3.3.5. I'm a Druid. I'm level 28.”** establishes conservative, user-stated facts for this share. Those facts stay separate from player/target/pet readings. Correcting a level should not lead to another guessed replacement. Switching characters clears player facts; changing the game/profile or editing player context clears the session context. Ending the share clears it too. Your saved manual profile remains the durable context, unchanged by this feature. Recognized speech can still be wrong; the existing correction editor and manual fields remain available. Unrecognized words such as “drudge” are not silently converted into a confirmed class.

**“Which class would you play?”** is a personal-opinion question, without automatic web lookup or extra native crops. Buddy now has default tastes (control, creative escapes and calculated risks) alongside his existing persona. His default personal WoW pick is Mage, for that style of play, with existing explicit persona preferences taking precedence. This is a taste, not a best-class claim. He can appreciate Druid without switching his preference merely to agree. A preference becomes remembered conversation only after its speech is reported completed. Voice identity and saved persona are unchanged.

Requested advice should give a concrete next action, a reason, and a trade-off or prerequisite. A fight review should distinguish visible facts from events that happened between screenshots. Ordinary banter and complaints should receive conversation rather than a list of health values. Visual help, tactical decisions and requested reviews use the configured deeper route when Adaptive is enabled; Standard remains authoritative. These are existing user requests, not additional classification or verification model calls. Automatic request/playback limits, token caps and web research budgets remain unchanged. A deeper selected model can use more allowance per direct question.

The release was checked with exactly **six live ChatGPT-plan requests**: the same character-panel image, an opinion challenge, and a disadvantaged fight decision, on both Luna/low and Terra/high. All six met the focused criteria; no postprocessing guard was needed for those responses. No TTS, web lookup, API-key billing route, token refresh or credential writes were used. This is evidence for those small scenarios, not acceptance of continuous combat coaching. The detailed results and remaining limits are in USABILITY-IMPROVEMENTS.md. A game-data addon/bridge has not been added.
