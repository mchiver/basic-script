# Documentation

## What this is for

The owner's words, 2026-12-29, from the chat: "next, we will need to work on the docs. they will hosted on a website and function similar to the docs in `consensus.git`. make us up a plan."

As the agent understands them: BasicScript gets a website of its own, made the way Consensus-AI's is. That one is a landing page and a guide; the guide is markdown, one file a page, rendered into one template by a build script, with a list of pages at the side, previous and next at the foot, light and dark, pictures made by a script and never by hand, every link and image checked by the build, and one command that publishes the folder. This plan says what the BasicScript site holds, where it lives, and in which order it is built.

## Who reads it

Three kinds of reader, and the site has a part for each:

- **Someone who writes scripts.** Knows a BASIC, or none. Wants the language, the forms, and the Studio.
- **Someone who builds an application that runs scripts** (a host). Knows JavaScript. Wants to know how to load and call scripts, hand them objects, keep them within limits, and debug them.
- **Someone deciding whether to use it.** Wants to see in a minute what it is, what it looks like, and that it is alive.

## What the site holds

- **A landing page.** What BasicScript is in a few lines, a script and a form side by side with what they do, the three parts (the engine, the forms, the Studio), how to take it (`npm install`), and the ways in: the guide, the reference, the samples, the repository.
- **Try it.** One page with a box of BASIC, a Run button and what the script prints, and a few programs to choose from. The examples of the guide and of the reference get a Run button that opens the example in that page. A form is drawn in the page. The page carries a copy of the engine and of the forms runtime, made by the build from the repository. A script there has no host objects and reaches nothing, and limits stop one that never ends.
- **The guide**, new writing, short pages in a fixed order:
  - Getting started: a first script from the command line, and the same script in the Studio.
  - For script writers: the language in ten minutes; coming from Visual Basic; classes and objects; errors; forms (a first form, laying out, inputs and checks, tables and grids, several forms); the Studio (editing, the form designer, running, debugging).
  - For hosts: the smallest host; in a browser; handing objects to scripts; events; calling into scripts and automation; limits and scripts that fail; the gate; a debugger of your own; opening the Studio on your scripts; forms in your page; the Studio in your page.
  - The command line.
- **The reference**: the language reference and the forms reference, rendered as they are. They move to `docs/reference/language.md` and `docs/reference/forms.md` and stay the one source: the tests that run the examples of the language reference read the file at its new place, and the npm package carries both from there. The language reference is long, so the site shows it one chapter a page.
- **The samples**: one page that lists the 38 samples by kind, from `samples/README.md`, each with a link to its folder in the repository. The guide's pages point to the sample that shows what they describe.
- **For those who work on BasicScript itself**: the specifications (`docs/basic-spec*.md`) and the notes move to `docs/specs/`. They and `editor/PROTOCOL.md` are not pages of the site and are not published. The site links to them in the repository.

## How it is made

- The site is the folder `docs/`, as in Consensus: the landing page at its top, the guide in `docs/guide/`, the reference in `docs/reference/`, each markdown source beside the page rendered from it, and the rendered pages committed. What is in `docs/` today moves into `docs/reference/` and `docs/specs/`; the npm package, the tests and every link that names those files follow.
- One script does three things: build (render, check every link and image), screenshots, publish.
- The pictures of the Studio and of forms are made by a script from the samples, light and dark, and never by hand.
- A test runs the build over a copy of the folder.
- Nothing of this is in the npm package, and the engine stays without a dependency. The build uses `marked` for the markdown and `bootstrap` under a style sheet of the site's own, both development dependencies at the root, for this reason: a renderer and a grid already proven on Consensus-AI's site. The template and the style start from that site's, with BasicScript's own mark and colours.
- The root `README.md` stays the page a person sees on npm and GitHub. It is shortened where the guide says the same thing better, and points to the site, once the site is published.

## Parts, in the order they are built

1. **The frame.** What is in `docs/` moved to its new places, with the package, the tests and the links following. The template, the style, the build script with its link check, the test. The reference and the samples page rendered. A landing page with words only. After this part there is a site that can be looked at.
2. **The guide for hosts.** The pages for someone who builds an application. They are written from the root `README.md`, the specifications and the host samples.
3. **The guide for script writers.** The language pages and the forms pages.
4. **The Studio and the pictures.** The Studio pages, and the script that makes every picture.
5. **The landing page in full, Try it, and publishing.** The Try it page and the Run buttons. The site is published to an S3 bucket of the owner's, as Consensus-AI's is, by one command. The owner names the bucket and the address before this part; until then the plan assumes `basic-script.mchiver.com`. The command is run on the owner's word each time.

Each part is built, logged and committed by itself. A part's pages are written from what the code does, checked against it, and every example in a guide page is run.

## Decided by the agent

- The script is `bin/docs.js` with `build`, `screenshots` and `publish`, as in Consensus. It is not in the npm package: the package names `bin/basic.js` instead of the folder.
- The order of the guide's pages is one file, `docs/guide/pages.json`.
- The language reference is cut into pages at its chapter headings by the build; the source stays one file.
- Publishing leaves out `docs/specs/` and the markdown sources.
- The npm package carries the same five files as today, from their new places.

## Left out

- A search over the site.
- Versions of the site: it describes the version on npm.
- Translations.
- Documentation of `@mchiver/basic-script-access`: it belongs to that package. The site names it in one line.
