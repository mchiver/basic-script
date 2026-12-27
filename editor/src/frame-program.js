/*
 * A program with forms in a web page, where no window can be made for it: it runs in a frame of the
 * page that nobody sees, and each of its forms is drawn in a small window inside the page, in front
 * of the workbench. It gives what the desktop's preload gives for a program:
 * { start(), send(message), stop(), onMessage(callback) }, which window-program.js takes.
 *
 * "scripts" are the addresses of the scripts of the frame, in order: the engine, the forms runtime and
 * run.js (run-forms.js with worker.js). "root" is the element of the workbench the frame and the
 * forms' windows are put in.
 *
 * The frame shares the page's thread. The engine gives way to the page as it runs a program, so the
 * page stays alive and Stop takes the frame away even from a program that never returns.
 */
import { el } from './ui.js';

export function frameProgram(scripts, root) {
  const layer = el('div', { class: 'run-forms' });
  let frame = null;
  let run = null;               // what marks the run the frame belongs to; a message of an earlier one is dropped
  let receive = () => {};
  let toProgram = () => {};
  let top = 1;
  let count = 0;

  /* A message is copied and delivered later, as it is between two windows. */
  function deliver(message, to, mine) {
    const text = JSON.stringify(message);
    queueMicrotask(() => { if (run === mine) to()(JSON.parse(text)); });
  }

  /* The small window of one form: a title bar to drag it by, a button to close it, and the place of the form. */
  function open(title) {
    const name = el('span', { class: 'rf-name', text: title });
    const close = el('button', { class: 'rf-close', title: 'Close', text: '×' });
    const bar = el('div', { class: 'rf-bar' }, name, close);
    const body = el('div', { class: 'rf-body' });
    const pane = el('div', { class: 'run-form' }, bar, body);
    let closing = () => {};
    const front = () => { pane.style.zIndex = String(++top); };
    // In the middle of the workbench, each a step down and right of the one before.
    const step = 28 * (count++ % 8);
    const middle = Math.round((layer.clientWidth - 560) / 2);
    pane.style.left = (Math.max(48, middle) + step) + 'px';
    pane.style.top = (48 + step) + 'px';
    pane.tabIndex = -1;
    pane.addEventListener('pointerdown', front, true);
    close.addEventListener('click', () => closing());

    /* Dragged by its title bar; the bar stays where it can be reached. */
    bar.addEventListener('pointerdown', (event) => {
      if (event.target === close || event.button !== 0) return;
      const fromX = event.clientX - pane.offsetLeft;
      const fromY = event.clientY - pane.offsetTop;
      bar.setPointerCapture(event.pointerId);
      const move = (moved) => {
        const left = Math.min(Math.max(moved.clientX - fromX, 40 - pane.offsetWidth), layer.clientWidth - 40);
        const topEdge = Math.min(Math.max(moved.clientY - fromY, 0), layer.clientHeight - bar.offsetHeight);
        pane.style.left = left + 'px';
        pane.style.top = topEdge + 'px';
      };
      const done = () => {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', done);
        bar.removeEventListener('pointercancel', done);
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', done);
      bar.addEventListener('pointercancel', done);
      event.preventDefault();
    });

    layer.append(pane);
    return {
      body,
      title: (text) => { name.textContent = text; },
      front: () => {
        front();
        pane.focus();
      },
      fit: () => {},
      close: () => pane.remove(),
      onClose: (callback) => { closing = callback; }
    };
  }

  /* One script after the other, in the frame's page. */
  function load(page, addresses) {
    return addresses.reduce((before, address) => before.then(() => new Promise((resolve, reject) => {
      const script = page.createElement('script');
      script.src = address;
      script.onload = resolve;
      script.onerror = () => reject(new Error('The program for forms could not be loaded: ' + address));
      page.head.appendChild(script);
    })), Promise.resolve());
  }

  function end() {
    run = null;
    if (frame) frame.remove();
    frame = null;
    layer.replaceChildren();
    count = 0;
  }

  return {
    async start() {
      end();
      const mine = run = {};
      if (!layer.isConnected) root.append(layer);
      frame = el('iframe', { class: 'run-frame' });
      frame.hidden = true;
      layer.append(frame);
      const inner = frame.contentWindow;
      inner.runHost = {
        post: (message) => deliver(message, () => receive, mine),
        onMessage: (callback) => { toProgram = callback; },
        open
      };
      await load(inner.document, scripts);
    },
    send(message) { deliver(message, () => toProgram, run); },
    stop: end,
    onMessage(callback) { receive = callback; }
  };
}
