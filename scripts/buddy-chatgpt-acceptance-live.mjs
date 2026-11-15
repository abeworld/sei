/** Explicit opt-in, six selected-strategy ChatGPT requests maximum. */
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const flags = ['--profile-root', '--character-id', '--image', '--output', '--max-requests'];
const preflight = process.argv.includes('--preflight');
const hasSuite = process.argv.includes('--suite');
if (process.argv.length !== 12 + (preflight ? 1 : 0) + (hasSuite ? 2 : 0) || flags.some(flag => process.argv.filter(value => value === flag).length !== 1) || process.argv.filter(value => value === '--preflight').length > 1 || process.argv.filter(value=>value==='--suite').length>1) {
  throw new Error('Explicitly pass --profile-root, --character-id, --image, --output and --max-requests 6.');
}
const option = name => process.argv[process.argv.indexOf(name) + 1];
const args = {
  profileRoot: path.resolve(option('--profile-root')),
  characterId: option('--character-id'), image: path.resolve(option('--image')),
  output: path.resolve(option('--output')), maxRequests: Number(option('--max-requests')),
  preflight,
  suite: hasSuite ? option('--suite') : 'core',
  runId: randomUUID(),
};
if (!['core','knowledge'].includes(args.suite) || args.maxRequests !== 6 || !/^[0-9a-f-]{36}$/i.test(args.characterId) || path.basename(path.dirname(args.profileRoot)) !== 'profiles') {
  throw new Error('Expected an existing profiles/<scope> root, character UUID and explicit --max-requests 6.');
}
const userRoot = path.resolve(args.profileRoot, '../..');
const relativeOutput = path.relative(userRoot, args.output);
if (!relativeOutput.startsWith('..' + path.sep) && relativeOutput !== '..' && !path.isAbsolute(relativeOutput)) {
  throw new Error('Acceptance output must be outside the owner userData root.');
}
await readFile(args.image); // Fail before reserving a report when the fixture is absent.
await mkdir(path.dirname(args.output), { recursive: true });
const reservation = await open(args.output, 'wx'); // Every existing report is refused, including zero-request failures.
await reservation.writeFile(JSON.stringify({ schemaVersion: 1, runId: args.runId, status: 'reserved', requests: 0, results: [], journal: [] }, null, 2));
await reservation.close();
const scratch = await mkdtemp(path.join(tmpdir(), 'buddy-chatgpt-acceptance-'));
let helper;
try {
  const entry = path.join(scratch, 'entry.cjs');
  await build({ entryPoints: ['scripts/buddy-chatgpt-acceptance.ts'], outfile: entry, bundle: true, platform: 'node', format: 'cjs', external: ['electron'], target: 'node22', logLevel: 'error' });
  helper = spawn(path.resolve('node_modules/electron/dist/electron.exe'), [entry], {
    windowsHide: true, stdio: 'ignore',
    env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined, BUDDY_ACCEPTANCE_ARGS: JSON.stringify({ ...args, scratch }) },
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { helper.kill(); reject(new Error('Acceptance helper exceeded eight minutes.')); }, 480_000);
    helper.once('exit', () => { clearTimeout(timer); resolve(); });
    helper.once('error', () => { clearTimeout(timer); reject(new Error('Acceptance helper could not start.')); });
  });
  const report = JSON.parse(await readFile(args.output, 'utf8'));
  console.log(JSON.stringify({ output: args.output, status: report.status, requests: report.requests, passed: report.results?.filter(result => result.passed).length ?? 0, error: report.error ?? null }));
  if (report.status !== (preflight ? 'preflight-complete' : 'complete') || report.results.some(result => !result.passed)) process.exitCode = 1;
} finally {
  if (helper && helper.exitCode === null) helper.kill();
  if (path.dirname(scratch) !== path.resolve(tmpdir()) || !path.basename(scratch).startsWith('buddy-chatgpt-acceptance-')) throw new Error('Unexpected helper cleanup path.');
  await rm(scratch, { recursive: true, force: true });
}
