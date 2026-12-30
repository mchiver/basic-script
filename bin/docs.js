#!/usr/bin/env node
/*
 * The website in docs/: the landing page, the guide, the reference and the samples page.
 *
 *   node bin/docs.js build    renders the markdown into docs/template.html, copies Bootstrap,
 *                             and checks every link and image
 *                             and makes what the Try it page runs: docs/js/engine.js and
 *                             docs/js/forms.js (the engine and the forms runtime of this
 *                             repository, each joined into one file), docs/css/forms.css,
 *                             and docs/js/try-examples.js (the samples that page offers)
 *   node bin/docs.js publish [s3://bucket]
 *                             builds, and sends the site to the bucket with the AWS CLI and the
 *                             machine's default profile (or the one AWS_PROFILE names); the markdown
 *                             sources, the template and docs/specs/ stay behind. After a publish
 *                             to the site's own bucket, the cache in front of it is emptied
 *   node bin/docs.js screenshots [name ...]
 *                             makes the pictures of docs/images/ from the samples, in the Studio
 *                             in a real window, light and dark; with names, only those
 *
 * What is rendered, and from where:
 *
 *   docs/guide/*.md             the guide, one page a file, in the order of docs/guide/pages.json;
 *                               an entry there with only a Heading begins a group in the list at the side
 *   docs/reference/language.md  the language reference, one page a chapter (cut at its "## " headings)
 *   docs/reference/forms.md     the forms reference, one page
 *   samples/README.md           the samples page, docs/samples/index.html
 *
 * A complete program of a page (a block marked "vb run" or "vb forms" that stands alone)
 * gets a Run button, which opens it in the Try it page.
 *
 * Each page is written beside its source, as .html. A link in the markdown to another source
 * becomes a link to its page; a link to anything else of the repository becomes a link to it
 * on GitHub. This file is not part of the npm package.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const childProcess = require('child_process');
const path = require('path');
const marked = require('marked');

const REPOSITORY_FOLDER = path.join(__dirname, '..');
const DOCS_FOLDER = path.join(REPOSITORY_FOLDER, 'docs');
const BOOTSTRAP_CSS = path.join(REPOSITORY_FOLDER, 'node_modules', 'bootstrap', 'dist', 'css', 'bootstrap.min.css');
const REPOSITORY_URL = 'https://github.com/mchiver/basic-script';
const BRANCH = 'main';

/* A link the build leaves alone: another site, mail, data. */
const EXTERNAL = /^(https?:|mailto:|data:|javascript:)/i;
const FENCE = '```';

/* The folders the build writes pages into. A page there that the build did not write is removed. */
const RENDERED_FOLDERS = ['guide', 'reference', 'samples'];

const LANGUAGE_SOURCE = 'docs/reference/language.md';
const FORMS_SOURCE = 'docs/reference/forms.md';
const SAMPLES_SOURCE = 'samples/README.md';
const TRY_PAGE = 'try/index.html';

/* Where the site is published, unless the command names another bucket. */
const PUBLISH_BUCKET = 's3://basic-script.mchiver.com';

/* The CloudFront distribution in front of that bucket: what it keeps is emptied after a publish. */
const PUBLISH_DISTRIBUTION = 'E3GH9ODQ12Z57R';

