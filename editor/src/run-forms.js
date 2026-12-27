/*
 * Where a program with forms runs. A worker has no page to draw a form in, so such a program has a
 * window of its own that nobody sees (renderer/run.html), with the engine, the forms runtime, this
 * file and worker.js after it. worker.js runs the program as it does in a worker, with the same
 * messages; this file is its seat in a window: it carries the messages, makes the Runtime through a
 * forms runtime, and gives each form a window.
 *
 * The run message says two things more here: theme, 'light' or 'dark', for the forms; and show, the
 * name of a Page block to make and show when the program has run.
 *
 *   out  { type: 'error', kind, errors, stack }      an event procedure failed; the program goes on
 *
 * The program has ended when what it was asked to call has returned and no form is open. The main
 * process ends this window to stop it, and the forms' windows with it.
 */
'use strict';

(function () {
  var STYLES = new URL('dist/forms.css', location.href).href;
  var forms = null;
  var theme = 'light';
  var windows = new Map();     // form -> the window it is drawn in
  var open = new Set();        // the forms that are open
  var whenNone = null;         // called when the last form has closed, while the program waits for that

  function titleOf(form) {
    return String(form.Title || form.Name);
  }

  /** As high as the form needs, within the screen; the form then fills its window. */
  function fit(form, formWindow) {
    var view = forms.viewOf(form);
    if (!view || formWindow.closed) return;
    var wanted = Math.min(view.element.scrollHeight, Math.round(screen.availHeight * 0.85));
    formWindow.resizeBy(0, wanted - formWindow.innerHeight);
    view.element.style.minHeight = '100vh';
  }

  /** A window for the form: the place it is drawn in is the body of the window's page. */
  function place(form) {
    var formWindow = window.open('about:blank', '', 'width=640,height=420');
    if (!formWindow) return null;
    windows.set(form, formWindow);
    var page = formWindow.document;
    page.documentElement.dataset.theme = theme;
    page.title = titleOf(form);
    page.body.style.margin = '0';
    var styles = page.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = STYLES;
    styles.onload = function () { fit(form, formWindow); };
    page.head.appendChild(styles);
    // The window's own button closes the form.
    formWindow.addEventListener('pagehide', function () {
      if (windows.get(form) !== formWindow) return;
      windows.delete(form);
      forms.controls.close(form);
    });
    return page.body;
  }

  function shown(form) {
    open.add(form);
    var formWindow = windows.get(form);
    if (formWindow) formWindow.focus();
  }

  function closed(form) {
    open.delete(form);
    var formWindow = windows.get(form);
    if (formWindow) {
      windows.delete(form);
      formWindow.close();
    }
    if (!open.size && whenNone) whenNone();
  }

  self.runSeat = {
    post: function (message) { self.runHost.post(message); },

    listen: function (receive) { self.runHost.onMessage(receive); },

    /** The Runtime of a run, made by a forms runtime. "failed" is told of what an event procedure fails with. */
    runtime: function (options, job, failed) {
      theme = job.theme === 'dark' ? 'dark' : 'light';
      forms = BasicScript.forms.create({ place: place, shown: shown, closed: closed });
      forms.controls.on('error', function (error) { failed(error); });
      forms.controls.on('change', function (control, property) {
        var formWindow = windows.get(control);
        if (formWindow && (property === 'Title' || property === null)) formWindow.document.title = titleOf(control);
      });
      return forms.runtime(options);
    },

    /** After the program has run: the form that was asked for is shown, and the run lasts as long as a form is open. */
    after: async function (runtime, job) {
      if (job.show) {
        var form = runtime.hostObjectOf(await runtime.create(job.show, []));
        form.Show();
      }
      if (!open.size) return;
      await new Promise(function (resolve) { whenNone = resolve; });
    },

    /** While the debugger holds the program, its forms take no clicks and no keys. */
    held: function (isHeld) {
      windows.forEach(function (formWindow) { formWindow.document.body.inert = isHeld; });
    }
  };
})();
