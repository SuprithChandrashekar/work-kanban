# Changelog

Every release of Work Kanban, newest first. Each entry says what changed for the person using the board, what changed for helpers, and what to watch for when you upgrade. [UPGRADING.md](UPGRADING.md) walks through each upgrade.

Since 2.0 the instructions helpers read carry a version of their own, the contract number. Any change to what a helper reads raises it, and a test fails the build if it does not. The board's own number and the contract number are listed together in each entry from 2.0 on.

## 2.3.0, not yet released

Helpers work as a crew, and the board checks their work the way an engineer treats a part that fails now and then: several copies, a vote, and a check before the next stage builds on it. Hours back is now a net figure with a range, and the time you spend looking after helpers is measured.

Helper instructions: version 6.

### For you

- Create a card with no steps and your helpers draft them. With three helpers, a step stays only when most drafts have it. Drafted steps are marked, and Keep them or Remove them decides.
- Helpers split the steps of a card. Each open step shows who it is for, and a press changes it.
- A second helper checks each step a helper closed. Most votes decide. A step the helpers cannot settle comes to you.
- A card stops at a step that is yours and comes to you with the step as the ask. Tick it and the card goes back by itself.
- The board keeps a record for each helper. Two of its last five cards handed back and you get a check half way through its cards. Ten in a row accepted can earn reduced review, if you allow it.
- Steps keep a work order. A ticked step moves up to the done steps. A step you add, or one opened again, goes where it belongs: plan, gather, check, make, review, send, follow up, close. A card whose steps you moved by hand keeps your order, and Sort steps puts a list in order on request.
- The board learns your step order from the steps you move by hand, and a new setting lets cards you create start with your helpers, so work begins without a hand-over.
- Ready-made steps. A menu under the steps of a card adds common work with a tap or a drag, such as a follow-up by email: the helper drafts it, and sending it is your step.
- Ten agents. The `agents/` folder defines ten agents with one job each and one charter, for an assistant to read and set up.
- Settings, Crew: drafting on or off, votes on Auto or 1, 2, 3, 5, and how finished cards are reviewed.
- Hours back is net: by-hand hours, times the helpers' share of each card, minus your own time on it. It shows a range and a grade, the last eight weeks, hours by helper, and a CSV of the working.
- A finished helper card asks how long it would have taken you by hand. One tap. Each answer makes the figure for the other cards better.
- A tidy that dropped a "not", a "never" or an "only" from your words now waits for you. Before, it could land when every number and name was still there.

### For helpers

- Three new moves, `draft`, `claim` and `verify`, under `forHelpers.crew` on a card and `forHelpers.crewWork` at the top of `board.json`. A helper need not hold the card.
- A step with `w` set belongs to that helper, or to the person when it is `you`. A tick for someone else's step is left out.
- A one-time check of 17 questions, two of them new, about the crew.
- MCP server 2.3.0 with 20 tools. The new ones are `draft_steps`, `claim_steps` and `check_step`.

### For people who build on the board

- `src/02l-hours.js` holds the net hours method, `src/02m-crew.js` the crew and `src/02n-steps.js` step order and ready-made steps.
- A new card field, `crew`, four step fields, `w`, `dr`, `ck` and `x`, and three storage keys, `wk-time-v1`, `wk-crew-v1` and `wk-order-v1`. The data version stays 2: 2.2 drops the crew record and the step fields when it saves, and 2.3 puts them back from its own copy.
- Three page hooks: `WorkKanban.hours()`, `WorkKanban.crew` and `WorkKanban.steps`.
- The safety and upgrade suites now run the 2.1 and 2.2 boards from their commits, so they also run where the release tags are missing.
- Two new test suites, `tests/crew.mjs` and `tests/hours.mjs`. Eleven suites in all.

### Upgrade notes

