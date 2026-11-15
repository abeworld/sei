/** Windowless opt-in helper. Never refreshes or writes owner credentials/state. */
import { app, nativeImage, safeStorage } from 'electron';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createChatgptProvider } from '../src/main/llm/chatgptResponses';
import { parseVault, type ChatgptSession } from '../src/main/chatgptPlan/session';
import { CHATGPT_MODELS_URL, CHATGPT_PLAN_SCOPE, CHATGPT_RESPONSES_URL, parseChatgptModels, pickReasoningEffort } from '../src/shared/chatgptPlan';
import { BuddyConfigSchema } from '../src/shared/buddyPolicy';
import { CharacterSchema } from '../src/shared/characterSchema';
import { buddyDetailPlan } from '../src/shared/buddyVisual';
import { ACCEPTANCE_CASES, ACCEPTANCE_TRUTH, buildAcceptanceTurn, evaluateAcceptance } from './lib/buddyAcceptanceCases';
import {KNOWLEDGE_ACCEPTANCE_CASES,evaluateKnowledgeAcceptance} from './lib/buddyKnowledgeAcceptanceCases';

const args = JSON.parse(process.env.BUDDY_ACCEPTANCE_ARGS ?? '{}') as {
  profileRoot: string; characterId: string; image: string; output: string; maxRequests: number; runId: string; scratch: string; preflight?: boolean; suite?: 'core'|'knowledge';
};
// Configure Electron before yielding: safeStorage must read the existing
// encryption context rather than a default profile created during startup.
if (args.maxRequests !== 6 || !args.profileRoot || !args.scratch || !args.runId) throw new Error('explicit-six-request-cap-required');
app.setName('Buddy V1');
app.setPath('userData', path.resolve(args.profileRoot, '../..'));
// Windows safeStorage uses the standard sessionData/userData encryption
// context. Redirecting sessionData creates a different Local State key.
for (const [kind, directory] of [['logs', 'logs'], ['crashDumps', 'crashes']] as const) {
  const target = path.join(args.scratch, directory);
  mkdirSync(target, { recursive: true });
  app.setPath(kind, target);
}
const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
let report: Record<string, any>;
let stage = 'setup', blocked = false;
const persist = async () => {
  const temporary = `${args.output}.${args.runId}.tmp`;
  await writeFile(temporary, JSON.stringify(report, null, 2), { flag: 'wx' });
  await rename(temporary, args.output);
};
function fail(code: string): never { throw Object.assign(new Error(code), { acceptanceCode: code }); }

