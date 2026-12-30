'use strict';

/*
 * The website in docs/ (bin/docs.js). The build runs over a copy of the folder: every page
 * is rendered into the template, the language reference is cut into its chapters, links
 * between the documents lead to their pages, and the check finds what leads nowhere. The
 * pages in the repository are the ones the build makes from the sources beside them.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const site = require('../bin/docs.js');

let copy = null;
let report = null;

function page(name) {
  return fs.readFileSync(path.join(copy, name), 'utf8');
}

test.before(function () {
  copy = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-script-docs-'));
  fs.cpSync(site.DOCS_FOLDER, copy, { recursive: true });
  report = site.build({ folder: copy });
});

test.after(function () {
  if (copy) fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test('the build renders every page, and every link and image leads somewhere', function () {
  assert.deepEqual(report.problems, []);
  const guide = JSON.parse(fs.readFileSync(path.join(copy, 'guide', 'pages.json'), 'utf8'));
  guide.forEach(function (entry) {
    if (!entry.File) return;
    assert.ok(report.pages.indexOf('guide/' + entry.File.replace(/\.md$/, '.html')) >= 0, entry.File + ' is rendered');
  });
  assert.ok(report.pages.indexOf('reference/language.html') >= 0);
  assert.ok(report.pages.indexOf('reference/forms.html') >= 0);
  assert.ok(report.pages.indexOf('samples/index.html') >= 0);
  assert.ok(fs.existsSync(path.join(copy, 'css', 'bootstrap.min.css')));
});

test('every page has the header, the footer and the theme toggle', function () {
  ['index.html'].concat(report.pages).forEach(function (name) {
    const html = page(name);
    assert.match(html, /<header class="site-header">/, name + ' has the header');
    assert.match(html, /<footer class="site-footer">/, name + ' has the footer');
    assert.match(html, /data-theme-toggle/, name + ' has the theme toggle');
    assert.doesNotMatch(html, /\{\{ \w+ \}\}/, name + ' has nothing of the template left unfilled');
  });
  assert.match(page('404.html'), /<header class="site-header">/);
});

test('a guide page has its title, the list of pages with itself marked, and its section marked in the header', function () {
  const html = page('guide/getting-started.html');
  assert.match(html, /<title>Getting started - BasicScript<\/title>/);
  assert.match(html, /<a class="guide-link active" href="getting-started.html">Getting started<\/a>/);
  assert.match(html, /<a href="..\/guide\/getting-started.html" class="active">Guide<\/a>/);
  assert.match(html, /<h2 id="a-first-script">A first script<\/h2>/);
  assert.match(html, /<div class="guide-group">For hosts<\/div>\s*<a class="guide-link" href="smallest-host.html">/, 'a heading of pages.json stands above the page that follows it');
});

test('the language reference is one page a chapter, and its headings are one level up', function () {
  const chapters = report.pages.filter(function (name) { return name.indexOf('reference/language-') === 0; });
  assert.ok(chapters.length >= 12, 'the chapters of the contents, and how to read the reference');
  const html = page('reference/language-operators.html');
  assert.match(html, /<h1 id="operators">Operators<\/h1>/);
  assert.match(html, /<a class="guide-link active" href="language-operators.html">Operators<\/a>/);
  assert.match(html, /<a class="guide-previous" href="language-variables-constants-and-arrays.html">/);
  assert.match(html, /<a class="guide-next" href="language-statements.html">/);
  assert.equal(html.split('<h1').length, 2, 'one first heading on the page');
});

test('a link to a heading of the language reference leads to the page of its chapter', function () {
  const contents = page('reference/language.html');
  assert.match(contents, /<a href="language-operators.html">Operators<\/a>/);
  assert.match(contents, /<a href="language-built-in-functions.html#format">/);
  const guide = page('guide/getting-started.html');
  assert.match(guide, /<a href="..\/reference\/language.html">The language reference<\/a>/);
  assert.match(guide, /<a href="..\/reference\/language-a-five-minute-tour.html">five-minute tour<\/a>/);
  assert.match(guide, /<a href="..\/reference\/forms.html">The forms reference<\/a>/);
  assert.match(guide, /<a href="..\/samples\/index.html">The samples<\/a>/);
});

test('a link to what is not a page of the site leads to the repository', function () {
  const samples = page('samples/index.html');
  assert.ok(samples.indexOf('<a href="' + site.REPOSITORY_URL + '/tree/main/samples/language/hello">') >= 0);
  assert.ok(page('reference/language.html').indexOf('<a href="' + site.REPOSITORY_URL + '/blob/main/docs/specs/basic-spec-designer.md">') >= 0);
});

test('a link that leads nowhere is a problem the build names', function () {
  const file = path.join(copy, 'guide', 'getting-started.md');
  const before = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, before + '\n[Nothing](../reference/missing.md) and [no heading](../reference/language.md#no-such-heading).\n');
  const broken = site.build({ folder: copy });
  fs.writeFileSync(file, before);
  assert.deepEqual(broken.problems, [
    'docs/guide/getting-started.md: the link ../reference/missing.md leads to nothing in the repository',
    'docs/guide/getting-started.md: no heading for the link #no-such-heading',
    'guide/getting-started.html: ../reference/missing.md is not there',
    'guide/getting-started.html: #no-such-heading names a heading that is not there'
  ]);
  assert.deepEqual(site.build({ folder: copy }).problems, []);
});

test('a missing image and a missing heading are found by the check of the pages', function () {
  const file = path.join(copy, 'index.html');
  const before = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, before.replace('</footer>', '<img src="images/none.png" alt=""><a href="reference/forms.html#nowhere">x</a></footer>'));
  const found = site.checkLinks(copy);
  fs.writeFileSync(file, before);
  assert.deepEqual(found, [
    'index.html: images/none.png is not there',
    'index.html: reference/forms.html#nowhere names a heading that is not there'
  ]);
});

test('a page whose source is gone is removed by the build', function () {
  const stale = path.join(copy, 'reference', 'language-gone.html');
  fs.writeFileSync(stale, '<html></html>');
  site.build({ folder: copy });
  assert.equal(fs.existsSync(stale), false);
});

test('the Try it page has the engine and the forms runtime of the repository, and they run', async function () {
  assert.deepEqual(report.made, ['js/engine.js', 'js/forms.js', 'css/forms.css', 'js/try-examples.js']);
  report.made.forEach(function (name) {
    const committed = path.join(site.DOCS_FOLDER, name);
    assert.ok(fs.existsSync(committed), 'docs/' + name + ' is there: run npm run docs');
    assert.equal(fs.readFileSync(committed, 'utf8'), page(name), 'docs/' + name + ' is what the build makes: run npm run docs');
  });
  /* The two files as a page loads them: one after the other, with one global object. */
  const vm = require('vm');
  const sandbox = vm.createContext({ console: console, setTimeout: setTimeout, clearTimeout: clearTimeout });
  vm.runInContext(page('js/engine.js'), sandbox);
  vm.runInContext(page('js/forms.js'), sandbox);
  vm.runInContext('var window = globalThis;' + page('js/try-examples.js'), sandbox);
  const BasicScript = sandbox.BasicScript;
  assert.equal(typeof BasicScript.forms.create, 'function');
  assert.equal(sandbox.BasicScriptExamples.length, site.TRY_EXAMPLES.length);
  for (const example of sandbox.BasicScriptExamples) {
    const printed = [];
    const runtime = BasicScript.forms.create().runtime({ maxSteps: 5000000, host: { print: function (line) { printed.push(line); } } });
    runtime.load(BasicScript.compile(example.Code, { name: 'Program.bas' }));
    await runtime.run();
    await runtime.call('Main', []);
    assert.ok(example.Title.indexOf('A form') === 0 || printed.length > 0, example.Title + ' prints');
  }
});

