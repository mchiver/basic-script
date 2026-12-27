/*
 * Where a program with forms runs. A worker has no page to draw a form in, so such a program runs
 * in a page of its own that nobody sees, with the engine, the forms runtime, this file and worker.js
 * after it. worker.js runs the program as it does in a worker, with the same messages; this file is
 * its seat in a page: it carries the messages, makes the Runtime through a forms runtime, and gives
 * each form a frame to be drawn in.
 *
 * The page is a hidden window of the desktop Studio (renderer/run.html), or a hidden frame of a web
 * page (frame-program.js). Whoever made it gives self.runHost = { post(message), onMessage(callback) },
 * and may give open(title, theme), which makes the frame of a form:
 *
 *   { body,               the element the form is drawn in
 *     title(text),        the form's title changed
 *     front(),            the form was shown: it comes in front of the others
 *     fit(element),       the form was drawn, as this element: the frame may take its size
 *     close(),            the form was closed: the frame goes
 *     onClose(callback) } the person closed the frame: the form is to close
 *
 * Without open, each form has a window (windowFrame, below).
 *
 * The run message says two things more here: theme, 'light' or 'dark', for the forms; and show, the
 * name of a Page block to make and show when the program has run.
 *
 *   out  { type: 'error', kind, errors, stack }      an event procedure failed; the program goes on
 *
 * The program has ended when what it was asked to call has returned and no form is open. Whoever made
 * the page ends it to stop the program, and the forms' frames with it.
 */
'use strict';

(function () {
  var forms = null;
  var theme = 'light';
  var frames = new Map();      // form -> the frame it is drawn in
  var open = new Set();        // the forms that are open
  var whenNone = null;         // called when the last form has closed, while the program waits for that

  function titleOf(form) {
    return String(form.Title || form.Name);
  }

  /** A window as the frame of a form: the form is drawn in the body of the window's page. */
  function windowFrame(title) {
    var formWindow = window.open('about:blank', '', 'width=640,height=420');
    if (!formWindow) return null;
    var page = formWindow.document;
    var drawn = null;
    var loaded = false;
    var closing = function () {};
    page.documentElement.dataset.theme = theme;
    page.title = title;
    page.body.style.margin = '0';

    /** As high as the form needs, within the screen; the form then fills its window. */
    function fit() {
      if (!drawn || !loaded || formWindow.closed) return;
      var wanted = Math.min(drawn.scrollHeight, Math.round(screen.availHeight * 0.85));
      formWindow.resizeBy(0, wanted - formWindow.innerHeight);
      drawn.style.minHeight = '100vh';
    }

    var styles = page.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('dist/forms.css', location.href).href;
    styles.onload = function () {
      loaded = true;
      fit();
    };
    page.head.appendChild(styles);
    // The window's own button closes the form.
    formWindow.addEventListener('pagehide', function () { closing(); });
    return {
      body: page.body,
      title: function (text) { page.title = text; },
      front: function () { formWindow.focus(); },
      fit: function (element) {
        drawn = element;
        fit();
      },
      close: function () { formWindow.close(); },
      onClose: function (callback) { closing = callback; }
    };
  }

  /** The place of a form: the body of a frame made for it. */
  function place(form) {
    var title = titleOf(form);
    var frame = self.runHost.open ? self.runHost.open(title, theme) : windowFrame(title);
    if (!frame) return null;
    frames.set(form, frame);
    // The person closed the frame: the form closes, and "closed" below takes the frame away.
    frame.onClose(function () {
      if (frames.get(form) === frame) forms.controls.close(form);
    });
    return frame.body;
  }

  function shown(form) {
    open.add(form);
    var frame = frames.get(form);
    if (!frame) return;
    var view = forms.viewOf(form);
    if (view) frame.fit(view.element);
    frame.front();
  }

  function closed(form) {
    open.delete(form);
    var frame = frames.get(form);
    if (frame) {
      frames.delete(form);
      frame.close();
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
        var frame = frames.get(control);
        if (frame && (property === 'Title' || property === null)) frame.title(titleOf(control));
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
      if (forms) forms.hold(isHeld);
    }
  };
})();
