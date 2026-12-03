# Upgrading to 2.0

This guide moves a board from any 1.x release to 2.0 without losing a card. It takes about ten minutes. Every step below was run on real boards: each release from 1.1.0 to 1.5.0, and the 1.6 build, was filled with cards in Chrome and then replaced by 2.0. Every card, step, agent note, folder, file list, due date, value and owner came through, with no script errors. "How this guide was tested" at the end has the details.

![After the upgrade: the board as it was, with a notice about cards that name a helper](docs/upgrade-notice.jpg)

## Contents

- [The short version](#the-short-version)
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

## Which version you have

A 1.x board does not print its version. Look for these signs, newest first.

| You see | Version |
| --- | --- |
| A gem button in the top bar, and "Hours back" and "Handled for you" in the header | 2.0. Nothing to do. |
| A moon and sun button in the top bar, no gem button | 1.6 |
| "Instructions for helpers" in Settings, no moon and sun button | 1.5 |
| An "Agent notes" box when you open a card, nothing called "Instructions for helpers" | 1.4 |
| A "Working now" figure in the top strip, no agent notes box | 1.3 |
| A Folder sync section in Settings, no "Working now" | 1.2 |
| None of the above | 1.1 |

The steps are the same from every one of them. 2.0 reads the same browser storage every 1.x release wrote, and only adds to it.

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
- Once, the board asks it 13 short questions about the new rules. Each wrong answer comes back with the rule. Work never waits on the check.
- A change to a card you own is refused, and the result says why. Hand the card over and the next change goes through.
- A question, blocked or finish note now hands the card back to you. The helper's result tells it to send nothing more for that card until you hand it back.
- The ready templates in `board.json` carry `"contract": 4`. A helper that copies them needs no other change.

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
| The cards are there but a recent change is missing | An old tab was still open and saved over it. Close every old tab. Redo the change, or import your export to bring back what it held. |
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
- `tests/upgrade.mjs` repeats the upgrade and import checks against every tagged release in the repo. See [Tests](README.md#tests).

Things not tested here: Firefox and Safari, a folder picked by a person in a visible browser, and helpers built by other people. The README's Limits section covers the browsers the board supports.
