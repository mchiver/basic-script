/*
 * The Try it page: the script in the box is compiled and run by the engine, here in the
 * page. What it prints goes to the box beside it, and each form it shows is drawn below.
 * A script gets no host objects, so it reaches nothing, and the limits stop one that
 * never ends. An example of the guide or the reference arrives in the address, after
 * "#code=", and is run at once.
 */
'use strict';

(function () {
  const LIMITS = { maxSteps: 20000000, maxMs: 10000 };
  const FILE = 'Program.bas';
  const HAS_MAIN = /^[ \t]*(Public[ \t]+)?Sub[ \t]+Main\b/im;
  const INDENT = '    ';

  const code = document.getElementById('try-code');
  const output = document.getElementById('try-output');
  const formsPlace = document.getElementById('try-forms');
  const formsTitle = document.getElementById('try-forms-title');
  const examples = document.getElementById('try-examples');
  const runButton = document.getElementById('try-run');
  const stopButton = document.getElementById('try-stop');

  /* The run there is now: its runtime, and the boxes of its forms. */
  let current = null;

  function print(text, kind) {
    const line = document.createElement('div');
    line.textContent = text === '' ? '\u00a0' : text;
    if (kind) line.className = 'try-' + kind;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
  }

  /** What an error is called in the box: the file, the line, and what went wrong. */
  function describe(error) {
    if (error instanceof BasicScript.CompileError) {
      return error.errors.map(function (each) {
        return (each.script || FILE) + ':' + each.line + ':' + each.column + ': ' + each.message;
      });
    }
    if (error instanceof BasicScript.AbortError) return ['Stopped.'];
    if (error instanceof BasicScript.RuntimeError) {
      const lines = [(error.script || FILE) + ':' + error.line + ': error ' + error.number + ': ' + error.message];
      (error.basicStack || []).forEach(function (frame) {
        lines.push('    at ' + frame.procedure + ' (' + frame.script + ':' + frame.line + ')');
      });
      return lines;
    }
    return [String(error && error.message ? error.message : error)];
  }

  function fail(error) {
    describe(error).forEach(function (line) { print(line, 'error'); });
  }

  function showFormsTitle() {
    formsTitle.hidden = formsPlace.children.length === 0;
  }

  /** Ends the run there is: its code is stopped and its forms leave the page. */
  function stop() {
    if (!current) return;
    const run = current;
    current = null;
    run.runtime.abort();
    formsPlace.textContent = '';
    showFormsTitle();
    stopButton.disabled = true;
  }

  /** The names of the Page blocks of a text, for a program that has forms and no Main. */
  function pagesOf(text) {
    const names = [];
    const pattern = /^[ \t]*Page[ \t]+(\w+)/gim;
    let match = pattern.exec(text);
    while (match) {
      names.push(match[1]);
      match = pattern.exec(text);
    }
    return names;
  }

  async function run() {
    stop();
    output.textContent = '';
    const text = code.value;
    const boxes = new Map();
    const forms = BasicScript.forms.create({
      place: function (form) {
        const box = document.createElement('div');
        box.className = 'try-form';
        boxes.set(form, box);
        formsPlace.appendChild(box);
        showFormsTitle();
        return box;
      },
      closed: function (form) {
        const box = boxes.get(form);
        if (box) box.remove();
        boxes.delete(form);
        showFormsTitle();
      }
    });
    const runtime = forms.runtime({
      maxSteps: LIMITS.maxSteps,
      maxMs: LIMITS.maxMs,
      host: { print: function (line) { print(String(line)); } }
    });
    const mine = { runtime: runtime };
    /* An event procedure that fails has nobody to throw to: it is said in the box. */
    forms.controls.on('error', function (error) {
      if (current === mine) fail(error);
    });
    current = mine;
    stopButton.disabled = false;
    try {
      runtime.load(BasicScript.compile(text, { name: FILE }));
      await runtime.run();
      if (HAS_MAIN.test(text)) {
        await runtime.call('Main', []);
      } else {
        const pages = pagesOf(text);
        for (let i = 0; i < pages.length; i++) {
          runtime.hostObjectOf(await runtime.create(pages[i], [])).Show();
        }
      }
    } catch (error) {
      if (current === mine) fail(error);
    }
    /* With a form on the page the program goes on: its events are still to come. */
    if (current === mine && formsPlace.children.length === 0) {
      if (!output.children.length) print('The script printed nothing.', 'note');
      current = null;
      stopButton.disabled = true;
    }
  }

  function fillExamples() {
    const list = window.BasicScriptExamples || [];
    list.forEach(function (example, index) {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = example.Title;
      examples.appendChild(option);
    });
    examples.addEventListener('change', function () {
      stop();
      output.textContent = '';
      code.value = list[Number(examples.value)].Code;
    });
    return list;
  }

  /** The example a Run button of another page sent, or null. */
  function sentCode() {
    const mark = '#code=';
    if (window.location.hash.indexOf(mark) !== 0) return null;
    try {
      return decodeURIComponent(window.location.hash.slice(mark.length));
    } catch (error) {
      return null;
    }
  }

  /* The forms are light or dark as the site is. */
  function followTheme() {
    formsPlace.dataset.theme = document.documentElement.dataset.bsTheme === 'dark' ? 'dark' : 'light';
  }

  code.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      run();
      return;
    }
    if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      code.setRangeText(INDENT, code.selectionStart, code.selectionEnd, 'end');
    }
  });
  runButton.addEventListener('click', run);
  stopButton.addEventListener('click', function () {
    if (current) print('Stopped.', 'note');
    stop();
  });
  new MutationObserver(followTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] });
  followTheme();

  const list = fillExamples();
  const sent = sentCode();
  if (sent !== null) {
    const option = document.createElement('option');
    option.textContent = 'The example you came with';
    option.value = String(list.length);
    list.push({ Title: option.textContent, Code: sent });
    examples.appendChild(option);
    examples.value = option.value;
    code.value = sent;
    run();
  } else if (list.length) {
    code.value = list[0].Code;
  }
})();
