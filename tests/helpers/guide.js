/*
 * Reads the pages of the guide (docs/guide/*.md) for the test that runs their examples
 * (tests/guide.test.js), and runs one.
 *
 * The conventions the pages follow:
 *
 *   ```vb file=Rules.bas     a file of the example. It is kept for the programs that follow
 *   ```js file=tools.js      on the same page.
 *   ```js run                a complete program for Node. It is run in a folder that holds the
 *                            files the page gave before it, and is followed at once by a
 *   ```text                  block holding exactly what it prints.
 *   ```js run file=app.js    the same, saved under that name (host.js without one).
 *
 *   ```vb run                a complete program in BASIC, run by the command-line runner the way
 *                            the language reference says: the code outside procedures, then
 *                            Sub Main if there is one. It is followed at once by a ```text block
 *                            holding what it prints, with the runner's message as the last line
 *                            if it ends in an error. Saved as Main.bas, or under file=.
 *   ```vb run with=A.bas,B.bas   the same, with files the page gave before it, loaded first.
 *
 *   ```vb forms              a program with forms. Nothing is drawn under Node, so it is not
 *                            compared with anything: it must load with the forms runtime, and
 *                            then Sub Main must run, or without one every form of it must be
 *                            made and shown, without an error. with= as above.
 *
 * A block with none of `file=`, `run` and `forms` is a fragment, and is not run.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const childProcess = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const GUIDE = path.join(ROOT, 'docs', 'guide');
const FENCE = '```';

/** The pages of the guide, by their file names. */
function pages() {
  return fs.readdirSync(GUIDE).filter(function (name) { return name.endsWith('.md'); }).sort();
}

/** Every fenced block of a text: { lang, flags: Set, attrs: {}, body, line }. */
function blocks(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const found = [];
  let open = null;
  lines.forEach(function (line, index) {
    if (open) {
      if (line.trim() === FENCE) {
        open.body = open.lines.join('\n');
        delete open.lines;
        found.push(open);
        open = null;
      } else {
        open.lines.push(line);
      }
      return;
    }
    if (!line.startsWith(FENCE)) return;
    const words = line.slice(FENCE.length).trim().split(/\s+/).filter(Boolean);
    const attrs = {};
    const flags = new Set();
    words.slice(1).forEach(function (word) {
      const eq = word.indexOf('=');
      if (eq > 0) attrs[word.slice(0, eq)] = word.slice(eq + 1);
      else flags.add(word);
    });
    open = { lang: words[0] || '', flags: flags, attrs: attrs, line: index + 1, lines: [] };
  });
  if (open) throw new Error('line ' + open.line + ': this code block is never closed.');
  return found;
}

/**
 * The programs of one page: [{ page, line, name, source, files: { name: text }, expected }].
 * `expected` is undefined when no ```text block follows the program.
 */
function programs(page) {
  const all = blocks(fs.readFileSync(path.join(GUIDE, page), 'utf8'));
  const files = {};
  const found = [];
  all.forEach(function (block, index) {
    const next = all[index + 1];
    const expected = (next && next.lang === 'text') ? next.body : undefined;
    if (block.lang === 'js' && block.flags.has('run')) {
      found.push({ kind: 'node', page: page, line: block.line, name: block.attrs.file || 'host.js', source: block.body, files: Object.assign({}, files), expected: expected });
    }
    if (block.lang === 'vb' && (block.flags.has('run') || block.flags.has('forms'))) {
      /* The files it names come first, in the order named, then the program itself. */
      const sources = [];
      (block.attrs.with ? block.attrs.with.split(',') : []).forEach(function (name) {
        if (files[name] === undefined) throw new Error(page + ', line ' + block.line + ': no file ' + name + ' was given before this program.');
        sources.push({ name: name, text: files[name] });
      });
      sources.push({ name: block.attrs.file || 'Main.bas', text: block.body });
      found.push({ kind: block.flags.has('forms') ? 'forms' : 'basic', page: page, line: block.line, sources: sources, expected: expected });
    }
    if (block.attrs.file) files[block.attrs.file] = block.body;
  });
  return found;
}

