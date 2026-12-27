/*
 * A program with forms, to whoever runs programs: it has what a Worker has (postMessage, onmessage,
 * onerror, terminate), and runs in a window of its own that the main process makes and ends.
 * "program" is what the preload gives for it: { start(), send(message), stop(), onMessage(callback) }.
 */
export function windowProgram(program) {
  const waiting = [];
  let ready = false;
  let ended = false;
  const it = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      if (ended) return;
      if (ready) program.send(message);
      else waiting.push(message);
    },
    terminate() {
      if (ended) return;
      ended = true;
      program.stop();
    }
  };
  program.onMessage((message) => {
    if (!ended && it.onmessage) it.onmessage({ data: message });
  });
  program.start().then(() => {
    if (ended) return;
    ready = true;
    waiting.forEach((message) => program.send(message));
  }, (error) => {
    if (!ended && it.onerror) it.onerror({ message: error.message || String(error) });
  });
  return it;
}
