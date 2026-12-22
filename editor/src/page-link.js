/*
 * An application in the same page as the workbench. Its half of PROTOCOL.md is ../link.js, the same
 * that adapter.js puts on a pipe; here the messages go by function calls. They are still copied as
 * text and delivered later, in order, so that nothing behaves differently from a pipe: neither side
 * holds the other's objects, and neither is called back while it is calling.
 */
import engineLink from '../../link.js';

export function pageLink(application) {
  const { PROTOCOL, Link } = engineLink(globalThis.BasicScript);
  if (!application || !application.runtime || !application.folder) throw new Error('An application needs a "runtime" and the "folder" of its scripts.');
  const link = new Link(application);
  let receive = () => {};
  let closed = () => {};
  let open = true;
  const deliver = (message, to) => {
    const text = JSON.stringify(message);
    queueMicrotask(() => { if (open) to(JSON.parse(text)); });
  };
  const front = link.accept({
    send: (message) => deliver(message, receive),
    refuse: (message) => deliver(message, receive)
  });

  return {
    /* What host-link.js reaches the application by, as preload.js gives it for a pipe. */
    bridge: {
      connect: async () => true,
      send: (message) => deliver({ protocol: PROTOCOL, ...message }, front.receive),
      onMessage: (callback) => { receive = callback; },
      onClose: (callback) => { closed = callback; }
    },
    /* What the application holds: the calls of adapter.js's link. */
    call: (name, args, limits) => link.call(name, args, limits),
    setWorld: (world) => link.setWorld(world),
    setRuntime: (runtime) => link.setRuntime(runtime),
    close() {
      if (!open) return;
      open = false;
      link.close();
      closed();
    }
  };
}