/** The package's name in a `require`, turned to the checkout it stands for here. */
function local(source) {
  const root = JSON.stringify(ROOT.split(path.sep).join('/')).slice(1, -1);
  return source
    .split("require('@mchiver/basic-script/").join("require('" + root + '/')
    .split("require('@mchiver/basic-script')").join("require('" + root + "/index.js')");
}

const HAS_MAIN = /^[ \t]*(Public[ \t]+)?Sub[ \t]+Main\b/im;

/** Runs a program in BASIC with the command-line runner. Returns { output }: what it printed, then what the runner said of an error. */
function runBasic(program) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-guide-'));
  try {
    const names = program.sources.map(function (source) {
      fs.writeFileSync(path.join(folder, source.name), source.text + '\n');
      return source.name;
    });
    const hasMain = program.sources.some(function (source) { return HAS_MAIN.test(source.text); });
    const args = [path.join(ROOT, 'bin', 'basic.js')].concat(hasMain ? ['--call', 'Main'] : [], ['--max-steps', '5000000'], names);
    const result = childProcess.spawnSync(process.execPath, args, { cwd: folder, encoding: 'utf8', timeout: 30000 });
    return { output: (result.stdout + result.stderr).replace(/\r\n/g, '\n').replace(/\n+$/, '') };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/**
 * Loads a program with forms where nothing is drawn, and starts it: Sub Main, or without one
 * every form made and shown. Resolves to the errors that came of it, as texts; none is good.
 */
async function runForms(program) {
  const BasicScript = require(path.join(ROOT, 'index.js'));
  const forms = require(path.join(ROOT, 'forms.js')).create();
  const errors = [];
  forms.controls.on('error', function (error) { errors.push(String(error.message)); });
  const work = async function () {
    const runtime = forms.runtime({ maxSteps: 1000000, maxMs: 5000 });
    program.sources.forEach(function (source) {
      runtime.load(BasicScript.compile(source.text, { name: source.name }));
    });
    await runtime.run();
    if (program.sources.some(function (source) { return HAS_MAIN.test(source.text); })) {
      await runtime.call('Main', []);
    } else {
      for (const source of program.sources) {
        const pattern = /^[ \t]*Page[ \t]+(\w+)/gim;
        let match = pattern.exec(source.text);
        while (match) {
          runtime.hostObjectOf(await runtime.create(match[1], [])).Show();
          match = pattern.exec(source.text);
        }
      }
    }
    /* What Show started, such as Page_Load, has its turn. */
    await new Promise(function (resolve) { setTimeout(resolve, 50); });
  };
  try {
    await work();
  } catch (error) {
    const list = error.errors ? error.errors.map(function (one) { return one.script + ', line ' + one.line + ': ' + one.message; }) : [(error.script ? error.script + ', line ' + error.line + ': ' : '') + error.message];
    list.forEach(function (text) { errors.push(text); });
  }
  return errors;
}

/** Runs a program for Node in a folder of its own. Returns { status, output, errors }. */
function run(program) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-guide-'));
  try {
    Object.keys(program.files).forEach(function (name) {
      const text = name.endsWith('.js') ? local(program.files[name]) : program.files[name];
      fs.writeFileSync(path.join(folder, name), text + '\n');
    });
    fs.writeFileSync(path.join(folder, program.name), local(program.source) + '\n');
    const result = childProcess.spawnSync(process.execPath, [program.name], { cwd: folder, encoding: 'utf8', timeout: 30000 });
    return {
      status: result.status,
      output: result.stdout.replace(/\r\n/g, '\n').replace(/\n+$/, ''),
      errors: result.stderr.replace(/\r\n/g, '\n').split(folder).join('.')
    };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

module.exports = { GUIDE, pages, blocks, programs, run, runBasic, runForms };