/* What is in docs/ and is not part of the published site. */
const NOT_PUBLISHED = [/\.md$/i, /^specs\//, /^template\.html$/, /^guide\/pages\.json$/];

/* The programs the Try it page offers: each is one file of a sample. */
const TRY_EXAMPLES = [
  { Title: 'Hello: variables, loops, procedures', File: 'samples/language/hello/Hello.bas' },
  { Title: 'Shapes: classes, inheritance, an interface', File: 'samples/language/shapes/Shapes.bas' },
  { Title: 'Sorting: arrays, three sorts compared', File: 'samples/language/sorting/Sorting.bas' },
  { Title: 'Life: an array of two dimensions', File: 'samples/language/life/Life.bas' },
  { Title: 'A form: a text box, a button, a label', File: 'samples/forms/hello-form/Hello.bas' },
  { Title: 'A form: a converter that checks what is typed', File: 'samples/forms/converter/Converter.bas' },
  { Title: 'A form: a to-do list, with controls made as it runs', File: 'samples/forms/to-do/ToDo.bas' },
  { Title: 'A form: an invoice in a table with a formula and totals', File: 'samples/forms/invoice/Invoice.bas' },
  { Title: 'A form: a sheet of cells', File: 'samples/forms/sheet/Sheet.bas' }
];


/* ---- Small helpers ---- */

/** Text as it stands inside a code block. */
function escapeCode(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

/** The anchor of a heading, made the way GitHub makes it, so one link works there and here. */
function slug(text) {
  return String(text).trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');
}

function fill(template, values) {
  let html = template;
  Object.keys(values).forEach(function (name) {
    html = html.split('{{ ' + name + ' }}').join(values[name]);
  });
  return html;
}

/** A path with forward slashes, whatever the machine writes. */
function forward(file) {
  return file.split(path.sep).join('/');
}

/** The href that leads from one page of the site to another. Both are paths from docs/. */
function relativeHref(fromPage, toPage) {
  const from = path.posix.dirname(fromPage);
  return path.posix.relative(from, toPage) || path.posix.basename(toPage);
}


/* ---- The headings of a markdown text ---- */

/** Every heading outside code blocks: [{ index (of its line), depth, text }]. */
function headings(lines) {
  const found = [];
  let fenced = false;
  lines.forEach(function (line, index) {
    if (line.startsWith(FENCE)) fenced = !fenced;
    if (fenced) return;
    const match = /^(#+)\s+(.*)$/.exec(line);
    if (match) found.push({ index: index, depth: match[1].length, text: match[2].trim() });
  });
  return found;
}

/** A heading's text as a title: without the marks of code and emphasis. */
function plainTitle(text) {
  return text.replace(/[`*]/g, '');
}


/* ---- The pages ---- */

/*
 * A page: {
 *   section    'guide', 'reference' or 'samples'
 *   out        where it is written, from docs/: 'guide/getting-started.html'
 *   source     the markdown file it comes from, from the repository: 'docs/guide/getting-started.md'
 *   title      for the browser tab and the list at the side
 *   markdown   its text
 * }
 */

/** Where a source file is read from: the documents from the folder being built, the rest from the repository. */
function sourceFile(folder, source) {
  if (source.startsWith('docs/')) return path.join(folder, source.slice('docs/'.length));
  return path.join(REPOSITORY_FOLDER, source);
}

function readSource(folder, source) {
  return fs.readFileSync(sourceFile(folder, source), 'utf8').replace(/\r\n/g, '\n');
}

function guidePages(folder) {
  const list = JSON.parse(fs.readFileSync(path.join(folder, 'guide', 'pages.json'), 'utf8'));
  const pages = [];
  /* A heading stands above the page that follows it. */
  let heading = '';
  list.forEach(function (entry) {
    if (!entry.File) {
      heading = entry.Heading || '';
      return;
    }
    const source = 'docs/guide/' + entry.File;
    pages.push({
      heading: heading,
      section: 'guide',
      out: 'guide/' + entry.File.replace(/\.md$/, '.html'),
      source: source,
      title: entry.Title,
      markdown: readSource(folder, source)
    });
    heading = '';
  });
  return pages;
}

/**
 * The language reference as pages: what stands before its second "## " heading (the title,
 * the introduction and the contents) is the first page, and each chapter after it is a page
 * of its own, with its headings one level up. `anchors` receives, for every heading of the
 * document, the page it ended up on.
 */
function languagePages(folder, anchors) {
  const lines = readSource(folder, LANGUAGE_SOURCE).split('\n');
  const all = headings(lines);
  const chapters = all.filter(function (heading) { return heading.depth === 2; });
  if (chapters.length < 2) throw new Error(LANGUAGE_SOURCE + ' has no chapters to cut at.');
  const pages = [];
  const firstEnd = chapters[1].index;
  pages.push({
    section: 'reference',
    out: 'reference/language.html',
    source: LANGUAGE_SOURCE,
    title: 'The language',
    markdown: lines.slice(0, firstEnd).join('\n'),
    from: 0,
    to: firstEnd
  });
  for (let i = 1; i < chapters.length; i++) {
    const start = chapters[i].index;
    const end = (i + 1 < chapters.length) ? chapters[i + 1].index : lines.length;
    pages.push({
      section: 'reference',
      out: 'reference/language-' + slug(chapters[i].text) + '.html',
      source: LANGUAGE_SOURCE,
      title: plainTitle(chapters[i].text),
      markdown: raiseHeadings(lines.slice(start, end)).join('\n'),
      from: start,
      to: end
    });
  }
  all.forEach(function (heading) {
    const page = pages.find(function (candidate) { return heading.index >= candidate.from && heading.index < candidate.to; });
    anchors[slug(heading.text)] = page.out;
  });
  return pages;
}

/** The lines with every heading one level up: a chapter's "## " becomes the page's "# ". */
function raiseHeadings(lines) {
  let fenced = false;
  return lines.map(function (line) {
    if (line.startsWith(FENCE)) fenced = !fenced;
    if (fenced || !/^##+\s/.test(line)) return line;
    return line.slice(1);
  });
}

function singlePage(folder, section, out, source, title) {
  return { section: section, out: out, source: source, title: title, markdown: readSource(folder, source) };
}


/* ---- Rendering ---- */

/**
 * The renderer of one page. Headings get an id. An image with a dark variant beside it
 * (name.png and name-dark.png) becomes a figure that shows one per theme. A link is turned
 * to where its target is on the site, or on GitHub.
 */
function makeRenderer(page, site, problems) {
  const pageFolder = path.dirname(path.join(site.folder, page.out));
  return {
    heading: function (token) {
      const text = this.parser.parseInline(token.tokens);
      return '<h' + token.depth + ' id="' + slug(token.text) + '">' + text + '</h' + token.depth + '>\n';
    },
    /* A paragraph that is only an image is the image: a figure does not belong in a paragraph. */
    paragraph: function (token) {
      if (token.tokens.length === 1 && token.tokens[0].type === 'image') {
        return this.parser.parseInline(token.tokens) + '\n';
      }
      return '<p>' + this.parser.parseInline(token.tokens) + '</p>\n';
    },
    /*
     * A complete program gets a Run button under it. One that needs other files of its page
     * (with=), and in the reference one that is a file of several (file=), does not: the
     * Try it page has one box.
     */
    code: function (token) {
      const words = String(token.lang || '').split(/\s+/).filter(Boolean);
      const isProgram = words[0] === 'vb' && (words.indexOf('run') > 0 || words.indexOf('forms') > 0);
      const needsOthers = words.some(function (word) {
        return word.indexOf('with=') === 0 || (page.section === 'reference' && word.indexOf('file=') === 0);
      });
      if (!isProgram || needsOthers) return false;
      return '<div class="example"><pre><code class="language-vb">' + escapeCode(token.text.replace(/\n$/, '')) + '\n</code></pre>'
        + '<a class="try-button" href="' + relativeHref(page.out, TRY_PAGE) + '" title="Opens this program in the Try it page">Run</a></div>\n';
    },
    image: function (token) {
      const alt = escapeHtml(token.text || '');
      const dark = token.href.replace(/\.(png|jpg|svg)$/i, '-dark.$1');
      if (dark === token.href || !fs.existsSync(path.resolve(pageFolder, dark))) {
        return '<img src="' + token.href + '" alt="' + alt + '">';
      }
      const caption = token.text ? '<figcaption>' + alt + '</figcaption>' : '';
      return '<figure class="shot">'
        + '<img class="light-only" src="' + token.href + '" alt="' + alt + '">'
        + '<img class="dark-only" src="' + dark + '" alt="' + alt + '">'
        + caption + '</figure>';
    },
    link: function (token) {
      const text = this.parser.parseInline(token.tokens);
      const href = resolveLink(token.href, page, site, problems);
      const title = token.title ? ' title="' + escapeHtml(token.title) + '"' : '';
      return '<a href="' + escapeHtml(href) + '"' + title + '>' + text + '</a>';
    }
  };
}

/**
 * Where a link of the markdown leads on the site. `site.sources` maps a source file to its
 * page, and `site.anchors` a heading of the language reference to the page of its chapter.
 */
function resolveLink(href, page, site, problems) {
  if (EXTERNAL.test(href)) return href;
  const hash = href.indexOf('#');
  const target = (hash < 0) ? href : href.slice(0, hash);
  const fragment = (hash < 0) ? '' : href.slice(hash + 1);

  /* A link into the same document. In the language reference the heading may be on another page. */
  if (target === '') {
    if (page.source !== LANGUAGE_SOURCE) return href;
    return languageHref(page, fragment, site, problems);
  }

  const source = path.posix.normalize(path.posix.join(path.posix.dirname(page.source), target)).replace(/\/$/, '');
  if (source === LANGUAGE_SOURCE) {
    if (fragment) return languageHref(page, fragment, site, problems);
    return relativeHref(page.out, 'reference/language.html');
  }
  if (site.sources[source]) {
    return relativeHref(page.out, site.sources[source]) + (fragment ? '#' + fragment : '');
  }

  /* Not a page of the site: the file or the folder in the repository. */
  const file = sourceFile(site.folder, source);
  if (source.startsWith('..') || !fs.existsSync(file)) {
    problems.push(page.source + ': the link ' + href + ' leads to nothing in the repository');
    return href;
  }
  const kind = fs.statSync(file).isDirectory() ? 'tree' : 'blob';
  return REPOSITORY_URL + '/' + kind + '/' + BRANCH + '/' + source + (fragment ? '#' + fragment : '');
}

function languageHref(page, fragment, site, problems) {
  const out = site.anchors[fragment];
  if (!out) {
    problems.push(page.source + ': no heading for the link #' + fragment);
    return '#' + fragment;
  }
  if (out === page.out) return '#' + fragment;
  /* The heading a chapter's page begins with is the page itself. */
  const isTop = (out === 'reference/language-' + fragment + '.html');
  return relativeHref(page.out, out) + (isTop ? '' : '#' + fragment);
}

/** The list at the side: the pages of the section, or for the samples page, which is alone, its "## " headings. */
function navigation(page, pages) {
  const links = [];
  if (page.section === 'samples') {
    headings(page.markdown.split('\n')).forEach(function (heading) {
      if (heading.depth !== 2) return;
      links.push('<a class="guide-link" href="#' + slug(heading.text) + '">' + escapeHtml(plainTitle(heading.text)) + '</a>');
    });
  } else {
    pages.forEach(function (other) {
      if (other.heading) links.push('<div class="guide-group">' + escapeHtml(other.heading) + '</div>');
      const active = (other === page) ? ' active' : '';
      links.push('<a class="guide-link' + active + '" href="' + relativeHref(page.out, other.out) + '">' + escapeHtml(other.title) + '</a>');
    });
  }
  return links.join('\n        ');
}

const SIDE_TITLES = { guide: 'The guide', reference: 'The reference', samples: 'On this page' };

function renderPage(page, pages, site, problems) {
  const index = pages.indexOf(page);
  const previous = (index > 0) ? pages[index - 1] : null;
  const next = (index < pages.length - 1) ? pages[index + 1] : null;
  const renderer = new marked.Marked({ renderer: makeRenderer(page, site, problems) });
  let content = renderer.parse(page.markdown);
  /* A wide table scrolls by itself and does not push the page wide. */
  content = content.split('<table>').join('<div class="table-wrap"><table>').split('</table>').join('</table></div>');
  const active = ' class="active"';
  return fill(site.template, {
    Title: escapeHtml(page.title),
    Content: content,
    Navigation: navigation(page, pages),
    SideTitle: SIDE_TITLES[page.section],
    GuideActive: (page.section === 'guide') ? active : '',
    ReferenceActive: (page.section === 'reference') ? active : '',
    SamplesActive: (page.section === 'samples') ? active : '',
    Previous: previous
      ? '<a class="guide-previous" href="' + relativeHref(page.out, previous.out) + '">&larr; ' + escapeHtml(previous.title) + '</a>'
      : '<span></span>',
    Next: next
      ? '<a class="guide-next" href="' + relativeHref(page.out, next.out) + '">Next: ' + escapeHtml(next.title) + ' &rarr;</a>'
      : '<a class="guide-next" href="' + relativeHref(page.out, 'index.html') + '">Back to the start &rarr;</a>'
  });
}


/* ---- The check: every relative href and src of every page leads to a file, and to a heading if it names one ---- */

function htmlFiles(folder) {
  let files = [];
  fs.readdirSync(folder, { withFileTypes: true }).forEach(function (entry) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(htmlFiles(file));
    } else if (entry.name.endsWith('.html') && entry.name !== 'template.html') {
      files.push(file);
    }
  });
  return files;
}

function idsOf(html) {
  const ids = [];
  const pattern = /\bid="([^"]*)"/g;
  let match = pattern.exec(html);
  while (match) {
    ids.push(match[1]);
    match = pattern.exec(html);
  }
  return ids;
}

function checkLinks(folder) {
  const problems = [];
  const read = {};
  function htmlOf(file) {
    if (read[file] === undefined) read[file] = fs.readFileSync(file, 'utf8');
    return read[file];
  }
  htmlFiles(folder).forEach(function (file) {
    const html = htmlOf(file);
    const name = forward(path.relative(folder, file));
    const pattern = /\b(href|src)="([^"]*)"/g;
    let match = pattern.exec(html);
    while (match) {
      const target = match[2];
      match = pattern.exec(html);
      if (!target || EXTERNAL.test(target)) continue;
      const clean = target.split('#')[0].split('?')[0];
      const fragment = target.split('#')[1] || '';
      let resolved = file;
      if (clean) resolved = clean.startsWith('/') ? path.join(folder, clean) : path.resolve(path.dirname(file), clean);
      if (!fs.existsSync(resolved)) {
        problems.push(name + ': ' + target + ' is not there');
        continue;
      }
      if (fragment && resolved.endsWith('.html') && idsOf(htmlOf(resolved)).indexOf(fragment) < 0) {
        problems.push(name + ': ' + target + ' names a heading that is not there');
      }
    }
  });
  return problems;
}


/* ---- Build ---- */

/**
 * Renders every page, copies Bootstrap beside the style sheet, and checks the links.
 * `options.folder` is the folder to build in place of docs/ (the test builds a copy).
 * Returns { pages: [file], problems: [text] }.
 */
/** The files of a folder joined into one, as the engine's files are written to be. */
function joined(folder, names) {
  return names.map(function (name) { return fs.readFileSync(path.join(folder, name), 'utf8'); }).join('\n;\n');
}

/** What the Try it page runs: the engine and the forms runtime of this repository, and the samples it offers. */
function writeTryFiles(folder) {
  const engine = require(path.join(REPOSITORY_FOLDER, 'index.js'));
  const forms = require(path.join(REPOSITORY_FOLDER, 'forms.js'));
  const banner = '/* BasicScript ' + engine.version + ': ';
  const made = ' of the repository, joined into one file by bin/docs.js. */\n';
  fs.mkdirSync(path.join(folder, 'js'), { recursive: true });
  fs.mkdirSync(path.join(folder, 'css'), { recursive: true });
  fs.writeFileSync(path.join(folder, 'js', 'engine.js'), banner + 'the engine' + made + joined(engine.FOLDER, engine.FILES));
  fs.writeFileSync(path.join(folder, 'js', 'forms.js'), banner + 'the forms runtime' + made + joined(forms.FOLDER, forms.FILES));
  fs.copyFileSync(path.join(forms.FOLDER, 'forms.css'), path.join(folder, 'css', 'forms.css'));
  const examples = TRY_EXAMPLES.map(function (example) {
    const code = fs.readFileSync(path.join(REPOSITORY_FOLDER, example.File), 'utf8').replace(/\r\n/g, '\n');
    return { Title: example.Title, Code: code };
  });
  fs.writeFileSync(path.join(folder, 'js', 'try-examples.js'),
    '/* The programs the Try it page offers, from samples/, written by bin/docs.js. */\nwindow.BasicScriptExamples = ' + JSON.stringify(examples, null, 1) + ';\n');
  return ['js/engine.js', 'js/forms.js', 'css/forms.css', 'js/try-examples.js'];
}

function build(options) {
  const folder = (options && options.folder) || DOCS_FOLDER;
  const problems = [];
  const anchors = {};
  const sections = [
    guidePages(folder),
    languagePages(folder, anchors).concat([singlePage(folder, 'reference', 'reference/forms.html', FORMS_SOURCE, 'Forms')]),
    [singlePage(folder, 'samples', 'samples/index.html', SAMPLES_SOURCE, 'Samples')]
  ];

  const sources = {};
  sections.forEach(function (pages) {
    pages.forEach(function (page) {
      if (page.source !== LANGUAGE_SOURCE) sources[page.source] = page.out;
    });
  });
  const site = {
    folder: folder,
    template: fs.readFileSync(path.join(folder, 'template.html'), 'utf8'),
    sources: sources,
    anchors: anchors
  };

  const written = [];
  sections.forEach(function (pages) {
    pages.forEach(function (page) {
      const file = path.join(folder, page.out);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, renderPage(page, pages, site, problems));
      written.push(page.out);
    });
  });

  /* A page of an earlier build that no source stands behind any more. */
  RENDERED_FOLDERS.forEach(function (name) {
    htmlFiles(path.join(folder, name)).forEach(function (file) {
      if (written.indexOf(forward(path.relative(folder, file))) < 0) fs.rmSync(file);
    });
  });

  fs.mkdirSync(path.join(folder, 'css'), { recursive: true });
  fs.copyFileSync(BOOTSTRAP_CSS, path.join(folder, 'css', 'bootstrap.min.css'));
  const made = writeTryFiles(folder);

  return { pages: written, made: made, problems: problems.concat(checkLinks(folder)) };
}


/*
 * The pictures. Each is made from a sample, in the Studio in a real window: the Studio is
 * started on a copy of the sample's folder, the steps of the picture are done as a person
 * would do them, and the window is photographed, once light and once dark. The Studio's own
 * packages (Electron, and playwright-core to drive it) are those of `editor/`.
 */
const EDITOR_FOLDER = path.join(REPOSITORY_FOLDER, 'editor');
const SAMPLES_FOLDER = path.join(REPOSITORY_FOLDER, 'samples');
const IMAGES_FOLDER = path.join(DOCS_FOLDER, 'images');
const STUDIO_SIZE = { width: 1280, height: 780 };
const FORM_WIDTH = 640;
const THEMES = [{ name: 'Light', suffix: '' }, { name: 'Dark', suffix: '-dark' }];

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

/** Waits until a check, run in the page, gives something. Goes by timers: a window that is not drawn gives no frames. */
async function until(page, check, what, argument) {
  const end = Date.now() + 15000;
  for (;;) {
    const got = await page.evaluate(check, argument).catch(function () { return null; });
    if (got) return got;
    if (Date.now() > end) throw new Error('Waited for ' + what);
    await wait(100);
  }
}

/** Puts the cursor at the start of a line of the file in front. */
function goToLine(page, line) {
  return page.evaluate(function (number) {
    const at = app.view.state.doc.line(number).from;
    app.view.dispatch({ selection: { anchor: at } });
    app.view.focus();
  }, line);
}

/** The window of the running program's first form. */
async function formWindow(studio) {
  const end = Date.now() + 15000;
  for (;;) {
    const windows = studio.windows();
    for (let i = 0; i < windows.length; i++) {
      const isForm = await windows[i].evaluate(function () { return !!document.querySelector('.bs-form'); }).catch(function () { return false; });
      if (isForm) return windows[i];
    }
    if (Date.now() > end) throw new Error('Waited for the window of a form');
    await wait(200);
  }
}

/** Runs the program and gives the window of its form, once the form is drawn. */
async function runForm(scene) {
  await scene.page.evaluate(function () { app.command('run.start'); });
  const form = await formWindow(scene.studio);
  await wait(700);
  return form;
}

/*
 * The pictures, in the order they are made. `Sample` is a folder of samples/, `File` the file
 * opened, and `Make` does what the picture shows and gives the window to photograph.
 */
const PICTURES = [
  {
    Name: 'studio', Sample: 'language/bank', File: 'Main.bas',
    Make: async function (scene) {
      await scene.page.evaluate(function () { app.command('run.start'); });
      await until(scene.page, function () { return !app.running && /Finished/.test(app.root.querySelector('#panel').innerText); }, 'the run to end');
      return scene.page;
    }
  },
  {
    Name: 'studio-completion', Sample: 'language/bank', File: 'Main.bas',
    Make: async function (scene) {
      await goToLine(scene.page, 27);
      await scene.page.keyboard.type('    ann.');
      await until(scene.page, function () { return !!app.root.querySelector('.cm-tooltip-autocomplete li'); }, 'the list of members');
      await scene.page.keyboard.press('ArrowDown');
      await until(scene.page, function () { return !!app.root.querySelector('.cm-completionInfo'); }, 'the help beside the list');
      return scene.page;
    }
  },
  {
    Name: 'studio-debug', Sample: 'language/bank', File: 'Main.bas',
    Make: async function (scene) {
      await goToLine(scene.page, 26);
      await scene.page.evaluate(function () { app.command('debug.toggle'); app.command('run.start'); });
      await until(scene.page, function () { return !!app.paused; }, 'the program to be held');
      await scene.page.evaluate(function () { app.command('debug.stepInto'); });
      await until(scene.page, function () { return !!app.paused && /amount = 60/.test(app.views.debug.element.innerText); }, 'the step into PayOut');
      return scene.page;
    }
  },
  {
    Name: 'studio-designer', Sample: 'forms/to-do', File: 'ToDo.bas',
    Make: async function (scene) {
      await scene.page.evaluate(function () {
        app.command('view.form');
        app.root.querySelector('#panel').style.height = '120px';
        app.root.querySelector('#designer').style.width = '660px';
      });
      await until(scene.page, function () { return !!app.designer.rectOf('txtNew'); }, 'the form to be drawn');
      await wait(400);
      const rect = await scene.page.evaluate(function () { return app.designer.rectOf('txtNew'); });
      await scene.page.mouse.click(rect.left + 12, rect.top + rect.height / 2);
      await until(scene.page, function () { return app.designer.selection().indexOf('txtNew') >= 0; }, 'the control to be selected');
      return scene.page;
    }
  },
  {
    Name: 'form-hello', Sample: 'forms/hello-form', File: 'Hello.bas',
    Make: async function (scene) {
      const form = await runForm(scene);
      await form.locator('input').first().fill('Ada');
      await form.locator('button', { hasText: 'Greet' }).click();
      return form;
    }
  },
  {
    Name: 'form-converter', Sample: 'forms/converter', File: 'Converter.bas',
    Make: async function (scene) {
      const form = await runForm(scene);
      await form.locator('input').first().fill('20');
      await form.locator('button', { hasText: 'Clear' }).focus();
      return form;
    }
  },
  {
    Name: 'form-invoice', Sample: 'forms/invoice', File: 'Invoice.bas', Width: 900,
    Make: runForm
  },
  {
    Name: 'form-options', Sample: 'forms/settings', File: 'Settings.bas',
    Make: async function (scene) {
      const form = await runForm(scene);
      await form.locator('button', { hasText: 'Options' }).click();
      const end = Date.now() + 15000;
      for (;;) {
        const windows = scene.studio.windows();
        for (let i = 0; i < windows.length; i++) {
          const isDialog = await windows[i].evaluate(function () { return /OK/.test(document.body.innerText) && !!document.querySelector('.bs-form'); }).catch(function () { return false; });
          if (isDialog) { await wait(600); return windows[i]; }
        }
        if (Date.now() > end) throw new Error('Waited for the dialog');
        await wait(200);
      }
    }
  }
];

/**
 * Gives the window of a form the width asked for, and tells which part of it to photograph:
 * from the top down to the lowest thing the form shows, since a form fills its window.
 */
async function fitForm(studio, form, width) {
  const title = await form.title();
  await studio.evaluate(function (electronModule, to) {
    electronModule.BrowserWindow.getAllWindows().forEach(function (each) {
      if (each.getTitle() === to.title) each.setContentSize(to.width, to.height);
    });
  }, { title: title, width: width, height: 700 });
  await wait(500);
  const bottom = await form.evaluate(function () {
    let lowest = 0;
    document.querySelectorAll('.bs-form *').forEach(function (node) {
      if (node.children.length) return;
      lowest = Math.max(lowest, node.getBoundingClientRect().bottom);
    });
    return lowest;
  });
  return { x: 0, y: 0, width: width, height: Math.min(700, Math.ceil(bottom) + 16) };
}

/** One picture in one theme: a Studio of its own, so that nothing of the picture before is left. */
async function takePicture(picture, theme, electron, workFolder) {
  const folder = path.join(workFolder, picture.Name + theme.suffix, path.basename(picture.Sample));
  fs.mkdirSync(folder, { recursive: true });
  fs.readdirSync(path.join(SAMPLES_FOLDER, picture.Sample)).forEach(function (name) {
    if (/\.bas$/i.test(name)) fs.copyFileSync(path.join(SAMPLES_FOLDER, picture.Sample, name), path.join(folder, name));
  });
  const userData = path.join(workFolder, picture.Name + theme.suffix, 'user');
  const studio = await electron.launch({ executablePath: require(path.join(EDITOR_FOLDER, 'node_modules', 'electron')), args: [EDITOR_FOLDER, '--no-sandbox', '--user-data-dir=' + userData] });
  try {
    const page = await studio.firstWindow();
    await until(page, function () { return !!(window.app && window.app.program && window.app.docs); }, 'the Studio');
    await studio.evaluate(function (electronModule, size) { electronModule.BrowserWindow.getAllWindows()[0].setContentSize(size.width, size.height); }, STUDIO_SIZE);
    await page.evaluate(function (name) {
      const isDark = app.root.querySelector('[data-theme]').dataset.theme === 'dark';
      if (isDark !== (name === 'Dark')) app.command('view.theme');
    }, theme.name);
    await page.evaluate(function (name) { return app.openFolder(name); }, folder);
    await page.evaluate(function (name) { return app.openPath(name); }, path.join(folder, picture.File));
    await wait(600);
    const shown = await picture.Make({ studio: studio, page: page, folder: folder });
    await wait(500);
    const file = path.join(IMAGES_FOLDER, picture.Name + theme.suffix + '.png');
    if (shown === page) await shown.screenshot({ path: file });
    else await shown.screenshot({ path: file, clip: await fitForm(studio, shown, picture.Width || FORM_WIDTH) });
    // A window with changed files asks before it closes, and nobody is there to answer.
    await page.evaluate(function () {
      app.command('run.stop');
      app.docs.forEach(function (doc) { doc.savedDoc = doc === app.active ? app.view.state.doc : doc.state.doc; });
    }).catch(function () {});
  } finally {
    await studio.close();
  }
}

/** Makes every picture of docs/images/, or those whose names are given. */
async function screenshots(names) {
  if (!fs.existsSync(path.join(EDITOR_FOLDER, 'node_modules', 'playwright-core'))) {
    throw new Error('The pictures are made in the Studio: run "npm install" in editor/ first.');
  }
  require(path.join(EDITOR_FOLDER, 'tools', 'build.js'));
  const electron = require(path.join(EDITOR_FOLDER, 'node_modules', 'playwright-core'))._electron;
  const workFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-pictures-'));
  const wanted = PICTURES.filter(function (picture) { return !names || !names.length || names.indexOf(picture.Name) >= 0; });
  fs.mkdirSync(IMAGES_FOLDER, { recursive: true });
  try {
    for (let i = 0; i < wanted.length; i++) {
      for (let t = 0; t < THEMES.length; t++) {
        await takePicture(wanted[i], THEMES[t], electron, workFolder);
        console.log('picture: ' + wanted[i].Name + THEMES[t].suffix + '.png');
      }
    }
  } finally {
    fs.rmSync(workFolder, { recursive: true, force: true });
  }
  return wanted.length * THEMES.length;
}


/* ---- Publishing ---- */

/** Every file of the site as it is published, as paths from the folder. */
function publishedFiles(folder) {
  const found = [];
  function walk(inside) {
    fs.readdirSync(path.join(folder, inside), { withFileTypes: true }).forEach(function (entry) {
      const name = inside ? inside + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        walk(name);
        return;
      }
      const isLeftOut = NOT_PUBLISHED.some(function (pattern) { return pattern.test(name); });
      if (!isLeftOut) found.push(name);
    });
  }
  walk('');
  return found.sort();
}

/**
 * Builds the site and sends it to a bucket: what is published is copied to a folder of its
 * own, and the AWS CLI makes the bucket the same as that folder. Nothing of AWS is kept here.
 */
function publish(bucket) {
  const report = build();
  if (report.problems.length) throw new Error('not published: ' + report.problems.join('; '));
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'basic-site-'));
  try {
    const files = publishedFiles(DOCS_FOLDER);
    files.forEach(function (name) {
      fs.mkdirSync(path.dirname(path.join(staging, name)), { recursive: true });
      fs.copyFileSync(path.join(DOCS_FOLDER, name), path.join(staging, name));
    });
    const result = childProcess.spawnSync('aws', ['s3', 'sync', staging, bucket || PUBLISH_BUCKET, '--delete'], { stdio: 'inherit', shell: true });
    if (result.status !== 0) throw new Error('aws s3 sync ended with ' + result.status);
    /* The site's own bucket has a cache in front of it, which would go on showing the pages of before. */
    if (!bucket || bucket === PUBLISH_BUCKET) {
      const emptied = childProcess.spawnSync('aws', ['cloudfront', 'create-invalidation', '--distribution-id', PUBLISH_DISTRIBUTION, '--paths', '"/*"', '--query', 'Invalidation.Id', '--output', 'text'], { stdio: 'inherit', shell: true });
      if (emptied.status !== 0) throw new Error('published, but the cache was not emptied: aws cloudfront create-invalidation ended with ' + emptied.status);
    }
    return files.length;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}


function main() {
  const command = process.argv[2];
  if (command === 'build') {
    const report = build();
    console.log(report.pages.length + ' pages rendered');
    report.problems.forEach(function (problem) { console.error('problem: ' + problem); });
    if (report.problems.length) process.exit(1);
    return;
  }
  if (command === 'screenshots') {
    screenshots(process.argv.slice(3)).then(function (count) {
      console.log(count + ' pictures made');
    }, function (error) {
      console.error(error.message);
      process.exit(1);
    });
    return;
  }
  if (command === 'publish') {
    try {
      console.log(publish(process.argv[3]) + ' files published to ' + (process.argv[3] || PUBLISH_BUCKET));
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
    return;
  }
  console.log('usage: node bin/docs.js build | screenshots [name ...] | publish [s3://bucket]');
  process.exit(command ? 1 : 0);
}

if (require.main === module) main();

module.exports = { DOCS_FOLDER, REPOSITORY_URL, PICTURES, PUBLISH_BUCKET, THEMES, TRY_EXAMPLES, build, checkLinks, publish, publishedFiles, screenshots, slug };
