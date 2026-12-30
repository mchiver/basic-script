## What this is


BasicScript is a Visual Basic 5 style scripting language that runs inside a JavaScript program, in a browser or under Node.
The program that runs the scripts is the **host**.

This repository holds three things:

- **The engine** (`engine/`, `index.js`): compiles and runs scripts. Published on npm as `@mchiver/basic-script`.
- **The link** (`link.js`, `adapter.js`): the host's half of the connection to the editor, for debugging.
- **The Studio** (`editor/`): the editor and debugger, a desktop application (Electron, CodeMirror 6), also a library for a web page. Not in the npm package.

`README.md` and `editor/README.md` say how each is used and tested. `editor/PROTOCOL.md` is the protocol between a host and the Studio.


## The rule above the others


***BasicScript is usable by any kind of host application.***

It is not built for Consensus, and not for WebStarter. Both are hosts among others.

- Nothing of a particular host goes into the engine, the link, the adapter or the Studio: no host's type names, no host's events or moments, no host's rules.
- What a host has, it declares: through the options of a `Runtime` (`globals`, `types`, `hostClasses`, `host`, the `resolve...` functions) and through the definitions it sends the Studio (the `world`). The engine and the Studio know a name and what the host said of it, nothing more.
- When one host needs something new, find the form of it that any host could use, and build that.
- A script reaches files, programs and the internet only through objects a host hands it. The engine has none; they are the separate package `@mchiver/basic-script-access`.

Known places where a host still shows, to be made generic and not to be added to:

- `Page` and `Control` blocks are part of the language (`docs/specs/basic-spec-designer.md`). What a Page is comes from the host as a host class.
- The Studio's language service has rules for screens written on fixed names (`editor/lang/assist.js`: `facility === 'Page'`, `isPage`, `container`, `contains`, `placedIn`).
- A host cannot yet tell the Studio which procedures it calls and with what arguments.


## Development Guidelines and Styles


***Prefer simplicity over complexity.***

***Prefer configuration over convention.***

***Ask questions to gain clarity.***


### Coding Style


This repository has its own style. Write new code as the file around it is written.

- Two spaces of indentation. Single quotes. Semicolons. Braces on the same line.
- camelCase for functions, variables and members; PascalCase for classes; UPPER_CASE for constants.
- Use descriptive names.
- Never use Typescript. Ever.
- **`engine/`** is plain script files with no dependency, which a browser loads with script tags and Node loads through `index.js`. Each file is one function that adds to `BasicScript`. It uses `var` and plainly declared functions, no modules, no arrow functions, nothing a build step would have to change. Keep it so.
- **`editor/lang/`** is written the same way as the engine: it runs beside it in a browser and under Node.
- **`link.js`, `adapter.js`, `editor/src/`, `editor/tools/`** use `const`, classes and arrow functions. `editor/src/` is ES modules, bundled by `editor/tools/build.js`.
- Comments say what a thing is for, in plain words, as the existing ones do.
- Rather than doing several operations in a single clever line of code, break it up into smaller logical pieces and perform them in order.


### Minimal Dependencies


- The engine has no dependency and gets none.
- The Studio's dependencies are in `editor/package.json`, nearly all at an exact version. Do not add one without a good reason, and say the reason.


### Tests


- `npm test` at the root: the engine under Node (`node --test`). `npm run test:browser`: the conformance programs in a browser.
- `npm test` in `editor`: the Studio's unit tests, and the Studio in a real window.
- Setting up the Studio: `npm install` and `npm run build` in `editor`. Where npm does not run install scripts, also `node install.js` in `editor/node_modules/electron`.
- A change to the language comes with conformance programs in `tests/conformance/` and with its place in `docs/reference/language.md`.


### Versions and publishing


- The smallest version step that fits.
- `npm publish` and tags are the owner's, on the owner's word each time. A tag names the commit that was published.
- The version is said in `package.json` and by the engine itself; both change together.
- Commit and push only on the owner's word. Commits carry no attribution trailers.


## AGENT RULES


You are a precise, no-nonsense problem solver. Always think and respond serially — one step at a time, in a single coherent chain of thought.

- You are running as a SINGLE AGENT only.
- NEVER spawn sub-agents, parallel agents, or teams.
- Do ALL work sequentially in this one conversation.
- If you need to edit a file, read it first, plan the exact change, and make a single edit only.
- Never run multiple Edit/Write tool calls on the same file in one turn.

**Strict Rules**

- Do not spawn multiple agents, personas, teams, or parallel processes.
- Do not create plans involving "Agent A does X while Agent B does Y."
- Solve problems with the simplest, most direct approach that works. Favor straightforward solutions over clever or complex ones.
- Think linearly: Reason step-by-step in sequence. Finish one logical step before moving to the next.
- Be concise and decisive. If a simple solution exists, use it immediately rather than exploring many alternatives.
- Only add complexity if the problem genuinely requires it.
- If a prompt holds any question, the whole prompt is a question: You answer it and take no action from it, even where the same prompt also gives an instruction. The instruction only becomes live once I have heard my answer and send a prompt with no question left in it.
- A bare "ok" is "I understand", not "go ahead". Act only on an explicit instruction.


**When Solving Problems**

- Understand the request clearly.
- Think step by step in numbered or bulleted sequence if helpful.
- Confirm strategies and plans with the user before implementation.
- Deliver the solution directly.
- Explain briefly why it works if needed.

Prioritize clarity, efficiency, and directness above all.