test('a complete program has a Run button to the Try it page, and one that needs other files has none', function () {
  const tour = page('guide/language-tour.html');
  assert.match(tour, /<div class="example"><pre><code class="language-vb">[\s\S]*?<\/code><\/pre><a class="try-button" href="\.\.\/try\/index\.html"/);
  const several = page('guide/forms-several.html');
  assert.equal(several.split('class="try-button"').length - 1, 1, 'only the program that stands alone');
  assert.match(page('reference/language-statements.html'), /class="try-button" href="\.\.\/try\/index\.html"/);
  assert.match(page('try/index.html'), /<script src="\.\.\/js\/engine\.js"><\/script>\s*<script src="\.\.\/js\/forms\.js"><\/script>/);
});

test('what is published leaves out the sources, the template and the specifications', function () {
  const files = site.publishedFiles(copy);
  ['index.html', '404.html', 'try/index.html', 'js/engine.js', 'js/try.js', 'css/site.css', 'images/studio.png', 'guide/getting-started.html', 'reference/forms.html', 'samples/index.html'].forEach(function (name) {
    assert.ok(files.indexOf(name) >= 0, name + ' is published');
  });
  files.forEach(function (name) {
    assert.ok(!/\.md$/.test(name) && name.indexOf('specs/') !== 0 && name !== 'template.html' && name !== 'guide/pages.json', name + ' is not published');
  });
  assert.match(site.PUBLISH_BUCKET, /^s3:\/\//);
});

test('every picture the picture script makes is in docs/images, light and dark, and a sample is behind it', function () {
  site.PICTURES.forEach(function (picture) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'samples', picture.Sample, picture.File)), picture.Name + ': samples/' + picture.Sample + '/' + picture.File);
    site.THEMES.forEach(function (theme) {
      const file = 'images/' + picture.Name + theme.suffix + '.png';
      assert.ok(fs.existsSync(path.join(site.DOCS_FOLDER, file)), 'docs/' + file + ' is there: run node bin/docs.js screenshots');
    });
  });
});

test('the pages in the repository are the ones the build makes', function () {
  report.pages.forEach(function (name) {
    const committed = path.join(site.DOCS_FOLDER, name);
    assert.ok(fs.existsSync(committed), 'docs/' + name + ' is there: run npm run docs');
    assert.equal(fs.readFileSync(committed, 'utf8'), page(name), 'docs/' + name + ' is what the build makes: run npm run docs');
  });
});
