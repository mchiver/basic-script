/*
 * Browser scenarios: the BASIC engine running in a real browser, loaded with script tags
 * (tests/browser/basic.html), with no host around it.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { scenario } = require('./run');

const CONFORMANCE = path.join(__dirname, '..', 'conformance');

function findPrograms(folder) {
  let found = [];
  fs.readdirSync(folder, { withFileTypes: true }).forEach(function (entry) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) found = found.concat(findPrograms(full));
    else if (/\.bas$/i.test(entry.name)) found.push(full);
  });
  return found.sort();
}

async function openEngine(context, t) {
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', function (error) { page.problems.push('page error: ' + error.message); });
  page.on('console', function (message) { if (message.type() === 'error') page.problems.push('console error: ' + message.text()); });
  await page.goto(t.base + 'tests/browser/basic.html');
  await page.waitForFunction(function () { return window.BasicScript && BasicScript.Runtime; });
  return page;
}

scenario('basic: every conformance program gives the same result in the browser as under Node', async function (context, t) {
  const assert = t.assert;
  const page = await openEngine(context, t);
  const programs = findPrograms(CONFORMANCE).map(function (file) {
    const base = file.replace(/\.bas$/i, '');
    return {
      name: path.relative(CONFORMANCE, file).split(path.sep).join('/'),
      source: fs.readFileSync(file, 'utf8'),
      out: fs.existsSync(base + '.out') ? fs.readFileSync(base + '.out', 'utf8') : '',
      err: fs.existsSync(base + '.err') ? fs.readFileSync(base + '.err', 'utf8').trim() : null
    };
  });
  assert.ok(programs.length > 500, 'found the conformance programs');

  // Same conditions as tests/conformance.test.js: fixed clock, no host globals or dialogs, a step limit.
  const results = [];
  for (let start = 0; start < programs.length; start += 100) {
    // The script is known by its file name, as under the Node runner (Err.Source shows it).
    const batch = programs.slice(start, start + 100).map(function (p) { return { name: path.basename(p.name), source: p.source }; });
    results.push.apply(results, await page.evaluate(async function (items) {
      const fixedNow = new Date(2026, 11, 14, 15, 30, 45);
      const answers = [];
      for (const item of items) {
        const lines = [];
        let failure = null;
        try {
          const runtime = new BasicScript.Runtime({
            maxSteps: 20000000,
            host: { print: function (line) { lines.push(line); }, now: function () { return fixedNow; } }
          });
          runtime.load(BasicScript.compile(item.source, { name: item.name }));
          await runtime.run();
        } catch (error) {
          if (error instanceof BasicScript.CompileError) failure = 'compile line ' + error.line;
          else if (error instanceof BasicScript.RuntimeError) failure = 'runtime ' + error.number + ' line ' + error.line;
          else failure = 'unexpected ' + error.name + ': ' + error.message;
        }
        answers.push({ output: lines.map(function (line) { return line + '\n'; }).join(''), failure: failure });
      }
      return answers;
    }, batch));
  }

  const wrong = [];
  programs.forEach(function (program, i) {
    const actual = results[i];
    let problem = null;
    if (actual.output !== program.out) problem = 'printed ' + JSON.stringify(actual.output) + ', expected ' + JSON.stringify(program.out);
    else if (!program.err && actual.failure) problem = 'failed with ' + actual.failure;
    else if (program.err && !actual.failure) problem = 'ran to the end, expected ' + program.err;
    else if (program.err && actual.failure.indexOf(program.err) !== 0) {
      // "runtime 11" matches "runtime 11 line 3"; "compile line 2" must match exactly.
      const sameKind = actual.failure.split(' line ')[0] === program.err.split(' line ')[0];
      if (!sameKind || / line /.test(program.err)) problem = 'failed with ' + actual.failure + ', expected ' + program.err;
    }
    if (problem) wrong.push(program.name + ': ' + problem);
  });
  assert.deepEqual(wrong, []);
  assert.deepEqual(page.problems, []);
});

scenario('basic: a long-running script leaves the page responsive, waits on promises, and can be stopped', async function (context, t) {
  const assert = t.assert;
  const page = await openEngine(context, t);
  const result = await page.evaluate(async function () {
    const lines = [];
    const waits = [];
    const runtime = new BasicScript.Runtime({
      globals: {
        Slow: { Double: function (n) { return new Promise(function (resolve) { setTimeout(function () { resolve(n * 2); }, 30); }); } },
        Doc: document
      },
      host: {
        print: function (line) { lines.push(line); },
        msgBox: function (prompt) { waits.push(prompt); return new Promise(function (resolve) { setTimeout(function () { resolve(6); }, 30); }); }
      }
    });
    runtime.load(BasicScript.compile([
      'Function Busy(n)',
      '  Dim i, total',
      '  For i = 1 To n : total = total + i Mod 7 : Next',
      '  Busy = total',
      'End Function',
      'Sub Forever()',
      '  Do : Loop',
      'End Sub',
      'Debug.Print Slow.Double(4) + Slow.Double(5) * 2',
      'If MsgBox("Go on?", vbYesNo) = vbYes Then Debug.Print "yes"',
      'Debug.Print Doc.Title'
    ].join('\n'), { name: 'Browser.bas' }));
    await runtime.run();

    // While a three-million-iteration loop runs, a timer on the page must keep firing.
    let ticks = 0;
    const timer = setInterval(function () { ticks++; }, 5);
    const began = performance.now();
    const total = await runtime.call('Busy', [3000000]);
    const busyMs = performance.now() - began;
    const ticksDuringLoop = ticks;

    // An endless loop can be stopped from outside.
    const endless = runtime.call('Forever');
    setTimeout(function () { runtime.abort(); }, 50);
    const stopped = await endless.then(function () { return 'finished'; }, function (error) { return error.constructor.name; });
    clearInterval(timer);
    return { lines: lines, waits: waits, total: total, busyMs: busyMs, ticksDuringLoop: ticksDuringLoop, stopped: stopped };
  });
  assert.deepEqual(result.lines, ['28', 'yes', 'BasicScript in the browser']);
  assert.deepEqual(result.waits, ['Go on?']);
  assert.equal(result.total, 8999997);
  assert.ok(result.ticksDuringLoop >= 3, 'the page\'s timer fired ' + result.ticksDuringLoop + ' times during a loop of ' + Math.round(result.busyMs) + ' ms');
  assert.equal(result.stopped, 'AbortError');
  assert.deepEqual(page.problems, []);
});

scenario('access: in the browser a script reaches an address only after the gate allowed it', async function (context, t) {
  const assert = t.assert;
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', function (error) { problems.push('page error: ' + error.message); });
  await page.goto(t.base + 'tests/browser/access.html');
  await page.waitForFunction(function () { return window.BasicScript && BasicScript.access && BasicScript.access.web; });
  const result = await page.evaluate(async function (base) {
    const asked = [];
    const runtime = new BasicScript.Runtime({
      maxSteps: 100000,
      host: { allow: function (act) { asked.push(act.kind + ' ' + act.target + ' ' + act.script + ':' + act.line); return act.target.indexOf('/access') >= 0; } }
    });
    runtime.setGlobal('Web', BasicScript.access.web(runtime));
    runtime.load(BasicScript.compile([
      'Function Fetch(address)',
      '  Fetch = Web.Get(address)',
      'End Function',
      'Function Careful(address)',
      '  On Error Resume Next',
      '  Web.Get address',
      '  Careful = Err.Number',
      'End Function'
    ].join('\n'), { name: 'Net.bas' }));
    await runtime.run();
    const text = await runtime.call('Fetch', [base + 'tests/browser/access.html']);
    const refused = await runtime.call('Careful', [base + 'tests/browser/basic.html']);
    const missing = await runtime.call('Fetch', [base + 'tests/browser/access-absent.html']).then(function () { return 'answered'; }, function (error) { return error.number + ' ' + error.message; });
    return { found: text.indexOf('BasicScript and the web in the browser') >= 0, refused: refused, missing: missing, asked: asked };
  }, t.base);
  assert.equal(result.found, true);
  assert.equal(result.refused, 70);
  assert.match(result.missing, /^440 .*answered 404/);
  assert.deepEqual(result.asked, [
    'web.send ' + t.base + 'tests/browser/access.html Net.bas:2',
    'web.send ' + t.base + 'tests/browser/basic.html Net.bas:6',
    'web.send ' + t.base + 'tests/browser/access-absent.html Net.bas:2'
  ]);
  assert.deepEqual(problems, []);
});