async function run() {
  try {
    if (args.maxRequests !== 6 || !args.runId || !args.scratch) fail('explicit-six-request-cap-required');
    const reservation = JSON.parse(await readFile(args.output, 'utf8'));
    if (reservation.runId !== args.runId || reservation.status !== 'reserved' || reservation.requests !== 0 || reservation.journal.length) fail('report-reuse-refused');
    report = reservation;
    await app.whenReady();
    report.status = 'running';
    report.startedAt = new Date().toISOString();
    report.scope = { provider: 'chatgpt', modelSelection: 'configured-strategy-only', modelRequestCap: 6, refresh: false, retry: false, web: false, tts: false, fallback: false, ownerWrites: false };
    report.truth = ACCEPTANCE_TRUTH;
    report.suite = args.suite ?? 'core';
    await persist();

    stage = 'configuration';
    const config = JSON.parse(await readFile(path.join(args.profileRoot, 'config.json'), 'utf8'));
    if (config.provider !== 'chatgpt') fail('existing-provider-is-not-chatgpt');
    const settings = BuddyConfigSchema.parse(JSON.parse(await readFile(path.join(args.profileRoot, 'buddy', `${args.characterId}.json`), 'utf8')));
    const character = CharacterSchema.parse(JSON.parse(await readFile(path.join(args.profileRoot, 'characters', `${args.characterId}.json`), 'utf8')));
    if (!settings.strategyModel) fail('configured-strategy-model-missing');

    stage = 'credential-read';
    let sealed: Buffer;
    try { sealed = await readFile(path.join(args.profileRoot, 'chatgpt_accounts.bin')); }
    catch { fail('credential-vault-unreadable'); }
    if (!safeStorage.isEncryptionAvailable()) fail('safeStorage-unavailable');
    let plaintext: string;
    try { plaintext = safeStorage.decryptString(sealed!); }
    catch { fail('safeStorage-decryption-failed'); }
    let decoded: unknown;
    try { decoded = JSON.parse(plaintext!); }
    catch { fail('credential-vault-invalid-json'); }
    const vault = parseVault(decoded);
    const account = vault.accounts.find(candidate => candidate.id === vault.activeId);
    if (!account?.access_token || !account.scopes.includes(CHATGPT_PLAN_SCOPE) || !account.expires_at || account.expires_at <= Date.now() + 60_000) fail('existing-token-expired-or-unavailable-no-refresh');
    const assertUsable = () => {
      if (blocked) fail('acceptance-stopped-after-provider-error');
      if (!account.expires_at || account.expires_at <= Date.now() + 60_000) fail('existing-token-expired-no-refresh');
    };
    const session = {
      assertUsable,
      async getAccessToken(options?: { force?: boolean }) {
        if (options?.force) fail('refresh-refused');
        assertUsable();
        return { token: account.access_token!, expiresAt: account.expires_at!, accountId: account.id };
      },
      reportError() { blocked = true; },
    } as unknown as ChatgptSession;

    if (args.preflight) {
      report.status = 'preflight-complete';
      report.preflight = { decryption: 'available', token: 'currently-valid', strategyModel: settings.strategyModel, networkRequests: 0 };
      return; // Deliberately before catalog fetch or provider construction.
    }

    stage = 'model-catalog';
    report.journal.push({ kind: 'catalog', startedAt: new Date().toISOString() });
    await persist();
    const catalogResponse = await fetch(CHATGPT_MODELS_URL, { headers: { Authorization: `Bearer ${account.access_token}` }, signal: AbortSignal.timeout(15_000), redirect: 'error' });
    if (!catalogResponse.ok) fail('model-catalog-unavailable');
    const model = parseChatgptModels(await catalogResponse.json()).find(candidate => candidate.slug === settings.strategyModel);
    if (model?.accepts_images !== true) fail('configured-strategy-vision-model-unavailable');
    const effort = pickReasoningEffort(model.reasoning_levels, 'deep');
    report.model = model.slug;
    report.effort = effort;
    report.personaSha256 = digest(JSON.stringify({ persona: character.persona, name: character.name }));

    stage = 'image-fixture';
    const original = await readFile(args.image);
    const image = nativeImage.createFromBuffer(original), dimensions = image.getSize();
    if (image.isEmpty() || dimensions.width !== ACCEPTANCE_TRUTH.width || dimensions.height !== ACCEPTANCE_TRUTH.height) fail('synthetic-fixture-must-be-2560x1440');
    const plan = buddyDetailPlan(dimensions.width, dimensions.height, true);
    const images = [image.resize({ width: plan.width, height: plan.height }).toJPEG(92), ...plan.tiles.map(rect => image.crop(rect).toJPEG(92))].map(bytes => bytes.toString('base64'));
    report.fixture = { sha256: digest(original), ...dimensions, imageCount: images.length };

    for (const scenario of args.suite === 'knowledge' ? KNOWLEDGE_ACCEPTANCE_CASES : ACCEPTANCE_CASES) {
      stage = scenario.id;
      assertUsable();
      const turn = buildAcceptanceTurn(scenario, character, images);
      const record: Record<string, any> = { kind: 'model', index: report.requests + 1, scenario: scenario.id, model: model.slug, effort, status: 'prepared' };
      const provider = createChatgptProvider({ model: model.slug, reasoningEffort: effort, vision: 'yes', session,
        fetchImpl: async (input, init) => {
          assertUsable();
          if (String(input) !== CHATGPT_RESPONSES_URL || init?.method !== 'POST') fail('unexpected-provider-request-refused');
          if (record.status !== 'prepared' || report.requests >= args.maxRequests) fail('request-cap-or-retry-refused');
          record.status = 'dispatched';
          record.startedAt = new Date().toISOString();
          record.requestSha256 = digest(String(init.body ?? ''));
          report.requests++;
          report.journal.push(record);
          await persist(); // Write the attempt journal BEFORE any model dispatch.
          assertUsable();
          return fetch(input, { ...init, redirect: 'error' });
        },
      });
      const startedAt = Date.now();
      let firstTextMs: number | null = null;
      const result = await provider.call({ system: turn.system, messages: turn.messages, tools: [],
        maxTokens: 1000, maxRetries: 0, timeoutMs: 60_000, signal: AbortSignal.timeout(70_000),
        onTextDelta: () => { firstTextMs ??= Date.now() - startedAt; },
      });
      const raw = result.text ?? result.content.filter(block => block.type === 'text').map(block => (block as { text: string }).text).join(' ');
      record.status = 'completed';
      record.completedAt = new Date().toISOString();
      report.results.push({ scenario: scenario.id, model: model.slug, effort, ms: Date.now() - startedAt, firstTextMs,
        question: scenario.question, raw, ...(args.suite === 'knowledge' ? evaluateKnowledgeAcceptance(scenario,raw,turn.conversation) : evaluateAcceptance(scenario, raw, turn.conversation)), stopReason: result.stopReason, usage: result.usage });
      await persist();
    }
    report.status = 'complete';
    report.completedAt = new Date().toISOString();
  } catch (error) {
    if (!report) { app.exit(1); return; }
    report.status = 'stopped';
    report.stage = stage;
    // Never serialize upstream errors, request headers, session/vault data or tokens.
    const tagged = error as { acceptanceCode?: string; code?: string };
    report.error = tagged.acceptanceCode ?? (/^CHATGPT_[A-Z_]+$/.test(tagged.code ?? '') ? tagged.code : 'acceptance-check-failed');
  } finally {
    if (report) await persist();
    app.exit(report?.status === 'complete' || report?.status === 'preflight-complete' ? 0 : 1);
  }
}
void run();
