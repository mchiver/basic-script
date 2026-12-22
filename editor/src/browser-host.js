/*
 * The file layer of a plain browser: what preload.js gives the Studio, on the File System Access API
 * (showDirectoryPicker), which Chrome and Edge have. Real folders only.
 *
 * A browser tells no paths, so each folder or file the user chooses gets one of its own, "/<name>",
 * and what is inside it is "/<name>/sub/File.bas". The handles are kept in IndexedDB, so that the
 * paths of the last session still mean something; the browser then wants the user's leave again,
 * which it gives only upon a click or a key.
 *
 * There is no trash (delete is for good: "permanent") and no file manager to reveal a file in.
 */
const SOURCE = /\.(bas|cls|bs)$/i;
const SKIP = new Set(['node_modules', '.git']);
const READWRITE = { mode: 'readwrite' };

export const supported = () => typeof window.showDirectoryPicker === 'function';

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** The handles chosen, by the name their paths begin with. Without IndexedDB they last as long as the page. */
async function handleStore(name) {
  const roots = new Map();
  let db = null;
  try {
    const opening = indexedDB.open(name, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('roots');
    db = await done(opening);
    const store = db.transaction('roots').objectStore('roots');
    const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
    keys.forEach((key, i) => roots.set(key, values[i]));
  } catch (error) { /* private windows may refuse */ }
  return {
    roots,
    async keep(key, handle) {
      roots.set(key, handle);
      if (db) await done(db.transaction('roots', 'readwrite').objectStore('roots').put(handle, key)).catch(() => {});
    }
  };
}

/** name sets the settings and the remembered folders apart from those of other workbenches of the same site. */
export async function browserHost(name = 'basicscript-editor') {
  const store = await handleStore(name);
  const roots = store.roots;

  const split = (path) => String(path).split('/').filter(Boolean);
  const join = (parts) => '/' + parts.join('/');

  /** The path of a handle the user chose: the one it has already, or a new one. */
  async function add(handle) {
    for (const [key, known] of roots) if (await known.isSameEntry(handle)) { await store.keep(key, handle); return '/' + key; }
    let key = handle.name || 'folder';
    for (let n = 2; roots.has(key); n++) key = handle.name + ' (' + n + ')';
    await store.keep(key, handle);
    return '/' + key;
  }

  async function allow(handle) {
    if (!handle.queryPermission || (await handle.queryPermission(READWRITE)) === 'granted') return;
    if ((await handle.requestPermission(READWRITE).catch(() => 'denied')) !== 'granted') throw new Error('The browser has not been given leave to use "' + handle.name + '".');
  }

  async function rootOf(parts) {
    const root = roots.get(parts[0]);
    if (!root) throw new Error('This folder or file is not known any more: open it again.');
    await allow(root);
    return root;
  }

  async function folderAt(parts) {
    let handle = await rootOf(parts);
    for (const part of parts.slice(1)) handle = await handle.getDirectoryHandle(part);
    return handle;
  }

  async function fileAt(path, create) {
    const parts = split(path);
    const root = await rootOf(parts);
    if (parts.length === 1 && root.kind === 'file') return root;
    return (await folderAt(parts.slice(0, -1))).getFileHandle(parts[parts.length - 1], { create: !!create });
  }

  async function exists(path) {
    const parts = split(path);
    const folder = await folderAt(parts.slice(0, -1));
    for await (const key of folder.keys()) if (key === parts[parts.length - 1]) return true;
    return false;
  }

  async function put(handle, data) {
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return (await handle.getFile()).lastModified;
  }

  async function list(folder) {
    const found = [];
    for await (const [entry, handle] of (await folderAt(split(folder))).entries()) {
      const dir = handle.kind === 'directory';
      if (!entry.startsWith('.') && !SKIP.has(entry) && (dir || SOURCE.test(entry))) found.push({ name: entry, path: folder + '/' + entry, dir });
    }
    return found.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : (a.dir ? -1 : 1)));
  }

  async function sources(folder, depth = 4) {
    let found = [];
    for (const entry of await list(folder)) {
      if (!entry.dir) found.push(entry.path);
      else if (depth > 0) found = found.concat(await sources(entry.path, depth - 1));
    }
    return found.slice(0, 500);
  }

  /** null when the user closes a picker without choosing. */
  async function picked(picker) {
    try {
      return await picker();
    } catch (error) {
      if (error.name === 'AbortError') return null;
      throw error;
    }
  }

  const settingsKey = name + ':settings';

  return {
    permanent: true,
    add,
    /** May the path be used now, without asking the user? */
    async granted(path) {
      const root = roots.get(split(path)[0]);
      return !!root && (!root.queryPermission || (await root.queryPermission(READWRITE)) === 'granted');
    },
    /** Asks the browser for leave; call it upon a click or a key. */
    async allow(path) { await rootOf(split(path)); },

    async read(path) {
      const file = await (await fileAt(path)).getFile();
      const raw = await file.text();
      return { path, text: raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n'), eol: raw.includes('\r\n') ? 'crlf' : 'lf', mtime: file.lastModified };
    },
    async write(path, text, eol) {
      return put(await fileAt(path, true), eol === 'crlf' ? text.replace(/\n/g, '\r\n') : text);
    },
    async stat(path) {
      try {
        return (await (await fileAt(path)).getFile()).lastModified;
      } catch (error) {
        return null;
      }
    },
    async create(path, content) {
      if (await exists(path)) throw new Error('There is a file of that name already.');
      await put(await fileAt(path, true), content || '');
      return path;
    },
    /* Written anew and the old one removed: moving a file is not to be had everywhere. */
    async rename(from, to) {
      if (await exists(to)) throw new Error('There is a file of that name already.');
      await put(await fileAt(to, true), await (await (await fileAt(from)).getFile()).arrayBuffer());
      const parts = split(from);
      await (await folderAt(parts.slice(0, -1))).removeEntry(parts[parts.length - 1]);
      return to;
    },
    async trash(path) {
      const parts = split(path);
      await (await folderAt(parts.slice(0, -1))).removeEntry(parts[parts.length - 1]);
    },
    list,
    sources,

    async chooseFolder() {
      const handle = await picked(() => window.showDirectoryPicker(READWRITE));
      return handle ? add(handle) : null;
    },
    async chooseFiles() {
      const handles = await picked(() => window.showOpenFilePicker({ multiple: true }));
      const paths = [];
      for (const handle of handles || []) paths.push(await add(handle));
      return paths;
    },
    async chooseSave(start) {
      const handle = await picked(() => window.showSaveFilePicker({ suggestedName: split(start).pop() }));
      if (!handle) return null;
      /* Inside a folder that is known, it is a file of that folder. */
      for (const [key, root] of roots) {
        const inside = root.kind === 'directory' ? await root.resolve(handle) : null;
        if (inside) return join([key, ...inside]);
      }
      return add(handle);
    },

    async readSettings() {
      try {
        return JSON.parse(localStorage.getItem(settingsKey)) || {};
      } catch (error) {
        return {};
      }
    },
    async writeSettings(value) {
      try {
        localStorage.setItem(settingsKey, JSON.stringify(value));
      } catch (error) { /* full, or not allowed: the settings last as long as the page */ }
    },
    paths: async () => ({ home: '/', docs: '/', sep: '/' })
  };
}
