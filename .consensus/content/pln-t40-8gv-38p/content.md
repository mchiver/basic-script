# The known mistakes

## What this is for

The owner's words, 2026-12-29, from the chat, after the agent listed what is left: "draft a plan for reccomended fixes." And, after the agent explained that a host declaring the procedures it calls is a convenience and no fix: "cut part 1 and its two threads".

As the agent understands them: one plan for what is known to be wrong and not fixed. That is two things:

1. **Four mistakes**, in the debugger, the link and the Studio's pipe.
2. **Documents that say things no longer true.**

Nothing here adds to the language, and nothing changes what a host declares.

## Part 1: The four mistakes

- **A pause that stays asked for.** When the debugger is asked to hold whatever runs next, and also to hold one named run, and that run is the next to arrive, only the named asking is taken back. The other stays, and the next statement of anything is held as well. After this part both are taken back by the one pause that answered them.
- **"Who is older" said wrongly.** A front end that sends no protocol number is told that the application is the older one. After this part it is told that it sent no protocol number.
- **Looking at a host's object can run the host's code.** The debugger lists what is plainly stored in an object of the host, so that looking calls nothing. Where the object is a JavaScript `Proxy`, listing it calls the proxy's own functions. JavaScript gives a browser no way to tell a `Proxy` from another object, so this cannot be avoided. After this part, such a function that throws no longer breaks the debugger (the object is shown with nothing inside), and `README.md` says that a `Proxy` handed to a script is asked for its keys when a person looks at it.
- **The Studio keeps all of an unfinished message.** A host that sends a line with no end makes the Studio's main process keep it without limit. The application's side has a limit already (64 million characters). After this part the Studio has the same one, and lets go of a host that sends more, saying so in the output.

## Part 2: Documents

- **`editor/NOTES.md` is taken away, and what is still true in it moves into Consensus.** A document named "Studio notes" is made in the project's Context folder. It takes the parts "Decisions the user made", "How it fits together", "Gotchas" and "Testing", with what is wrong in them corrected. The parts "State" and "Next, in order" are of 2026-12-22 and are not carried over: the Readme and the Changes document say these now. `editor/PROTOCOL.md` and any other file that points to the notes then name the document in Consensus.
- **The documents no longer speak of one host where any host is meant.** `docs/basic-spec.md`, `docs/basic-spec-objects.md` and `docs/basic-spec-designer.md` say "the WebStarter kernel" where they mean a host; `editor/README.md` describes a layout as "the same as WebStarter's".
- **`editor/PROTOCOL.md`**: its part "Not covered yet" loses "Forms", which are covered.
- **The pipe with forms is tested already, and no test is added.** `tests/adapter.test.js` checks that an application with forms, connected over the pipe, says that it has forms and holds them while the Studio holds a run; the Studio's own tests check that a held form takes no clicks.

## How it is built

- **The engine** (`engine/vm.js`): the pause, and the guard around listing a host's object.
- **The link** (`link.js`): the message of refusal.
- **The Studio's main process** (`editor/main.js`): the limit.
- **The documents**: `README.md`, `editor/README.md`, `editor/PROTOCOL.md`, the three specifications; `editor/NOTES.md` is deleted, and the document "Studio notes" is made in Consensus through its API.

It is built in the order of the parts, with one build log at the end and one commit.

## Not in this plan

- A host telling the Studio which procedures it calls. It stays among the places where a host still shows.
- The screen rules of the Studio's language service that are written on fixed names.
- What was left out of the plan "Event procedures in the designer, methods in the property grid".
- The other ways a form could appear in a web page; the web sample's `Hello.bas` and a page with the Studio alone.
- The window tests that have failed by timing.

## Decided by the agent

- **The sentence in `README.md` that the engine was built inside WebStarter stays.** It is the engine's history and true. So does the sentence in `docs/forms.md` that the controls have the names of WebStarter's.
- **The limit in the Studio is the application's number**, with no setting.
- **Version.** Part 1 changes the engine by two corrections. With `Automatable`, not yet published, this is still 0.1.4. That is asked when the build is accepted.

## How it is checked

- Root `npm test`: a general and a named pause answered by one pause, and the next statement not held; the refusal's words with no protocol number, a lower and a higher one; a `Proxy` whose listing throws, shown with nothing inside, and the debugger going on.
- `editor` `npm test`: a line over the limit ending the connection with the message.
- The whole suites once at the end.
