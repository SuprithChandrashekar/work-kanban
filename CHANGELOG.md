# Changelog

Every release of Work Kanban, newest first. Each entry says what changed for the person using the board, what changed for helpers, and what to watch for when you upgrade. [UPGRADING.md](UPGRADING.md) walks through the move to 2.0.

Since 2.0 the instructions helpers read carry a version of their own, the contract number. Any change to what a helper reads raises it, and a test fails the build if it does not. The board's own number and the contract number are listed together in each entry from 2.0 on.

## 2.0.0, not yet released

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

Tests: 577 browser checks, 117 MCP checks, plus the docs and upgrade suites.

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
