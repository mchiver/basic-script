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
 * A block with neither `file=` nor `run` is a fragment, and is not run.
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
    if (block.lang === 'js' && block.flags.has('run')) {
      const next = all[index + 1];
      found.push({
        page: page,
        line: block.line,
        name: block.attrs.file || 'host.js',
        source: block.body,
        files: Object.assign({}, files),
        expected: (next && next.lang === 'text') ? next.body : undefined
      });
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

/** Runs a program in a folder of its own. Returns { status, output, errors }. */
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

module.exports = { GUIDE, pages, blocks, programs, run };
