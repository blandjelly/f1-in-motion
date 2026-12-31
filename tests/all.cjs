// Runs the layout, interactions, model, pit, autopilot, eras and ending tests at the same time and prints each one's output in turn.
const { spawn } = require('child_process');
const path = require('path');
const run = name => new Promise(ok => {
  let out = '';
  const p = spawn(process.execPath, [path.join(__dirname, name + '.cjs')]);
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', code => ok({ name, out, code }));
});
(async () => {
  const done = await Promise.all(['layout', 'interactions', 'model', 'pit', 'autopilot', 'eras', 'ending'].map(run));
  for (const { name, out, code } of done) console.log(`\n=== ${name}${code !== 0 ? ` FAILED (exit ${code})` : ''}\n${out.trimEnd()}`);
  process.exitCode = done.some(d => d.code !== 0) ? 1 : 0;
})();
