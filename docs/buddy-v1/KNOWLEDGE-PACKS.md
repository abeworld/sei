# Local knowledge packs and speech corrections

This checkpoint adds preloaded, versioned reference packs. Selection follows the
pinned profile or compatible confirmed game facts. Generic games remain supported.
The Buddy panel has **Use WoW 3.3.5 pack** and **Use MW4 DMZ pack** presets; selecting
one preserves existing profiles and creates an empty player brief.

## Coverage and provenance

- **WoW 3.3.5a, build 12340:** 17 curated ability records covering Hunter
  escape/control, selected Druid movement/roots, Mage escape/interrupt and Rogue
  mobility/interrupt. This includes Steady Shot's baseline first training level 50.
  Training prerequisites come from pinned AzerothCore data at
  `2032cc40acdf712b9ecb691c4a2bf417ed7d1502`; effects were checked against local
  extracted Spell.dbc descriptions, SHA256
  `d5cce1a83550dcfa9eb2f0251dbb11fd24c272534b2b1a9b230924a44d817ab3`.
  The pack distributes short paraphrases, not the DBC asset. Source URLs,
  locators and extraction provenance are in `src/shared/buddyKnowledgeData/wow335.ts`.
- **Modern Warfare 4 DMZ, 2026 / Season 1:** 12 facts from official published
  Call of Duty DMZ, deep-dive and Season 1 pages. Coverage includes extraction,
  FOB, operator progression, recovery, escalation, Field Upgrades and the
  published X01 overview. MWII DMZ mechanics are excluded. Sources are in
  `src/shared/buddyKnowledgeData/mw4dmz.ts`.

Both packs were checked on 2026-11-15. They are starter references, not exhaustive
game databases. Custom-realm changes, later patches, inventory and current enemy
state are unverified. Eligibility to learn is distinct from learned or usable now.
Missing records do not prove an ability absent.

## Runtime behavior

Retrieval is synchronous and local, with role tags and aliases. There is no added
network, embedding or model request. Up to six facts, source metadata and user
notes share one 4,000-character prompt budget; ordinary social/opinion turns get
no reference payload. Notes retain their unverified provenance label. Explicit
identity and edition corrections invalidate stale manual-context fallbacks.
Structural traces record pack ID, hit count, payload size and lookup duration.

Speech continuations preserve a syntactically unfinished question for at most
12 seconds, three fragments or 2,800 characters, without a debounce. Audible
answers, manual stop/correction, typed input and call/share/profile changes clear
the carry. Raw recognized words remain visible for correction. The death guard
supports qualified retrospective reviews and bounded user-reported event context
without accepting a fresh unsupported current-death assertion.

## Verification checkpoint before overnight push

- 168 focused tests passed, plus application TypeScript checks.
- Expanded offline Electron journey: all 14 checks passed through production
  renderer stores, capture worker, preload IPC, main prompt routing, ChatGPT SSE
  adapter and completed audio playback. Devices, STT/TTS and inference were
  synthetic; no external inference requests were made.
- Combined local lookup benchmark: 1,000 synthetic queries, 0.263 ms p95,
  10.702 ms maximum. This excludes module startup, model and audio latency.
- Full regression attempt: 588 files passed, one failed, three skipped;
  7,002 tests passed, two failed, nine skipped, one unhandled rejection.
  Failures are in the first two `botSupervisor.sessionEnd.test.ts` fixture cases:
  the first one-second fork wait times out, and a later summon crosses fixture
  reset, consuming the next one-shot mock. Production supervisor changes in
  this checkpoint are comments only. Investigate fixture lifecycle and cleanup;
  do not weaken its fork assertions or classify the complete suite as passing.
- The full verifier stopped at that test failure, so subsequent build/smoke
  stages were not reached in this attempt. The separately completed 14-step
  journey above remains valid evidence for the same source snapshot.
- Live knowledge acceptance made zero model requests: preflight found an expired
  token, and desktop automation was stopped before the normal app refresh
  completed. Live knowledge validation and final qualification remain pending.

Evidence remains under `%TEMP%/sei-buddy-knowledge-work-20261115` and
`%TEMP%/sei-buddy-knowledge-qualified-20261115`. The previous reliability receipt
in `RELIABILITY-UPGRADE.md` applies to its recorded earlier source hash, not this
later checkpoint. No new playtest is requested until qualification is finished.