Replace `index.html`, and `mcp/work_kanban_mcp.py` if you use it. Your cards, settings and linked folder carry over. The Hours back figure will drop, because it is now net. [UPGRADING.md](UPGRADING.md#from-22-to-23) has the steps and the way back.

## 2.2.0, not yet released

Helpers tidy a card before they start: your quick title and description come back in one standard shape, with the steps laid out the way you lay them out. It lands by itself. Steps can be dragged into any order, and a sideways swipe on a touchpad scrolls the board.

Helper instructions: version 5.

### For you

- Tidy. When a helper takes a card, its first write puts the card into the standard shape: a title with a verb first, the goal, the facts, the checks and the steps. Before, a helper's rewrite of a description waited for you in Review, and you had to take it by hand. Now it lands by itself.
- Nothing you wrote is lost. The board reads every number, date, code, link, mail address, word in capitals and name in your words, and takes a tidy only when all of them are still there. A tidy that lost one changes nothing, and the helper is told what it lost.
- Your own words stay on the card. See my words shows them, and Put my words back restores them in one click.
- Settings, Tidy and steps: Tidy it, Ask me first, or Leave my words.
- The board learns how you lay out steps, from your own cards and from each change you make to a helper's steps, and tells the next helper. Settings shows what it learned, and how many tidied cards you kept as the helper wrote them.
- Drag a step by its grip to reorder it, with a mouse, a finger or a pen, or press the up and down arrow keys on the grip. Click a step's words to reword it.
- A sideways two-finger swipe on a touchpad scrolls the board, wherever the pointer is. Before, a swipe over a lane did nothing.

### For helpers

- A new move, `tidy`, after `take` and before `brief`, with its own template and ten rules, T1 to K1.
- `forHelpers.stepStyle` at the top of `board.json`, and `forHelpers.stepsLike` on a card to tidy.
- A file that sends a new `title` with a new `note` is read as a tidy and held to the same standard.
- A one-time check of 15 questions, two of them new, about the tidy.
- MCP server 2.2.0 with 17 tools. The new one is `tidy_card`.

### For people who build on the board

- `src/02k-tidy.js` holds the tidy, the fact check and the step style.
- A new card field, `tidy`, and a new storage key, `wk-style-v1`. The data version stays 2: 2.0 and 2.1 drop the tidy record when they save, and 2.2 puts it back from its own copy.
- Two page hooks: `WorkKanban.tidy` and `WorkKanban.stepStyle()`.
- A new test suite, `tests/tidy.mjs`. Nine suites in all.

### Upgrade notes

Replace `index.html`, and `mcp/work_kanban_mcp.py` if you use it. Your cards, settings and linked folder carry over. Cards already in progress are not tidied. [UPGRADING.md](UPGRADING.md#from-21-to-22) has the details and the way back.

## 2.1.0, not yet released

The board now looks after its own data. It keeps backups, moves old Done cards to an archive, and repairs cards that a 1.x board saved over. Each helper gets three control charts. The source that builds `index.html` is in the repo, and every push runs the tests.

Helper instructions: version 4. Nothing a helper reads or writes changed, so no helper needs an edit.

### For you

- Backups in the browser. The board keeps a copy of your cards once a day, and before an upgrade, an import, a restore, a repair and Clear the board. Settings, Backups and storage, lists them, each with Restore and a download button. A restore can be undone.
- A daily copy outside the browser. With a folder linked, a full export goes to `backups/` in that folder once a day, and the newest seven are kept. Clearing the browser's site data does not touch it.
- The archive. Done cards older than 30 days leave the board and stay in an archive in the same browser. They still count toward XP, Done, hours back, handled for you and the streak. A row under the Done lane opens them, with search, a view of the whole card and Restore. Settings sets the age to 14, 30, 60 or 90 days, or keeps every card on the board.
- The Done lane draws its newest 30 cards, with "Show more" under them.
- A guard for the day an old tab is forgotten. A 1.x board left open, or opened again later, saves the cards without the fields 2.0 added. The board now notices, puts those fields back from a copy it keeps, and tells you how many cards it repaired. What a 2.0 board saves is taken as it is.
- Data saved by a newer version than the one you have open is shown and never written over.
- A storage meter in Settings, and a notice when the board has used 70 % of the browser's space.
- Control charts under Test the assistant, three for each helper: files that went through clean by day, notes that follow the work code by day, and hours from taking a card to finishing it. A point outside the limits, or eight in a row on one side of the centre, is marked as a signal.
- An export now holds archived cards too.

### For helpers

- Nothing to change. The instructions stay at version 4, and every file written for 2.0 applies as before.
- Archived cards are not in `board.json`. A file that names one gets an answer that the card is finished and in the archive.
- MCP server 2.1.0. The tools are the same. Only the version it reports changed.

### For people who build on the board

- The source is in `src/`. `python3 build.py` writes `index.html` from it, and `python3 build.py --check` fails when the two differ. [DEVELOPERS.md](DEVELOPERS.md#building-the-board-from-source) has the layout.
- Four new test suites, eight in all: data safety, speed and size limits, generated helper files, and control chart arithmetic. [README.md](README.md#tests) describes each.
- Every push and pull request runs all eight on GitHub. A push whose CHANGELOG entry is dated is published as that release, with `index.html` and its SHA-256 attached.
- Two page hooks: `WorkKanban.spc()` returns each helper's charts as numbers, and `WorkKanban.spcMath` holds the two chart calculations.
- Three new storage keys: `wk-stamp-v1`, `wk-ledger-v1` and `wk-spc-v1`. Backups and the archive are in an IndexedDB database named `work-kanban-vault`.

### Fixes

- Many helper files arriving together no longer freeze the page. 2.0 measured the page again for every card after every file. On a board with 1,000 open cards, 30 files in a row that each moved a card took 23 seconds in 2.0 and take 2 seconds now. The generated-file test found it.

### Upgrade notes

Replace `index.html`, and `mcp/work_kanban_mcp.py` if you use it. Your cards, settings and linked folder carry over. On first open the board saves a backup named "before the upgrade". A few seconds later it moves Done cards older than 30 days to the archive and says so once. To keep every card on the board, set that in Settings before or after. [UPGRADING.md](UPGRADING.md#from-20-to-21) has the details and the way back.

## 2.0.0, 2026-12-03

The owner of a card now decides who works it, and helpers hand cards back when they need you. The board also gets a rebuilt assistant panel, four looks and a versioned set of instructions for helpers.

Helper instructions: version 4.

### For you

- Owners are enforced. A helper works only on cards you hand it with Hand to Assistant. Its change to a card you own is refused, or held for you if you choose that in Settings. On a card owned by Both, its move to Done waits for you.
- Helpers hand cards back. When a helper needs an answer, a decision, data, access or a check, or when its work is done, the card comes back to you with a "Needs you" or "Done" chip, a notice and a "Back to you" filter. Answer in the card and it goes back to the same helper. A question's options are one-tap answers.
- The assistant panel is rebuilt around six jobs: Next packet, Notes to cards, Status update, What next, Suggest steps and a speed test of the whole agent team. Nothing in it asks you to copy and paste. That stays available as the "Chat app, copy and paste" connection.
- Up to 20 links on a card. Press Enter after each, or paste several.
- Notes for the assistant: rough notes, links and facts you give a helper about a card.
- Blockers that only helpers raise, the agents a helper called, and who ticked each step.
- "Hours back" and "Handled for you" replace "At stake" and "Secured" in the header. Each opens a panel with the working. You set how long each card type takes by hand.
- Four looks behind a gem button: Classic, the default, then Glass, Pane and Arcade. Each has light and dark, except Arcade. Fonts are stored in the file, so nothing is downloaded.
- Six sound sets. In Glass and Arcade, the skins locker sets sounds, effects and finishers, and the Overdrive dock hands a queue of cards over in one press.
- When a helper finishes a card through the folder, the message names the card and the done chime plays.
- After the upgrade, a notice lists your cards that name a helper but are still yours, each with a Hand to button.

### For helpers

- The instructions have a version, now 4. Every ready file carries `"contract": 4`. A file from an older version still applies, and its result lists once what changed. `board.json` carries the same list while any helper is behind.
- `contract.json` joins `board.json` and `AGENTS.md` in the folder. It holds the whole contract as data.
- Each card names the one next move in `forHelpers.do`: answer, take, brief, one pathway step, the checklist, finish, or wait. The numbered steps went from 16 to 11.
- New card field `handBack`, `need` or `done`. The question and blocked templates carry `need`, finish carries `done`, and two new templates, `handBackNeed` and `handBackDone`, hand back without a note. A question, blocked or finish note hands the card back even without it.
- A one-time check of 13 questions per version. Every miss comes back with its rule. It never stops work.
- Step answers can come as JSON or as a `.txt` file with the ACK and END frame.
- MCP server 2.0.0 with 16 tools. New: `hand_back`, `answer_step`, `answer_prompt`, `answer_test`, `answer_check`. It refuses cards you own even with `force`, and warns when it and the board are on different versions.

### Fixes

- A card parked in Inbox, Waiting on or Later now tells its helper to wait. Before, the helper was told to keep working.
- A card named for a helper and still in Up next is taken first, so it moves to In progress and the take time is recorded.
- A link typed without Enter could be taken while you typed elsewhere and move Create card under the pointer. It is now taken only when you act.

### Upgrade notes

- Close every tab of the old board before you open 2.0. An old tab that saves later writes back over what 2.0 added.
- Hand each helper its cards after the upgrade. Until then its changes to them are refused.
- Replace `mcp/work_kanban_mcp.py` along with `index.html`.
- An edit to the network lock line lives in `index.html`. Make it again in the new file.
- `tests/upgrade.mjs` upgrades every tagged release to this one and compares every card.

Tests: 577 browser checks, 117 MCP checks, 38 docs checks and 37 upgrade checks.

## 1.6.0, built but not released on its own

Its changes ship in 2.0.0.

- The work code: five note shapes with labeled lines (brief, update, blocked, question, finish) and 27 numbered rules for writing, formatting, conduct and citations.
- The board fixes formatting in helper notes itself and flags the rest with rule ids, in the result and on the note.
- Source records behind `[S1]` markers on each card, with four evidence classes. "Name date: said X" becomes the fact plus a Reported source. An ambiguous date is never guessed.
- A helper's brief sits above the agent notes, with Use as description and Restore my wording.
- Live work shows each helper's 7-day share of notes that follow the code.
- Dark mode: a moon and sun button, applied before first paint, followed by other tabs.
- Settings: percent style and theme.
- MCP server 1.6.0 returns the board's rule checks before the board reads the note.
- Helper note: a plain-text note from a 1.5 helper is still added, with an F1 flag. Stored text can differ from sent text in look only.

Tests: 362 browser checks, 73 MCP checks.

## 1.5.0, 2026-11-30

Instructions built into the board, so any helper can follow it from the first file it opens.

- `board.json` starts with a `forHelpers` block: numbered steps, rules, open cards in the order to take them, and each helper's cards.
- Each card says what a helper may do with it and carries ready files with its id and version filled in.
- The board writes `AGENTS.md` and `inbox/README.txt`, and answers every file in `results/`.
- Settings shows the same instructions with a Copy button.
- Forgiving intake: JSON in prose or code blocks, renamed fields, lanes and dates in plain words, title matching, placeholders, whole copies of `board.json`, files in the wrong place.
- Held instead of guessed: taking a card someone else holds, notes from non-holders, description rewrites.
- Fix: Copy path said the browser would not copy, although it had.
- MCP server 1.5.0: `how_to_work`, results through `check_updates`, loose ids and titles.
- Helper note: a value the board does not accept is now left out and named, where before it fell back to a default. A new card whose title matches an existing card changes that card.

Tests: 315 browser checks, 65 MCP checks.

## 1.4.0, 2026-11-30

Agent notes and card folders.

- Each card gets a read-only agent notes box with a moving multicolor edge. The gray description stays yours.
- Only the helper holding a card adds notes straight away. Notes from any other name wait for you.
- A card can name the folder that holds its files. The tile shows a file count, and Copy path copies the folder.
- MCP: `add_note` writes agent notes, and `update_card` takes folder and files.
- Helper note: `addNote`, and text a helper appends to `note`, now go to agent notes. Before 1.4 they went into the description.

Tests: 271 browser checks, 43 MCP checks.

## 1.3.0, 2026-11-29

The live work view and the MCP server.

- Cards in progress show who is on them and which step. A Live work panel lists working now, helpers and just finished.
- Helpers report through an `activity` list. The board also works out activity from card changes.
- `tickSteps` in update files marks steps done.
- `mcp/work_kanban_mcp.py`: an MCP server in one Python file, standard library only, with a read-only mode.
- README rebuilt around clips recorded from the real board.

Tests: 243 browser checks, 38 MCP checks.

## 1.2.0, 2026-11-29

Folder sync built in.

- Link a folder once. The board keeps `board.json` there and applies update files left in `inbox/`. No server, key or link.
- Every import and update shows what will change first. Changes to cards you edited since are held for you.
- Cards can name who holds the next step.
- Areas can be renamed and reordered. Sample cards can be removed on their own.
- Two tabs merge card by card instead of saving over each other.
- DEVELOPERS.md describes the folder, the files and the rules.

## 1.1.0, 2026-11-27

The first release.

- A kanban board in one HTML file: lanes, steps, due dates, XP, browser storage, export and import.
- Assistant connections: paste bridge, HTTP endpoint and a private plug-in.
- The network lock, one Content-Security-Policy line.
- The mesh: pathways of small steps, handshake tokens, majority vote, routing by pressure and a seven-check assistant test.
- `PROTOCOL.md` for the assistant side.
