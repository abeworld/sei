/** Read a completed report and re-run current guards/checks without networking. */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const flags = ['--input', '--output'];
if (process.argv.length !== 6 || flags.some(flag => process.argv.filter(value => value === flag).length !== 1)) throw new Error('Pass --input <existing six-request report> --output <new replay report>.');
const option = name => process.argv[process.argv.indexOf(name) + 1];
const input = path.resolve(option('--input')), output = path.resolve(option('--output'));
if (input.toLowerCase() === output.toLowerCase()) throw new Error('Replay must use a separate output.');
const source = await readFile(input);
const sha256 = createHash('sha256').update(source).digest('hex');
const scratch = await mkdtemp(path.join(tmpdir(), 'buddy-acceptance-replay-'));
try {
  const entry = path.join(scratch, 'replay.cjs');
  await build({ entryPoints: ['scripts/lib/buddyAcceptanceReplay.ts'], outfile: entry, bundle: true, platform: 'node', format: 'cjs', target: 'node22', logLevel: 'error' });
  const { replayAcceptanceReport } = createRequire(import.meta.url)(entry);
  const report = replayAcceptanceReport(JSON.parse(source.toString('utf8')), { path: input, sha256 });
  await mkdir(path.dirname(output), { recursive: true });
  const handle = await open(output, 'wx'); // No original or previous replay may be overwritten.
  try { await handle.writeFile(JSON.stringify(report, null, 2)); await handle.sync(); }
  finally { await handle.close(); }
  if (createHash('sha256').update(await readFile(input)).digest('hex') !== sha256) throw new Error('Source report changed during replay.');
  console.log(JSON.stringify({ output, sourceSha256: sha256, sourceRequests: 6, requests: 0, originalPassed: report.source.passed, replayPassed: report.results.filter(result => result.passed).length }));
  if (report.results.some(result => !result.passed)) process.exitCode = 1;
} finally {
  if (path.dirname(scratch) !== path.resolve(tmpdir()) || !path.basename(scratch).startsWith('buddy-acceptance-replay-')) throw new Error('Unexpected replay cleanup path.');
  await rm(scratch, { recursive: true, force: true });
}
