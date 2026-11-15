/** Repeatable offline qualification. Never reads an account or calls a model. */
import { spawn, execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const argument = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const logs = path.resolve(argument('--logs-dir') ?? path.join(tmpdir(), `sei-buddy-verify-${new Date().toISOString().replace(/[:.]/g, '-')}`));
await mkdir(logs, { recursive: true });
async function sourceHash() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0')
    .filter(file => /^(src\/|scripts\/|package(?:-lock)?\.json$|(?:tsconfig|vitest|electron\.vite).*\.(?:json|ts)$)/.test(file))
    .filter(file => /\.(?:[cm]?[jt]sx?|json|css)$/.test(file)).sort();
  const hash = createHash('sha256');
  for (const file of files) { hash.update(file + '\0'); hash.update(await readFile(file)); }
  return hash.digest('hex');
}
const result = { sourceHash: await sourceHash(), head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), steps: [], passed: false };
const steps = [
  ['typecheck', ['node_modules/typescript/bin/tsc', '--build']],
  ['e2e-types', ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.buddy-e2e.json']],
  ['e2e-renderer-types', ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.buddy-e2e-web.json']],
  ['tests', ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=4']],
  ['knowledge-latency', ['--import', 'tsx', 'scripts/buddy-knowledge-benchmark.ts', '--output', path.join(logs, 'knowledge-latency.json')]],
  ['build', ['node_modules/electron-vite/bin/electron-vite.js', 'build']],
  ['capture', ['scripts/buddy-capture-smoke.mjs']],
  ['controls', ['scripts/buddy-ui-smoke.mjs']],
  ['journey', ['scripts/buddy-e2e.mjs', '--output', path.join(logs, 'journey.json')]],
  ['startup', ['scripts/smoke-buddy.mjs']],
];
try {
  for (const [name, args] of steps) {
    const started = Date.now();
    console.log(`Checking ${name}...`);
    let output = '';
    const code = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, { cwd: process.cwd(), env: process.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.on('data', chunk => { output += chunk; });
      child.once('error', reject); child.once('close', resolve);
    });
    await writeFile(path.join(logs, name + '.log'), output);
    result.steps.push({ name, passed: code === 0, ms: Date.now() - started });
    if (code !== 0) {
      console.error(output.split('\n').slice(-65).join('\n'));
      throw new Error(`${name} failed; see ${path.join(logs, name + '.log')}`);
    }
    console.log(`Passed ${name} (${Math.round((Date.now() - started) / 1000)}s)`);
  }
  result.finalSourceHash = await sourceHash();
  if (result.finalSourceHash !== result.sourceHash) throw new Error('Source changed during qualification; rerun against a stable checkout.');
  result.passed = true;
} finally {
  await writeFile(path.join(logs, 'verification.json'), JSON.stringify(result, null, 2));
  console.log('Verification evidence:', logs);
}
