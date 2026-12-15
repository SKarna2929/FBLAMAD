// Runs the Jest suites and regenerates docs/test-report.md from the results.
// Usage: npm run test:report
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const resultsFile = path.join(os.tmpdir(), 'twg-jest-results-' + process.pid + '.json');
const run = spawnSync('npx', ['jest', '--json', '--outputFile=' + resultsFile], { cwd: root, stdio: 'inherit', shell: true });
if (!fs.existsSync(resultsFile)) {
  console.error('Jest did not produce results (exit ' + run.status + ').');
  process.exit(1);
}
const r = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
fs.unlinkSync(resultsFile);
const today = new Date().toISOString().slice(0, 10);
const out = [];

out.push('# Test report', '');
out.push(`Generated from \`npm run test:report\` on ${today}.`);
out.push('All tests are pure TypeScript (no emulator): the algorithms in `src/logic` (including Trip Copilot,');
out.push('destination search parsing and ranking, and budgeting analytics), the validator, the DocStore + outbox,');
out.push('the demo seed, automated license compliance, and source scans that guard animation threading.', '');
out.push(`**${r.numPassedTests} of ${r.numTotalTests} tests passed in ${r.numTotalTestSuites} suites.**`, '');
out.push('Other gates for a build: `npm run typecheck` (strict), `npm run lint`, and');
out.push('`npx expo export --platform android` (full Hermes bundle). The same checks run in CI');
out.push('(`.github/workflows/ci.yml`). Unit tests cannot see device-only failures; run the demo script on a');
out.push('physical phone before presenting.', '');

for (const f of [...r.testResults].sort((a, b) => a.name.localeCompare(b.name))) {
  out.push(`### \`__tests__/${path.basename(f.name)}\` — ${f.assertionResults.length} tests`, '');
  let group = null;
  for (const t of f.assertionResults) {
    const g = t.ancestorTitles.join(' › ');
    if (g !== group) {
      out.push('', `**${g}**`);
      group = g;
    }
    out.push(`- ${t.status === 'passed' ? '✅' : '❌'} ${t.title}`);
  }
  out.push('');
}

fs.writeFileSync(path.join(root, 'docs', 'test-report.md'), out.join('\n') + '\n');
console.log(`docs/test-report.md: ${r.numPassedTests}/${r.numTotalTests} tests`);
process.exit(r.success ? 0 : 1);
