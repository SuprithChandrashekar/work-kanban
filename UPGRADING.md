# Upgrading

From 2.0 or 2.1, the move to 2.2 is one file and takes a minute. [From 2.1 to 2.2](#from-21-to-22) covers it. From 2.0, read [From 2.0 to 2.1](#from-20-to-21) too: one file swap does both.

The rest of this guide moves a board from any 1.x release to 2.x without losing a card. Its steps name 2.0, and they are the same for 2.1. It takes about ten minutes. Every step below was run on real boards: each release from 1.1.0 to 1.5.0, and the 1.6 build, was filled with cards in Chrome and then replaced by 2.0. Every card, step, agent note, folder, file list, due date, value and owner came through, with no script errors. "How this guide was tested" at the end has the details.

![After the upgrade: the board as it was, with a notice about cards that name a helper](docs/upgrade-notice.jpg)

## Contents

- [The short version](#the-short-version)
- [From 2.1 to 2.2](#from-21-to-22)
- [From 2.0 to 2.1](#from-20-to-21)
- [Which version you have](#which-version-you-have)
- [What carries over](#what-carries-over)
- [Upgrade step by step](#upgrade-step-by-step)
- [Check that it worked](#check-that-it-worked)
- [What is different for you](#what-is-different-for-you)
- [What is different for your helpers](#what-is-different-for-your-helpers)
- [If something looks wrong](#if-something-looks-wrong)
- [Going back to 1.x](#going-back-to-1x)
- [Moving to another computer or browser](#moving-to-another-computer-or-browser)
- [How this guide was tested](#how-this-guide-was-tested)

## The short version

1. Settings, Board file, Export. Keep the file.
2. Close every tab of the board.
3. Put the 2.0 `index.html` where the old one was, with the same name.
4. Open it in the same browser.
5. Press Review on the notice and hand each helper its cards.
6. Replace `mcp/work_kanban_mcp.py` too, if you use it, and restart the client.

The rest of this page explains each step and what to do when something does not match.

## From 2.2 to 2.3

A file swap again.

1. Close every tab of the board.
2. Put the 2.3 `index.html` where the old one was. If you use the MCP server, replace `mcp/work_kanban_mcp.py` too and restart the client.
3. Open it in the same browser.

What changes:

- Helpers' instructions go to version 6. A helper on version 5 keeps working. Its next answer lists what changed.
- The board saves the cards exactly as 2.2 left them, as a backup named "before the upgrade".
- The Hours back figure in the header is now net. It will be lower than the figure 2.2 showed, because 2.2 counted every helper card in full and took nothing off for your own time. Tap it to see the working.
- The meter starts on first open. Cards finished before that count at 6 minutes of looking-after time each.
- A card you create with no steps is offered to your helpers for a draft. To switch that off, choose Leave it empty in Settings, Crew.
- Votes start on Auto. With two helpers seen this week, each closed step gets a second check. With three or more, it gets three votes.
- You still review every finished card. Reduced review exists only if you choose "Skip some once earned".
- Steps now keep a work order: a step you tick moves up to the done steps. Cards you do not touch stay as they are. To switch it off, choose Leave my order in Settings, Step order.
- New cards are still yours. To have them start with your helpers, choose My helpers in Settings, Step order.
- A helper now closes only its own steps. On a card held by one helper, another helper claims a step before it ticks it.
- Until you replace the MCP server, its helpers do none of the crew work and carry on as in 2.2.

### Going back to 2.2

Put the 2.2 `index.html` back and open it. Every card is there with its steps. 2.2 does not know who a step is for, the checks or the crew record, so it shows none of them, and its first save drops them. Its Hours back figure is the old gross one.

Back in 2.3 in the same browser, the board puts the crew record and the step details back from its own copy, and a notice says how many cards. The cards as 2.2 left them are kept as a backup first. The meter and each helper's record are in their own storage, which 2.2 never touches.

## From 2.1 to 2.2

This one is a file swap too.

1. Close every tab of the board.
2. Put the 2.2 `index.html` where the old one was. If you use the MCP server, replace `mcp/work_kanban_mcp.py` too and restart the client.
3. Open it in the same browser.

What changes:

- Helpers' instructions go to version 5. A helper on version 4 keeps working. Its next answer lists what changed, and the cards it takes ask it to tidy first.
- The board saves the cards exactly as 2.1 left them, as a backup named "before the upgrade".
- On first open it reads the cards you wrote with two steps or more, to learn how you lay out steps. Settings, Tidy and steps, shows what it learned.
- Tidy is on. To see each tidy before it lands, choose Ask me first in Settings, Tidy and steps. To keep helpers off your words, choose Leave my words.
- Cards already in progress, briefed or with a ticked step are not tidied. Only cards a helper starts after the upgrade are.
- Until you replace the MCP server, its helpers skip the tidy and go straight to their brief.

### Going back to 2.1

Put the 2.1 `index.html` back and open it. Every card is there, tidied cards with their tidied words. 2.1 does not know the tidy record, so it shows no See my words, and its first save drops the record. Your work in 2.1 is kept as normal.

Back in 2.2 in the same browser, the board puts each record back from its own copy and a notice says how many. The cards as 2.1 left them are kept as a backup first.

## From 2.0 to 2.1

This one is a file swap. Your helpers need no change, because the instructions they read stay at version 4.

1. Close every tab of the board.
2. Put the 2.1 `index.html` where the old one was. If you use the MCP server, replace `mcp/work_kanban_mcp.py` too and restart the client.
3. Open it in the same browser.

What the board does on first open:

- It saves the cards exactly as 2.0 left them, as a backup named "before the upgrade". Find it under Settings, Backups and storage.
- A few seconds later it moves Done cards older than 30 days to the archive, and a message says how many. XP, Done, hours back and handled for you read the same as before.
- With a folder linked, a `backups/` folder appears in it with a full export. `board.json` gets smaller, because archived cards leave it.

Good to know:

- To keep every card on the board, open Settings, Backups and storage, and set "Move Done cards to the archive after" to "Keep every card on the board". Cards already in the archive stay there until you press Restore on them.
- The row under the Done lane opens the archive. An archived card can be read in full, searched for and restored.
- A helper that writes to an archived card is told the card is finished and in the archive. Nothing changes on the board.
- A 2.0 tab left open does no harm. 2.0 keeps every field 2.1 has, and 2.1 takes what it saves as it is.

### Going back to 2.0

1. In 2.1, open Settings, Board file, and press Export. The file holds the archived cards too.
2. Close every tab, put the 2.0 `index.html` back at the same path, and open it.
3. Settings, Board file, Import and merge. Pick the export, review, then Apply. The archived cards return to the Done lane.

Without the import, 2.0 shows the cards that were on the board and not the archived ones, so Done and XP read lower. Nothing is lost. The archive stays in the browser, and 2.1 finds it again.

## Which version you have

A 1.x board does not print its version. Look for these signs, newest first.

| You see | Version |
| --- | --- |
| A section named "Tidy and steps" in Settings | 2.2. Nothing to do. |
| A section named "Backups and storage" in Settings, and no "Tidy and steps" | 2.1. See [From 2.1 to 2.2](#from-21-to-22). |
| A gem button in the top bar, and no "Backups and storage" in Settings | 2.0. See [From 2.1 to 2.2](#from-21-to-22) and [From 2.0 to 2.1](#from-20-to-21). |
| A moon and sun button in the top bar, no gem button | 1.6 |
| "Instructions for helpers" in Settings, no moon and sun button | 1.5 |
| An "Agent notes" box when you open a card, nothing called "Instructions for helpers" | 1.4 |
| A "Working now" figure in the top strip, no agent notes box | 1.3 |
| A Folder sync section in Settings, no "Working now" | 1.2 |
| None of the above | 1.1 |

The steps are the same from every 1.x release. 2.x reads the same browser storage every 1.x release wrote, and only adds to it.

## What carries over

| Part of the board | Carries over | Notes |
| --- | --- | --- |
| Cards, lanes, order, areas, types, due dates, values | Yes | Unchanged. |
| Checklist steps and which are ticked | Yes | Unchanged. |
| Agent notes, sources, card folders and file lists | Yes | Unchanged. |
| A card's link | Yes | It becomes the first of the card's links. 2.0 holds up to 20. |
| Owner and "Next step with" | Yes | Kept as they were. What they mean for helpers changes. See below. |
| XP, level and streak | Yes | They are counted from the cards. |
| Changes waiting for your decision | Yes | Still waiting, in Review. |
| Activity log | Yes | The live view keeps 7 days, as before. |
| Theme (1.6) | Yes | Light, dark or follow the computer, as you set it. |
| Sound on or off | Yes | 2.0 adds sound sets. Classic is the old sound. |
| The linked folder | Yes | The browser may ask once to allow it again. Press Reconnect. |
| Connection in Settings | Changed once | A board on the 1.x default, the paste bridge, moves to the agent team. "Chat app, copy and paste" is one Settings choice away. |
| Header figures | Replaced | "At stake" and "Secured" become "Hours back" and "Handled for you". The old totals are in the panel under "Value on the cards". |
| Your edits to `index.html` | No | An edit to the network lock line lives in the file. Copy it into the new file. See step 4. |

## Upgrade step by step

### 1. Export a backup

Open Settings with the sliders button. Under Board file, press Export. The browser saves a file named like `my-work-kanban-2026-12-03.json`.

Keep it until you are happy with 2.0. It is the only way back to exactly where you were. See "Going back to 1.x".

An export holds your cards and areas. It does not hold Settings, the activity log or changes waiting for your decision. Those stay in the browser and carry over on their own.

### 2. Close every tab of the board

Close the board in every tab and every window of the browser.

This matters. An old board left open keeps its own copy of your cards, and the next time it saves, it writes that copy back over what 2.0 added. In testing, a 1.5 tab left open cut a 2.0 card from three links down to one.

From 2.1 the board repairs this. It notices that a 1.x board saved the cards, puts back what that board dropped, and shows a notice. Close the tabs anyway. The repair is there for the day one is forgotten.

### 3. Note where the file lives

Your board's cards live in the browser, not in `index.html`. The browser files them under the place the page was opened from.

- Opened as a file from your disk: Chrome and Edge keep one store for every file opened from the disk. In testing, the same board showed at any path in the same browser profile. Other browsers may keep a store per path. Keep the same path and name, and you are safe in all of them.
- Opened from a web address: the store belongs to that address. Serve 2.0 from the same address.

Use the same browser and the same browser profile you use now.

### 4. Replace the file

1. Download `index.html` from the [latest release](https://github.com/SuprithChandrashekar/work-kanban/releases/latest).
2. Move your old `index.html` to a backup folder. Do not keep it next to the new one, so it cannot be opened by mistake.
3. Put the new file where the old one was, named `index.html`.
4. If you changed the network lock line in the old file to allow an endpoint, make the same change in the new file. The line starts `<meta http-equiv="Content-Security-Policy"`. The new line adds `font-src data:` for the fonts stored in the file. Keep that part.
5. Leave `connector.local.js` where it is. 2.0 loads it the same way.

If a script or an add-on checks the hash of `index.html` before it trusts the page, store the new hash. On Windows: `certutil -hashfile index.html SHA256`. On a Mac or Linux: `shasum -a 256 index.html`. Until then that add-on stays paused, which is what it should do.

### 5. Open it

Open the new `index.html` in the same browser. Your cards should be there, in the same lanes. The board looks the same, because Classic is the default look. The new parts are the gem button, the header figures and a few new chips.

If the board is empty, stop and read "If something looks wrong". Do not start adding cards to an empty board.

### 6. Reconnect the folder

Skip this step if you never linked a folder.

The board finds the folder you linked before. After a restart the browser may ask once more. The app bar then says it is waiting for you to allow the folder again. Press Reconnect.

Within about 15 seconds the board rewrites `board.json` and `AGENTS.md` in the folder, and adds `contract.json`. Update files that waited in `inbox/` are applied under the 2.0 rules.

### 7. Hand your helpers their cards

This is the one change you have to act on.

In 1.x, naming a helper in "Next step with" was enough for it to work a card. In 2.0 a helper works only on cards you hand it, with Owner set to the assistant or Both. A card you own that names a helper is still yours, and the board refuses the helper's changes to it.

![The list of cards that name a helper but are still yours, each with a Hand to button](docs/upgrade-list.jpg)

1. A notice above the board says how many of your cards name a helper. Press Review.
2. The Assistant panel opens on Status update. It lists those cards, each with a "Hand to" button for its helper.
3. Press "Hand to Atlas", or whichever helper it names, for each card you want worked. Leave the rest. They stay yours.

Good to know:

- The list holds names the board has seen working as helpers. A supplier or a colleague you typed into "Next step with" does not appear, and nothing changes for those cards.
- A helper the board has no record of is not recognised, so its cards are not listed. A record is an agent note, a blocker, or a report in the last 7 days of activity. Group by Owner to see every card that is yours, and press Hand to Assistant on the ones a helper should work.
- If a notice about changes waiting for your decision shows first, deal with Review first. The hand-over notice follows.
- You can soften the switch. Settings, Assistant, "Helper changes to cards you own", Hold for my review. A helper's change to a card you own then waits in Review instead of being refused. Set it back to Refuse them once every card is handed over.

### 8. Update the MCP server

Skip this step if you do not use a Claude app with the board.

1. Replace `mcp/work_kanban_mcp.py` with the copy from the same release.
2. Restart the MCP client: quit and reopen Claude Desktop, or start a new Claude Code session. The client config does not change.

The 2.0 server checks the board's version. If you replace the server first, it warns that the board is older and names `index.html` as the file to replace. An older server still runs against a 2.0 board, but it cannot hand cards back, and its changes to cards you own are refused.

## Check that it worked

- [ ] The card count in the header matches the count before the upgrade.
- [ ] Open two or three cards. Steps, agent notes, folder and links are there.
- [ ] Settings, Assistant, Connection says what you expect.
- [ ] With a linked folder: the app bar shows sync on, and `board.json` in the folder has a new time.
- [ ] `contract.json` is in the folder.
- [ ] Each card you handed over shows the helper's name, and the Assistant's queue filter counts them.
- [ ] With the MCP server: `board_status` from your client shows no version warning.
- [ ] Open "Test the assistant" from the spark button. Each helper should answer within a few minutes.

When all of these hold, the upgrade is done. Keep the export a few more days anyway.

## What is different for you

From 1.5 or 1.6, these are the changes you will notice. From an older release, the README describes the parts added since: card folders and agent notes in 1.4, built-in helper instructions in 1.5, and the work code in 1.6.

| Before 2.0 | In 2.0 |
| --- | --- |
| Naming a helper in "Next step with" let it work the card | A helper works only on cards you hand it. Press Hand to Assistant, or set Owner. |
| A helper could finish any card it held | On a card owned by Both, the helper's finish waits for you to move it to Done. |
| A stuck helper kept the card and waited | A helper hands the card back when it needs you or when it is done. A "Needs you" or "Done" chip, a notice and the "Back to you" filter show it. Answer in the card and it goes back to the same helper. |
| One link per card | Up to 20. Press Enter after each, or paste several at once. |
| No place for notes to the helper | Notes for the assistant, under Notes to cards in the Assistant panel. Helpers read them before they start. |
| The panel built prompts to copy | The panel shows what helpers did, plan and need. Copy and paste stays as the "Chat app, copy and paste" connection. |
| "At stake" and "Secured" | "Hours back", an estimate, and "Handled for you", a count. Tap either for the working. |
| One look | Four looks behind the gem button: Classic, Glass, Pane and Arcade. Classic stays the default. |
| One sound set | Six sound sets in Settings. Glass and Arcade add the skins locker and Overdrive. |

Nothing you did by hand before stops working. You drag cards, tick steps, export and import the same way.

## What is different for your helpers

A helper written for 1.x keeps working. Nobody has to rewrite it on the day you upgrade.

- Its next result in `results/` lists what changed since the version it was written for, one sentence each. It is told once.
- `board.json` carries the same list at the top while any helper seen in the last 7 days is behind.
- Once, the board asks it 17 short questions about the new rules. Each wrong answer comes back with the rule. Work never waits on the check.
- A change to a card you own is refused, and the result says why. Hand the card over and the next change goes through.
- A question, blocked or finish note now hands the card back to you. The helper's result tells it to send nothing more for that card until you hand it back.
- The ready templates in `board.json` carry `"contract": 6`. A helper that copies them needs no other change.

Two lines are worth adding to each helper's own instructions, so it keeps up with later versions on its own:

```
Before your first file, and whenever forHelpers.contract.rev in board.json changes, read AGENTS.md in the linked folder again.
Answer forHelpers.check once when your name is not in its answeredBy list.
```

Test the assistant shows, for each helper, the version it writes from, its check score and how many of its files went through clean. That is the quickest way to see which helpers have caught up.

## If something looks wrong

| What you see | Why, and what to do |
| --- | --- |
| The board is empty, or shows only the sample cards | The page opened in another browser, another profile, or from another web address than before. Close it without adding cards. Open the file the way you opened the old one. If the cards still do not show, use Import and merge with your export. |
| The cards are there but a recent change is missing | An old tab was still open and saved over it. Close every old tab. 2.1 puts back the fields a 1.x board drops. For anything else, open Settings, Backups and storage, and restore the newest backup from before the change. |
| A notice says an older copy of the board saved over some cards | A 1.x tab or file saved the cards, or a 2.0 or 2.1 one saved over tidied cards. The board has already put back what it dropped, and kept the cards as the old board left them as a backup. Close the old tab and press Got it. |
| A notice says a newer version of the board saved this data | The file you opened is older than the one that last saved. It shows the cards and saves nothing, so nothing is written over. Open the newer `index.html`. |
| Old cards are missing from the Done lane | The lane draws its newest 30. Press "Show more" under them. Cards done more than 30 days ago are in the archive, one row lower. |
| A notice says changes from outside need your decision | Those were waiting in the old board too. Open Review and decide each one. The hand-over notice comes after. |
| A helper's changes come back "refused" | The card is yours. Hand it to the helper, or set "Helper changes to cards you own" to Hold for my review for now. |
| A helper stopped working on a card | It handed the card back. The card shows "Needs you" or "Done". Answer in the card and press Answer and hand back. |
| The app bar says sync is waiting for the folder | The browser wants one click. Press Reconnect. |
| Sync says it runs in another tab | Another tab of the board has the folder. Close the old tabs. |
| The MCP client warns that the versions differ | Replace the file it names, `index.html` or `work_kanban_mcp.py`, then restart the client. |
| An endpoint connection is refused | Your edit to the network lock line was in the old file. Make it again in the new one. |
| An add-on stays paused | It checks the file's hash. Store the new hash. |
| The board looks different | Press the gem button and pick Classic. |
| No sound | Sound stays off until you turn it on with the speaker button, as before. |

## Going back to 1.x

You can, but do it from the export.

An older board can open the cards 2.0 saved. When it saves, though, it keeps only the fields it knows. Tested with 1.5 and 1.6, it dropped every link after the first, the notes for the assistant, blockers, the team list, and who ticked each step. 1.5 also dropped the sources behind agent notes. Cards, steps, agent notes, owner and "Next step with" stayed.

To go back cleanly:

1. Close every tab of the board.
2. Put the old `index.html` back at the same path.
3. Open it. Settings, Start over, Clear the board, and tap again to confirm.
4. Settings, Board file, Import and merge, and pick the export from step 1 of the upgrade. Review, then Apply.
5. With MCP, put the old `work_kanban_mcp.py` back and restart the client.

Work done in 2.0 after the export is not in that file. Export from 2.0 first if you want to keep a copy of it.

If you only opened a 1.x board for a moment and return to 2.1 in the same browser, 2.1 puts the dropped fields back on its own and tells you.

## Moving to another computer or browser

The export moves the board. Tested from 1.4, 1.5 and 1.6 into 2.0 in a new browser profile: every card arrived with its steps, agent notes, folder and files.

1. In the old place: Settings, Board file, Export.
2. In the new place: open 2.0, then Settings, Board file, Import and merge.
3. Review shows what will be added. Press Apply.
4. Remove the sample cards if you like: Settings, Start over, Remove sample cards.

The export does not carry Settings, the look, sounds, the activity log, the by-hand hours or changes waiting for a decision. Set those again in the new place, and link the folder again under Folder sync.

## How this guide was tested

- Each tagged release, 1.1.0 to 1.5.0, and the 1.6 build were opened from disk in Chrome with a fresh profile. Cards were added through the board's own page hook as a helper would send them: steps, due dates, values, a link, an agent note, a folder with files, a card handed to the assistant, a done card.
- The old `index.html` was then replaced by 2.0 at the same path. Every field of every card was compared before and after. There were no differences and no script errors. The connection moved from the paste bridge to the agent team, the 1.6 theme and the XP total stayed, and a held change was still held.
- The same 2.0 file opened at a second path in the same profile showed the same board.
- An export from each old board was imported into 2.0 in a new profile. Every card matched.
- For going back, a card with every 2.0 field was saved by 1.5 and by 1.6, then read again by 2.0. The losses are listed in "Going back to 1.x".
- A 1.5 and a 1.6 tab were left open while 2.0 ran. When the old tab saved, the 2.0 card lost two of its three links. That is why step 2 says to close every tab.
- `tests/upgrade.mjs` repeats the upgrade and import checks against every tagged release in the repo, 2.0.0 included, with the current build as the target. See [Tests](README.md#tests).
- For 2.1, `tests/safety.mjs` runs the real 1.5.0 board against the current one in the same browser profile, once after a close and once side by side. Every field 1.5 dropped came back, the change 1.5 made on purpose stayed, and the notice showed.
- The same suite runs the real 2.0.0 board the same two ways, with two links removed and the notes for the assistant cleared in 2.0. The current build put nothing back and showed no notice.
- A 2.1 export with archived cards was imported into 2.0.0 in a new profile. Every card arrived.
- For 2.2, the same suite runs the 2.1 board from its commit in the repo, and the real 2.0.0 board, over a tidied card: once after a close and once side by side. Each saved the card without its tidy record. The current build put the record back, kept the card each old board added, and showed the notice. An ordinary upgrade from 2.1 was quiet.

Things not tested here: Firefox and Safari, a folder picked by a person in a visible browser, and helpers built by other people. The README's Limits section covers the browsers the board supports.
