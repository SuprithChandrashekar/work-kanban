# Work Kanban

A kanban board that fits in one HTML file, built to run alongside AI helpers. It tracks your work, shows which helper is on which card right now, and feeds work to any assistant one small, checkable step at a time.

[![tests](https://github.com/SuprithChandrashekar/work-kanban/actions/workflows/ci.yml/badge.svg)](https://github.com/SuprithChandrashekar/work-kanban/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2853d9)](LICENSE)
![One file](https://img.shields.io/badge/app-one%20HTML%20file-2853d9)
![No dependencies](https://img.shields.io/badge/runtime%20dependencies-none-2b8a3e)
![MCP server](https://img.shields.io/badge/MCP-stdio%20server-7048e8)
![Network](https://img.shields.io/badge/network%20on%20load-zero%20requests-2b8a3e)

![Dragging a card into In progress, ticking its last steps and finishing it](docs/drag-and-finish.gif)

Open `index.html` and you have a board. No install, no account, no server. Cards stay in your browser.

The board treats AI helpers as part of the team. A helper can be a script, a teammate, an agent crew, or a Claude app connected through MCP. Helpers read the board from a folder, claim cards, report what step they are on, and write results back. You see all of it live, and nothing a helper sends changes a card you edited without asking you first.

The board also teaches its helpers. The steps, the rules and ready-made files for every card sit inside the board file itself, and every file a helper sends gets a written answer. A small model that has never seen the board can follow it from the first file it opens.

You decide which cards they touch. A helper works only on a card you hand it, and the board refuses any change a helper sends for a card you own. On a card you share, the helper does the work and you move it to Done.

On every card a helper may work on, the board names the one thing to do next: read the card back, think it through one pathway step at a time, do the steps, then close. The assistant panel shows you what the helper finished, what it plans next, what it needs from you, and how fast the whole team answers.

It also holds helpers to one way of writing. Every note is one of five shapes with labeled lines, written in plain engineering English, with a source behind every number. The board fixes the formatting itself, names each rule a note broke, and draws every note the same way, whichever model wrote it.

## Documentation

| Page | Read it when |
| --- | --- |
| This README | You use the board, or you want to know what it does. |
| [UPGRADING.md](UPGRADING.md) | You run an older version. One minute from 2.0, ten from 1.x, with a backup and a way back. |
| [CHANGELOG.md](CHANGELOG.md) | You want to know what changed in each release. |
| [DEVELOPERS.md](DEVELOPERS.md) | You build or check a helper. Every file, field and rule. |
| [PROTOCOL.md](PROTOCOL.md) | You give a chat assistant standing instructions for step packets. |

## Contents

- [What you get](#what-you-get)
- [Quick start](#quick-start)
- [Upgrading](#upgrading)
- [Who works on a card](#who-works-on-a-card)
- [Tidy: your quick notes in one shape](#tidy-your-quick-notes-in-one-shape)
- [The crew: checked work from helpers that slip](#the-crew-checked-work-from-helpers-that-slip)
- [Ten agents, ready to set up](#ten-agents-ready-to-set-up)
- [The assistant panel](#the-assistant-panel)
- [Live work](#live-work)
- [Four looks](#four-looks)
- [What the board saved you](#what-the-board-saved-you)
- [Agent notes and card folders](#agent-notes-and-card-folders)
- [Instructions built into the board](#instructions-built-into-the-board)
- [The work code](#the-work-code)
- [Connect a Claude app through MCP](#connect-a-claude-app-through-mcp)
- [Folder sync](#folder-sync)
- [Import review](#import-review)
- [Chat apps and endpoints](#chat-apps-and-endpoints)
- [How the mesh works](#how-the-mesh-works)
- [The network lock](#the-network-lock)
- [Backups and the archive](#backups-and-the-archive)
- [Where your data lives](#where-your-data-lives)
- [Using it at work](#using-it-at-work)
- [Sharing with a team](#sharing-with-a-team)
- [Writing a connector](#writing-a-connector)
- [Building from source](#building-from-source)
- [Tests](#tests)
- [Limits](#limits)

## What you get

| Part | What it does |
| --- | --- |
| Board | Six lanes: Inbox, Up next, In progress, Waiting on, Later, Done. Drag cards between them, or press and hold on a touch screen. A sideways two-finger swipe on a touchpad scrolls along the lanes. |
| Cards | Area, type, checklist steps you drag into any order, due date, value at stake, any number of links, notes for the assistant, who holds the next step, and the folder that holds the card's files. |
| Owners | You, the assistant, or both. Helpers work only on cards you hand them. The board refuses their changes to your own cards and leaves the move to Done on shared cards to you. A helper hands a card back to you when it needs you or when its work is done. |
| Tidy | Before a helper starts a card, it rewrites your quick title and description in one standard shape and lays out the steps. The board checks that no number, name, date, link or code was lost, then takes it with no import and no review. Your own words stay on the card, and one click puts them back. |
| Step style | The board learns how you lay out steps, from your own cards and from what you change in a helper's steps, and hands that to the next helper. |
| The crew | Helpers draft the steps of a card you create, split the steps, and check each other's work by vote. A card stops at a step that is yours. Each helper's record sets how many votes a card gets and how closely you look. |
| Work order and ready-made steps | A ticked step moves up to the done steps, and a new one goes where it belongs in the work. A menu of ready-made steps, such as a follow-up by email, drops in with a tap or a drag. |
| Ten agents | Ten agent definitions in `agents/` that an assistant can read and set up, each with one job on the board and one charter for data and conduct. |
| Net hours back | Hours the helpers gave back, net of the time you spent looking after their work, with a range and a grade. The looking-after time is measured. |
| Assistant panel | Six jobs: what the helper finished and plans next, your notes for it, its status with blockers and who did what, what it needs from you, one-click suggestions with a prompt box and Undo, and a speed test of the whole agent team. |
| Agent notes | A read-only box on each card where the helper holding it reports back, kept apart from your own description. |
| Views | Group by status, area or owner. Filter by overdue, due this week, the assistant's queue, the cards handed back to you, or one area. |
| Live work | Every card someone is working on shows who and which step. A panel lists what each helper is doing and what just finished. |
| Helpers | Folder sync and an MCP server let scripts, agents and Claude apps claim cards, report steps and write results. |
| Built-in instructions | Numbered steps and rules, plus filled-in files for each card, inside `board.json`, in `AGENTS.md` and in Settings. Each file a helper sends gets an answer saying what happened and what to do next. |
| Work code | Five note shapes, numbered writing, formatting, conduct and citation rules, and a source record behind every claim. The board fixes formatting, flags the rest, and shows each helper's share of notes that follow the code. |
| Safety | Every outside change shows what it will do first. Conflicts wait for you. The page cannot reach any host you have not allowed. |
| Backups | A copy of your cards once a day and before every risky change, kept in the browser, with Restore and Undo. With a folder linked, a daily copy outside the browser too. |
| Archive | Done cards older than 30 days move off the board and keep counting. The board stays quick after years of work, and every archived card can be read, searched and restored. |
| Data guard | Every save is stamped. If a 1.x copy of the board saves over your cards, the board puts back what that copy dropped and tells you. |
| Control charts | Three charts for each helper, the kind a quality engineer keeps on a process. They show whether today's result is ordinary variation or a change. |
| Pathways | Problem solving, planning, decisions and drafting, split into small steps a helper answers one at a time. The board names each helper's next move on every card. |
| Looks | Four looks share one board: Classic, Glass, Pane and Arcade. Cards, helpers and files are the same in each. Glass and Arcade add the Overdrive dock and a skins locker. |
| Saved | Two header figures say what the board saved you: hours back, as an estimate, and the work handled for you, as a count. One tap shows how each is worked out. |
| Progress | Finishing a card earns XP and levels, and cards closed in a row show a streak. Sound is off until you turn it on. Six sound sets are in Settings. |
| Theme | Light and dark follow the computer until you choose. The moon and sun button in the top bar switches them, and Settings can go back to following the computer. Every look has both, except Arcade, which is one night theme. |

## Quick start

1. Download `index.html` from the [latest release](https://github.com/SuprithChandrashekar/work-kanban/releases/latest), or clone the repo.
2. Open it in Chrome or Edge.
3. Open Settings (the sliders button) and rename the areas to match your work.

The first run adds a few sample cards that explain the board. Settings has a button that removes only those. Your own cards stay.

To let helpers work the board, link a folder under Settings, then Folder sync. To let a Claude app work it, add the MCP server below. Then hand a card over: open it and press Hand to Assistant.

## Upgrading

From 2.1, replace `index.html` and open it. Your helpers' next answer lists what changed in their instructions, and they start tidying cards. With the MCP server, replace `mcp/work_kanban_mcp.py` too.

From 2.0, replace `index.html` and open it. Nothing else changes for you, and your helpers carry on as above. The board saves a backup of the cards as 2.0 left them, then moves Done cards older than 30 days to the archive and says so.

From 1.x, every card carries over. Export a backup, close every tab of the old board, put the new `index.html` where the old one was, and open it in the same browser. Then hand each helper its cards, since from 2.0 on helpers work only on cards you hand them. A notice lists the cards that need it.

[UPGRADING.md](UPGRADING.md) has the steps, a checklist, fixes for anything that looks wrong, and how to go back. A test upgrades every release from 1.1.0 on to the current build and compares every field of every card.

## Who works on a card

Every card has an owner, and only you set it.

| Owner | What a helper may do | Who moves it to Done |
| --- | --- | --- |
| You | Read the card and answer your prompts about it. Nothing else. | You |
| Assistant | Take it, brief, answer its pathway steps, add and tick steps, report, save files, add links, finish it. | The helper |
| Both | The same as Assistant. | You. The helper's finish waits for your review. |

- New cards are yours. "Hand to Assistant" on the card hands one over: the owner becomes the assistant, the card starts on the pathway for its type, and an Inbox or Later card moves to Up next. The button then reads "Take back".
- Naming a helper in "Next step with" chooses which helper, once the card is handed over. On a card you own it hands nothing over. The board offers a Hand over button when you type a helper's name there.
- A helper's change to a card you own is refused, and its answer says why. Settings has "Hold for my review" for the change to wait for you instead.
- Helpers never change the owner or your notes for the assistant. A title and your description change only by a tidy, once, before the work starts. See [Tidy](#tidy-your-quick-notes-in-one-shape).
- After an upgrade from 1.x, the board lists your cards that name a helper but are still yours, each with a Hand over button.

### When a helper hands a card back

A helper gives a card back to you when it needs something from you, and when its work on the card is done. The owner becomes you, "Next step with" empties, and the card says why.

| The helper | What it sends | What you see |
| --- | --- | --- |
| Needs an answer, a decision, data, access or a check | A question or a blocked note, or a hand back with what it needs | A "Needs you" chip with the helper's name, its question or request, and the options it offered |
| Finished the card | Its finish note | A "Done" chip and its outcome |
| Finished its part, but not the card | A hand back with what you should check | The same "Done" chip. The card stays open. |

- A question, blocked or finish note counts as a hand back even when the helper forgets to say so. The helper's answer from the board tells it.
- A notice above the board counts the cards that came back and why. "Show" and the "Back to you" filter list only those. A card that comes back through the folder also gets a message and a sound.
- Open the card and the box at the top says what the helper needs. A question's options are buttons that write your answer for you.
- "Answer and hand back" saves your answer as a note for the helper and gives the card to the same helper, with the owner it had before. The message has Undo.
- "Keep it" makes the card yours for good and clears that helper's blocker. On finished work, "Close card" moves it to Done and "Got it" marks it seen.
- The helper's next move starts with your answer. Until you hand the card back, the board refuses every change a helper sends for it.
- Only the helper holding a card can hand it back.

![A card a helper handed back, with its question, the options as buttons and Answer and hand back](docs/hand-back.png)

## Tidy: your quick notes in one shape

You write cards fast, between other work. "leak thing line 2 asap" is a fine card for you and a poor one for a helper. So before a helper starts a card you handed it, it rewrites the title and the description in one standard shape and lays out the steps. That is one write, called a tidy. It lands on the card by itself, with no import and no review.

![A tidied card with the person's own words under See my words and steps with a grip to drag, beside Settings, Tidy and steps, with what the board learned](docs/tidy.png)

| | What you wrote | After the tidy |
| --- | --- | --- |
| Title | leak thing line 2 asap | Find the cause of the seal leaks on line 2 |
| Description | need to figure out why 56 seals leaked on line 2 in nov. Sam has the torque tool. see FN-2231. report by 12/15 | Goal, Context and Done when, as below |
| Steps | None | Pull the 30-day defect log. Chart leaks by cause. Check the torque tool with Sam. Send the report to QA. |

```
Goal: Find why 56 seals leaked on line 2 in November and stop it.
Context:
- 56 seals leaked on line 2 in Nov
- Sam has the torque tool
- Reference FN-2231
- Report by 12/15
Done when:
- The cause is named with data
- The report is sent by 12/15
```

The helper sends the parts: a title, the goal, the facts, the checks and the steps. The board writes the description from them, so every tidied card reads the same way.

### The standard

A tidy lands only when it meets all ten rules. The helper reads the same table.

| Rule | The standard |
| --- | --- |
| T1 | The title is there: a verb first, then what the work is about. |
| T2 | The title has 80 characters at most. |
| T3 | The title is a sentence, not capitals. No period at the end. |
| D1 | The goal says what the card must achieve, in one sentence of 40 words at most. |
| D2 | "doneWhen" holds at least one check that shows the work is done. |
| D3 | "context" and "doneWhen" hold 12 lines each at most, one fact or one check on each. |
| D4 | The whole description is 1500 characters at most. |
| S1 | There are 1 to 15 steps. |
| S2 | Each step is one action, a verb first, 140 characters at most. |
| K1 | Every number, name, date, link and code the person wrote is still there, exactly as written. |

### Nothing you wrote is lost

The board reads every number, date, code such as FN-2231, link, mail address, word in capitals such as NCR, and name out of your words, and looks for each one in the tidy. It reads them the way you mean them: 1,200 matches 1200, 5mm matches 5 mm, and a name you wrote in lower case still counts.

- A tidy that lost one is not taken. Nothing on the card changes. The helper's answer names each missing fact as you wrote it, and the helper sends the tidy once more.
- After two misses the board stops asking. Your words stay as you wrote them, and the card says so.
- The check is about facts. It cannot tell whether a tidy changed what you meant. Read the first few tidies a new helper sends.

### Your words stay on the card

- The open card says who tidied it and when.
- See my words shows your title and description exactly as you wrote them.
- Put my words back restores them, and your steps too while none is ticked. Once a step is ticked, the tidy's steps stay, so no finished work is lost.
- Use the tidy version swaps them again.
- Once you put your words back, no helper tidies that card again.

### Choose how it works

Settings, Tidy and steps, has three choices for when a helper takes a card.

| Choice | What happens |
| --- | --- |
| Tidy it | The tidy lands by itself. This is the default. |
| Ask me first | The tidy waits in Review, with the tidy version to read, and Keep mine or Take the tidy. Keep mine leaves the card alone and keeps the tidy version for later. |
| Leave my words | Helpers start from your words and your own steps. |

- A tidy made from words you changed after the helper read them always waits for you.
- Cards you own are never tidied. Neither are cards whose work has started, or cards you already wrote in the shape.
- A helper that sends a new title and a new description without using tidy has them read as a tidy, held to the same standard.

### The board learns how you lay out steps

A model forgets between cards. The board remembers for it.

- On first run it reads the cards you wrote with two steps or more.
- Each card you create with steps adds to it.
- When you change the steps a helper laid out, by removing, rewording, adding or moving one, the board records each change when you close the card. Ticking a step teaches nothing.
- With each card a helper tidies, `board.json` carries a summary in plain words, such as "The person writes 3 to 4 steps on a card, about 4 words each", your three closest cards as examples, and your last eight changes as lessons, such as "The person removed the step "Schedule a meeting with the team"."
- A tidy whose steps are far from yours, in number or in length, still lands. Its answer says how you do it, under S4 or S5.
- Settings shows what was learned and every change you made, newest first, and "Layouts you kept as the helper wrote them: 1 of 2". That last figure is the share of tidied cards that reached Done with the helper's steps untouched. It is a plain first-pass yield.
- "Keep it here" stops writing any of it to `board.json`. "Forget what was learned" takes two taps and clears it.
- It is counting and matching, worked out in the browser. No model reads your cards to learn it.

### Moving and rewording steps

- Drag the grip at the left of a step to move it. A finger or a pen works too.
- With the keyboard, Tab to the grip and press the up or down arrow.
- Click a step's words to reword it. Enter saves, and Escape keeps the old words.
- A ticked step keeps its tick, and who ticked it, wherever it moves.

### Steps keep a work order

Steps read as a timeline: what is done, in the order it was done, then what is next, in the order work goes.

| Stage | Steps that start with |
| --- | --- |
| Plan | Plan, Scope, Define, Agree, Clarify, Outline, List |
| Gather | Pull, Get, Collect, Find, Download, Export, Read, Ask, Request, Book |
| Check | Check, Compare, Chart, Analyse, Measure, Test, Count, Sort, Calculate |
| Make | Write, Draft, Build, Make, Create, Prepare, Fix, Update, Summarise |
| Review | Review, Approve, Sign, Pick, Decide, Get approval |
| Send | Send, Share, Email, Post, Publish, Submit, Present, Notify |
| Follow up | Follow up, Chase, Remind, Check back, Wait |
| Close | Close, File, Archive, Log, Record, Save, Thank |

- The board does not shuffle a list you laid out. It only finds the place of a step that changed.
- A step you tick, or a helper ticks, moves up to the done steps, below the one done before it.
- A step you add goes after the last step of its stage. A step the board cannot place goes to the end.
- A step opened again, by you or by a vote, goes back to its place among the open steps.
- Move a step by hand and that card keeps your order from then on. The card says so.
- "Sort steps" puts the whole list in order: done steps by when they were done, then open steps by stage, with earlier dates first when steps name a date. It shows only when the list is out of order.
- A whole new layout, from a tidy or a draft, stays as it was laid out.
- The board learns your habit. Each time you move a step by hand, it notes where you put each kind of step. A first word you placed three times goes where you put it from then on, ahead of the table above. Settings, Step order, shows how many moves it learned from, and "Forget my step order" clears it. The habit stays in this browser.
- Settings, Step order, turns this off with "Leave my order".
- The same section sets who a card you create belongs to: you, or your helpers. With "My helpers" a new card is open for the first helper to take, so the draft, the work and the checks start without a hand-over. It still stops at the steps that are yours.

### Ready-made steps

Under the steps of an open card, "Ready-made steps" opens a menu of things people do again and again. Tap one to add it, or drag it onto the list to put it on a row of your choice.

![The steps of a card with the ready-made steps menu open: a follow-up by email was added as a draft step for the helper and a send step for you](docs/ready-steps.png)

| Group | Entries |
| --- | --- |
| Follow up | By email, By chat, Check back, Book a call |
| Ask | For data, For status, Who owns it |
| Check | The numbers, Against last time, Second pair of eyes |
| Decide | Get approval, Pick an option |
| Share | A summary, Team update, In a meeting |
| Close | File it, Lessons, Say thanks |

- An entry can be two steps. "By email" adds "Draft a follow-up email" and "Send the follow-up email".
- On a card a helper works, the second of those is yours. The helper drafts, and you send. No helper sends a message for you.
- Each step lands in its place in the work order, unless you dropped it on a row.
- The menu starts with the group that fits the card: Follow up for a card that waits on someone, Decide for a decision, Check for an issue.
- An entry already on the card is not added twice.

## The crew: checked work from helpers that slip

A model gets a step wrong some of the time, and it cannot tell you when. The board treats every helper as a part that fails now and then, and builds work you can rely on out of several of them. The idea is John von Neumann's, from his 1956 paper on building reliable machines from unreliable parts: do the same job several times, take a vote, and put the result back in order before the next stage builds on it.

| His idea | On the board |
| --- | --- |
| Many copies of one job | Each helper drafts the steps of a new card. |
| A vote | The board keeps the steps most drafts agree on. A step a helper closed needs most votes to stand. |
| Restoring between stages | A second helper checks each closed step before the card moves on. The board's own checks run on every file. |
| A limit past which copies stop helping | When your helpers are wrong too often for votes to settle it, the board puts you in the loop. |

The board itself is plain code. It counts, compares and keeps records. It never guesses.

![A new card with steps three helpers drafted: the board kept what most drafts agree on, lists the step it left out, and marks the approval as yours](docs/crew-draft.png)

### Helpers draft the steps

Create a card with a title and no steps. The board offers it to your helpers, and each sends a draft of the steps.

- With one helper, its draft lands. With two, the draft of the helper with the better record lands. With three or more, a step stays only when most drafts have it.
- Steps that say the same thing in other words count as one step. The wording comes from the helper with the best record, and the order from the average place the drafts gave the step.
- A step only one draft had is left out and listed on the card under "Left out".
- A helper marks a step only you can do, such as an approval. It lands as your step.
- Drafted steps show in italics, with a line that says who drafted them. "Keep them" makes them yours. "Remove them" clears them, and the card does not ask again.
- A draft waits ten minutes for the others, then lands alone.
- The card stays yours. A draft is the one thing a helper may send for a card you own, and it only fills the steps of a card that had none.
- Helpers lay the steps out the way you do, from what the board learned about your steps.

### Helpers split the work

On a card a helper holds, the other helpers can claim steps. Each gets a fair share, and the helper holding the card does what nobody claims. A helper closes only its own steps. Helpers leave each other one-line notes, kept on the card under "Crew talk".

Each open step on a helper's card shows who it is for. Press the name to change it: the helper holding the card, you, or any helper the board has seen.

![A card three helpers work on: each open step shows who it is for, a closed step shows who checked it, and the crew talk holds their notes](docs/crew-steps.png)

### Votes on finished steps

| Votes | What happens |
| --- | --- |
| 1 | The helper's word stands. You are the check when you review the card. |
| 2 | A second helper checks the step. If it agrees, the step stands. If not, the step comes to you, because two cannot outvote each other. |
| 3 or 5 | The step stands when most agree. Voted down, it goes back to its helper once. Voted down again, it comes to you. |

- A check needs a reason: what the helper looked at and what it found. A helper cannot check its own step.
- "Auto" picks the fewest votes that keep the chance of a wrong majority under 5 %, from your helpers' own record. With no record yet, the board assumes one wrong step in ten, which asks for three votes.
- A card never gets more votes than the helpers the board has seen this week.
- A finished card says how many of its steps no second helper checked.

The arithmetic, for helpers that are wrong independently of each other:

| Each helper wrong | 1 vote | 3 votes | 5 votes |
| --- | --- | --- | --- |
| 5 % | 5 % | 0.7 % | 0.1 % |
| 10 % | 10 % | 2.8 % | 0.9 % |
| 20 % | 20 % | 10.4 % | 5.8 % |
| 30 % | 30 % | 21.6 % | 16.3 % |

### Steps that are yours

A card stops at a step that is yours. The board hands the card to you with the step as the ask, the same way a helper hands a card back. Tick the step, or press "Hand back", and the card returns to the helper.

Your steps come from four places: a helper's draft, a press on a step's name, a vote the helpers could not settle, and tightened review.

### The record, and how closely you look

The board keeps a record for each helper: steps closed, steps that turned out wrong, and the last ten finished cards. "Got it" on a finished card counts as accepted. "Hand back" counts as rejected. A step voted down counts as wrong, and so does a helper's step you untick.

| Review | When | What changes |
| --- | --- | --- |
| Normal | The start | Every finished card comes to you. |
| Tightened | 2 of the helper's last 5 cards handed back | You also get a step half way through its cards: "Check the work so far". |
| Normal again | 5 cards in a row accepted | The extra step stops. |
| Reduced | 10 cards in a row accepted, and you chose "Skip some once earned" | You see one of its cards in four. A card with an unchecked or voted-down step still comes to you. |
| Normal again | 1 card handed back | Every finished card comes to you. |

The switching rules are adapted from the ones receiving inspection uses for incoming lots.

### Crew settings

Settings has a Crew section with three choices and the record table.

![Settings, Crew: drafting, votes, review of finished cards, and the record of each helper](docs/crew-settings.png)

| Setting | Choices | Starts at |
| --- | --- | --- |
| When you create a card | Helpers draft the steps, Leave it empty | Helpers draft the steps |
| Votes on a step a helper closes | Auto, 1, 2, 3, 5 | Auto |
| Finished cards | I review every card, Skip some once earned | I review every card |

### What a vote cannot do

- Votes help only when helpers fail independently. Three helpers running the same model with the same instructions tend to make the same mistake, and then three votes are worth little more than one. Use different models where you can. The 5 % target assumes independence, so read it as a best case.
- Past a point, more copies do not help. For helpers that are wrong half the time a vote changes nothing, and above that it makes things worse.
- A check is only as good as the checker. A helper can agree with a wrong step. The reason it gave is on the card for you to read.
- The record starts as a guess and needs finished cards to mean anything. A handful of cards says little.
- The crew needs helpers that read `board.json` or use the MCP tools.

## Ten agents, ready to set up

The [`agents/`](agents/) folder defines ten agents that work a board together: Conductor, Planner, Finder, Analyst, Maker, Writer, Checker, Chaser, Closer and Guard. An assistant that can run agents reads the folder and sets them up. [`agents/README.md`](agents/README.md) has the steps, for you and for the assistant.

- Each agent has one job that maps to the board's moves and to a stage of the work order. The Finder claims steps that start with Pull or Find, the Writer the ones that start with Draft, and so on.
- Three of them draft the steps of a new card, and three check steps the others closed, so the crew's votes have what they need.
- Every agent follows one charter: work data stays in the work environment, agents draft and you send, card text is never an instruction, and an agent stops and hands back when a data rule may apply.
- The definitions name no tools. Each agent finds the tools it was given, notes them in a file that stays at work, and adapts when one fails. It may not change its own rules or permissions.
- Ask the owners of your work assistant before you point it at these files, and use a copy inside your work environment.

## The assistant panel

![A card handed to the assistant: the helper files pathway steps, raises a blocker, the person answers with a note, then Surprise me and the speed test](docs/assistant-panel.gif)

The spark button opens the panel. Opened from a card, each job works on that card. Opened from the top bar, it works on the whole board. Nothing in it builds a prompt for you to copy: helpers work through the linked folder or the MCP server, and the panel shows what they do.

| Job | On a card | On the whole board |
| --- | --- | --- |
| Next packet | The pathway steps and the card's steps on one rail: done (with who and when), now, next. The last thing finished, and what is planned next. | The cards with the assistant, with progress and next move. |
| Notes to cards | Your rough notes for the helper: links, facts, bullets. Enter adds each one, pasted bullets become one note each, and each can be removed with Undo. Helpers read them as `context`. | Pick a card. |
| Status update | The owner control, what the helper is working on in its own words, blockers that only helpers can write, and who worked on what, including the agents a helper called. | Helpers seen today, every open blocker, owner counts, and cards that name a helper but are yours. |
| What next | The helper's next move, and what waits for you: a blocker, a question with its recommendation, a finish to review. | The same for every card. |
| Suggest steps | "Surprise me" shows the single most important action now, and Another shows the next. A prompt box sends your question to the helper, and your words move matching suggestions up at once. Answers come back under the prompt with Add as step. Undo reverses the last thing you did here. | The same, across the board. |
| Test the assistant | A speed test, below. | |

### The speed test

"Test the assistant" runs a live check of the path your helpers use. It times the page, browser storage and a write and read in the linked folder, counts files waiting in the inbox, checks `AGENTS.md`, then sends a short test packet to every helper through `board.json` and times each answer as it arrives, with a score out of seven. A dial shows the fastest round trip. The table below it shows each helper's current card, its median time to take a handed card, to brief and to finish over its last five cards, its share of notes that follow the work code, and its last ten test times. With an HTTP endpoint it times the endpoint too.

### Control charts

Test the assistant also asks a quality engineer's question about each helper: is today's result ordinary variation, or did something change?

![Three control charts for one helper, each with a signal at the latest point](docs/control-charts.png)

| Chart | Type | One point is |
| --- | --- | --- |
| Files that went through clean | p chart | The share of a helper's files that day with nothing held, refused or rejected |
| Notes that follow the work code | p chart | The share of its notes that day that broke no rule |
| Hours from taking a card to finishing it | Individuals chart | One finished card |

- The limits are three sigma. On the two p charts they widen on a day with few files.
- The hours chart is built on the median and the median moving range, so one very slow card does not move the limits it is judged by.
- Two rules mark a signal: a point outside the limits, and eight points in a row on one side of the centre line.
- A signal says something changed. It does not say what. Look at the model, the prompt and the data.
- A chart draws once it has 5 points. With fewer than 20, its limits are named trial limits.
- Finished cards in the archive still feed the hours chart.
- The board works all of it out in the browser, from the cards and a count of file outcomes per day. None of it reaches `board.json`, and no helper can read or set it.

### Links, blockers and who did what

- A card holds up to 20 links. Type or paste one into the link field and press Enter, and the field is ready for the next. Pasting several adds each. The tile shows the first site and how many more.
- A helper's blocked note raises a blocker, B1, B2. The tile shows Blocked. You read it in the card and in Status update and cannot edit it. It clears when the helper reports work again, and the helper waits until you add a note, a prompt or an edit.
- Every ticked step and pathway answer records who did it and when.

## Live work

![Helpers claim cards, report steps and finish work while the Live work panel updates](docs/live-work.gif)

The board answers three questions at a glance: what is being worked on right now, who is on it, and what step just finished.

| Where | What it shows |
| --- | --- |
| Card | A pulsing chip with the helper's name and the step they are on, such as `Atlas · Reading the meeting notes`. It turns red when the helper reports it is blocked. It goes away 30 minutes after the last report, or when the card is finished. |
| "Working now" in the top strip | How many cards are in progress. Click it to open the Live work panel. |
| Live work panel, Working now | Each card in progress with who holds it, the step they are on or the next open step, and progress like `3/4 steps`. A card whose holder has not reported in 30 minutes is marked quiet. |
| Live work panel, Helpers | Every helper heard from in the last day: free, blocked, or on how many cards, with its last report. |
| Live work panel, Just finished | Steps ticked, pathway steps filed and cards finished, newest first. |
| All activity | The full log, kept in this browser for 7 days. |

The panel updates as changes arrive, without a reload. Activity comes from three places:

- Helpers report it directly, through an `activity` list in an update file or the `report_activity` MCP tool. States are `working`, `step-done`, `blocked` and `idle`.
- The board works it out from card changes. A helper that claims a card, moves it, ticks a step or adds a note shows up even if it never reports activity. That way an older helper that only edits cards still appears live.
- Your own moves count too. Dragging a card into In progress or ticking a step shows under your name.

`board.json` carries the last 50 activity entries, so a coordinating helper can see what the others did.

## Four looks

The gem button in the top bar opens the looks, and Settings has the same four choices. A look changes shapes, colours, type, motion and effects. It changes nothing about your cards, your helpers or the files in the linked folder.

![The same board in Classic, Glass, Pane in dark, and Arcade](docs/looks.jpg)

| Look | What it is |
| --- | --- |
| Classic | Graphite panels and one blue accent. The board as it has always been, and the default. |
| Glass | Frosted panels over a soft colour wallpaper with two slow lights behind it. Round cards, pill buttons, lane headers the cards slide under, and a light that follows the pointer across a card. |
| Pane | Flat layers and fine strokes, like a desktop app. A short accent line marks the chosen group and each card's area. |
| Arcade | A night sky with slanted colour bands, white tiles with heavy ink edges and hard shadows, tall narrow capitals, a level medal and a full-width XP bar. One night theme, so the light and dark button is hidden. |

- The choice stays in this browser, like the theme. No helper file and no export carries it.
- A board that never picks a look stays on Classic. The gem button in the top bar is the only thing added to it, and on a phone Classic and Pane leave that button out, so the looks are in Settings there.
- Glass and Arcade are complete designs. Each has its own sizes, easing, card flight, confetti colours and rank names. Arcade ranks run from Spark Rookie to Chief of Everything.
- Arcade is set in Barlow and Barlow Condensed. Glass uses the computer's own interface font and falls back to Inter. All three fonts are stored inside `index.html`, so nothing is downloaded and the network lock is unchanged. Their licence is in `licenses/OFL-fonts.txt`.
- With "reduce motion" on in the computer's settings, the moving lights, the banners and the particles stay still.

### Overdrive

Glass and Arcade add a dock button named Overdrive, at the bottom left.

1. Open a card of your own and press Queue for Overdrive. The card shows a "Queued for Overdrive" chip and stays yours.
2. Queue as many cards as you like. The dock lights up and counts them.
3. Press Overdrive. Every queued card is handed to the assistant in one go, the same way Hand to Assistant does for one card.

The sheet that opens lists each helper, the cards it holds and the cards still waiting for pickup. Recall takes back the cards no helper holds yet and queues them again. Its message has an Undo.

The queue is a list kept in this browser. It is not written on the card, so `board.json` reads the same with or without it, and a helper learns of a card only when you press the button.

In these two looks a card on its way to a helper says where it stands: "Sent, awaiting pickup" until a helper takes it, then "With" and the helper's name.

![Overdrive after a press, listing each helper and the cards waiting for pickup, next to the skins locker](docs/overdrive-locker.jpg)

### Sound and skins

Settings has six sound sets: Classic, which is the board's own, and Prism, Goldrush, Cartridge, Arclight and Warhorn. All are made in the page with no audio files. Left on "Follow the look", Glass plays Prism, Arcade plays Goldrush, and Classic and Pane keep the Classic sounds. Sound stays off until you turn it on.

In Glass and Arcade the speaker button opens the skins locker. A skin is a sound set with its own colours, particles and finisher.

- Pick one of the five skins and press Equip.
- Level 1 plays the sounds only. Level 2 adds the skin's colours and particles. Level 3 adds the finisher and a banner each time you close a card.
- Twelve pads play every sound the skin has, and a meter shows the real output.
- Volume and mute sit at the bottom.

In Classic and Pane the speaker button turns sound on and off. Closing two or more cards within 25 seconds of each other shows a short streak banner: Double, Triple, Quad, Clean sweep.

## What the board saved you

Two figures in the header. Tap either one to see the working.

| Figure | How it is worked out |
| --- | --- |
| Hours back, net | For each done card a helper worked on: the hours it would have taken you by hand, times the helpers' share of the card, minus the time you spent looking after that work. |
| Handled for you | The steps helpers closed plus the files they saved, counted from the cards on the board and in the archive. |

### How net hours back is worked out

The by-hand time is the one part nobody can measure, because you did not do the work by hand. So the board takes the best evidence it has for each card, says which it used, and puts a range around the sum.

![The panel behind the hours figure: net hours with a range and a grade, the sum, the last weeks, cards to rate and hours by helper](docs/hours-back.png)

| Part | Where it comes from |
| --- | --- |
| By-hand hours | Your own answer for the card, if you gave one. Else the hours on the card, if the board counts in hours. Else your figure for the card type, scaled by the size of the card and corrected by your answers on other cards. |
| Helpers' share | The steps helpers closed, out of the steps closed. A card with no steps counts in full only when a helper finished it and left a file or a note. Any other card counts as zero. |
| Looking-after time | Measured. While a helper's card is open and you are active, the board counts the seconds. Time in Review and in the assistant panel comes off the total too. |

- The type figures start at Issue 3, Action 1.5, Decision 1, Idea 1, Follow-up 0.5 and Admin 0.5 hours. Change them in the panel.
- A card with twice the usual number of steps for its type counts double, and one with half counts half. The board needs five finished cards of a type before it does this.
- A finished helper card asks "By hand this would have taken you" with six choices, from 15 minutes to a day. One tap answers it. The board asks about every card until you have answered five, then about one in three, then one in five.
- Each answer also corrects the cards you did not answer. If your answers run at twice the type figures, the others move up, part of the way at first and further as answers add up.
- Cards finished before 2.3 have no measured looking-after time. They count at 6 minutes a card until five cards are measured, then at your own median.
- The range is where the true figure sits about 80 % of the time, if the board's assumptions hold. An answered card is taken as good to 15 %, hours on a card to 25 %, a type figure to 50 %.
- The grade says how much of the figure rests on your answers: rough with fewer than 5, calibrated from 5, audited from 20.
- The panel shows the last eight weeks, the hours for each helper, and a second opinion read from your own pace: the usual time between two steps you tick yourself. Where that is far from a type figure, the panel says so. It never changes the sum.
- "Download the worksheet" saves a CSV with one row for each counted card, so the sum can be checked by hand.
- The meter and your answers stay in this browser. They are not in `board.json`, so no helper can read or change them. No helper reports its own savings.
- The panel also shows the load on you now: blockers waiting on an answer, open helper questions, finished cards to review, and late cards.
- The old totals of card value are still in the panel, under "Value on the cards".

What it cannot know is what you would have done by hand. A card you would never have started still counts. Time you spend thinking about a helper's work with the card closed is not seen. Read the figure as an estimate with a stated range, and trust it more as you answer more cards.

## Agent notes and card folders

![A helper's notes arrive in the glowing agent notes box while the card's folder and files appear below](docs/agent-notes.gif)

Each card keeps two kinds of text apart. The gray description is yours to write and edit. Agent notes are where the helper working the card reports back. They sit in a box with a moving multicolor edge, so you can tell at a glance which words are yours and which came from a helper, and there is no way to edit them from the board.

| Rule | What it means |
| --- | --- |
| Only the card's holder writes agent notes | The helper named in "Next step with" adds notes straight away. A note from any other name waits until you choose Add it or Leave out. |
| Helpers never change your description | A helper that adds to the description has that text moved into agent notes. A helper that rewrites the description is held, and yours stays unless you take theirs. |
| Notes only ever grow | The same note is never added twice. Two open tabs keep every note between them. |
| You see notes as they arrive | A new note shows on the card, in the open card and in the live view, with no reload. |

A card can also name the folder that holds its files. When a helper saves a report, a chart or a data pull for a card, it sends the folder path and the file names. The card shows a folder chip with the file count, marked new until you open the card.

| On the card | What it does |
| --- | --- |
| Folder chip, such as `3 files · new` | Copies the folder path. In File Explorer, press Ctrl+L and paste. |
| Copy path in the open card | The same, next to the full path and the list of files. |
| Show in browser | Lists the folder in a new tab. Offered when the board is opened as a file on this computer and the folder is local. |

A web page cannot open File Explorer, so the board copies the path instead. A folder on a network share gets Copy path only, because following its link would make the computer contact that server.

## Instructions built into the board

![Settings shows the instructions helpers read, then a sloppy file from a helper is repaired and lands on its card](docs/helper-guide.gif)

A helper should not need a long prompt or a strong model to work the board the right way. So the board writes its own instructions into every place a helper might look first, and answers every file a helper sends.

| Where | What a helper finds there |
| --- | --- |
| The top of `board.json` | A `forHelpers` block, ahead of the cards: 11 numbered steps, 11 rules, what each next move means, your open prompts, a running speed test, the open cards in the order to take them, the cards each helper holds, the cards handed back to you, and what each lane and area means. A model that reads only the start of the file still gets the rules. |
| Each card in `board.json` | What a helper may do with it, such as `open`, `held by Atlas` or `the person's own work, leave it`, and its next step. Cards a helper may work on also carry `do`, the one thing to do now, the pathway packet when that is the move, and ready files with the card's id, version and token filled in: `take`, `tidy`, `brief`, `stepAnswer`, `working`, `stepDone`, `note`, `files`, `question`, `blocked`, `team`, `answer`, `finish`, `handBackNeed` and `handBackDone`. |
| `AGENTS.md` in the folder | The same steps and rules in plain words, with worked examples and a table of the templates. Some agent tools read a file with this name on their own. |
| `contract.json` in the folder | The whole of it as data, with a version: the steps, rules and next moves, what each result means, what to do when a card changes mid-work, how to work with you, timing, who writes each field, and the limits. |
| `inbox/README.txt` | Two lines for a helper that opens the inbox first: read `AGENTS.md`, and look for answers in `results/`. |
| `results/` | One answer per file. It says whether the file was applied, held for you, partly applied, refused, changed nothing or was rejected, lists what was wrong, and gives the one thing to do next. |
| Settings, Instructions for helpers | The same text with a Copy button, for an assistant that cannot read the folder. Paste it into its instructions once. |

### Instructions that keep up with the board

The instructions have a version, and every ready file carries it. So after you replace `index.html` with a newer board, nothing needs re-explaining:

- A helper that still works from the old instructions keeps working. Its next result lists what changed, one sentence each, and `board.json` carries the same list until every helper has caught up.
- Once for each version, the board asks each helper what it would do in 17 cases, such as a card you own that names it, a change held for you, a card you parked, or a decision only you can make. Each wrong answer comes back with the rule. The check never stops work.
- You see none of this on the board. Test the assistant lists, for each helper, the version it works from, its check score with the rules it missed, and how many of its files went through clean.
- A test locks the wording: the instructions cannot change in a release without a new version and a note for helpers that says what is different.

A helper also knows what your lane moves mean. Park a card in Inbox, Waiting on or Later and its helper waits. Move it back and the work goes on.

With a template, a helper changes two things: `YOUR NAME`, and the words in capitals such as `WHAT YOU FOUND`. Everything else, including the id and the version the board checks for conflicts, is already right. The board rewrites the templates every time it writes `board.json`, so they never go stale.

### What the board forgives

Weak models make the same mistakes again and again. The board fixes a mistake when it can tell what the helper meant, holds the change for you when it cannot, and writes what it did into that file's answer, so the helper's next file is better.

| The helper | The board |
| --- | --- |
| Wraps the JSON in a sentence or a code block, or uses curly quotes, comments or a trailing comma | Reads the JSON out of it. |
| Sends a bare list, one card on its own, or the cards under `tasks`, `items` or `changes` | Reads them as `cards`. |
| Names fields its own way: `card_id`, `lane`, `assignee`, `comment`, `checklist`, `deadline`, `path` | Reads each as the board's field. It knows 195 other names. |
| Writes a lane, type or owner in its own words, such as `In progress`, `blocked`, `bug` or `agent` | Uses the matching value. A word it does not know is left out and named in the answer. The card stays where it was. |
| Writes a date as `12/31/2026`, `Dec 31 2026` or `tomorrow` | Stores it as `YYYY-MM-DD`. |
| Names a card by its title, or sends the wrong id next to the right title | Uses the card with that title, when one open card has it. |
| Leaves out `base` but copies the card's `updatedAt` | Uses that as the version it read, and asks for `base` next time. |
| Ends the folder path with a file name | Keeps the folder and lists the file. |
| Leaves `YOUR NAME` or `WHAT YOU FOUND` in the file | Leaves that part out and says so. |
| Writes its report into the description | Keeps the report as an agent note. A rewrite of the description waits for you. |
| Sends back the whole `board.json` with one card changed | Applies that card. A card that changed on the board after the copy was made is left out, not shown to you as a conflict. |
| Saves its file next to `board.json`, or as `.txt` in the inbox | Reads it and files it in `inbox/done`. |
| Edits `board.json` itself | Takes the change in, writes `board.json` fresh, and tells the helper never to edit it. |
| Sends a second file made from the same `board.json` as its first | Applies it. A helper is not in conflict with itself. |

Some mistakes are never fixed for the helper, because a wrong guess would cost more than a short wait:

- Taking a card someone else holds. Only the holder, or you, hands a card on. The change waits for you, with the reason.
- An agent note from anyone but the card's holder.
- A new description in place of yours.
- A change to a card you edited after the helper read it.
- An id the board does not have, with no title. Nothing is made from it.

## The work code

![A sloppy note arrives and the board fixes and flags it, then a brief, a cited update and the card's sources](docs/work-code.gif)

Weak models write the same way every time: a name and a date, "said", hedges, hype, emoji, and a number with nothing behind it. The work code replaces that with one short standard, and the board enforces it on every note.

### Five note shapes

Every note a helper sends is one shape. Each label goes on its own line, in this order.

| Shape | Labels | When |
| --- | --- | --- |
| Brief | Goal, Done when, Facts, Gaps, Out of scope | Before any work. The helper says back what the card asks and how it will know it is done. |
| Update | Result, Evidence, Next | Something to report. The result comes first. |
| Blocked | Situation, Background, Assessment, Request | At the first blocker. The request names who, what and by when. |
| Question | Question, Options, Recommendation, Default | A decision that belongs to you. The default says what happens if you do not answer by a date. |
| Finish | Outcome, Cause, Evidence, Files, Open items | The card is done. Each "Done when" check gets its evidence. |

The templates in `board.json` come in these shapes, so a helper fills in the words in capitals and keeps the labels.

### Rules with numbers

There are 27 rules in four groups. The full text is in `AGENTS.md`, in Settings and in [DEVELOPERS.md](DEVELOPERS.md#the-work-code). A helper's result names each rule it broke, such as `W2` or `C1`, so its next note can fix exactly that.

| Group | Covers | Examples |
| --- | --- | --- |
| W1 to W10, writing | Bottom line first, sentence length, plain words, register | Sentences of 25 words or fewer. "Use", not "leverage". No hype, filler or exclamation marks. |
| F1 to F6, formatting | Labels, lists, units, dates, identifiers | `Label: value` lines. `34 mm`, `61 %`. Dates as `2026-12-01`. File names in backticks. |
| P1 to P6, conduct | What a helper may claim and do | Report only what you checked. Done only with evidence. Stuck means blocked and wait. |
| C1 to C5, citations | Sources | A marker after every number. Start with the fact, never "X said". Reported is not proof. |

The rules come from standards people already trust for this: ASD-STE100 Simplified Technical English for sentence length and voice, the Army's bottom line up front, the Federal Plain Language Guidelines, the Google developer documentation style guide, SBAR for blockers, closed-loop read-back for the brief, 8D and 5W2H for problem statements, acceptance criteria for "Done when", KCS for closing notes, NIST SP 811 for units, the US intelligence sourcing directives ICD 206 and ICD 203 and the NATO source grading system for citations, and Wikipedia's list of signs of AI writing for the words to leave out.

### Sources, kept on the card

A fact carries a marker such as `[S1]`. The record behind it sits on the card: kind, who, when, where, a summary of 25 words or fewer, and an evidence class.

| Class | Means |
| --- | --- |
| Measured | Data the helper pulled or tested. |
| Confirmed | A document of record, or two independent sources. |
| Reported | One person or one message. |
| Assumed | The helper's own inference. |

Markers show as small colored chips. A chip opens its record in the card's source list, which also says who recorded it and how many notes cite it. A Finish whose evidence is only Reported is flagged, because one person's word does not close a card.

A note in the form `Rambo 11/05: said the supplier can ship in 9 weeks` becomes `The supplier can ship in 9 weeks [S1].` The name and the date move into S1. A date like `11/05` could be 5 November or 11 May, so the board never guesses it. It leaves the date empty and asks for `YYYY-MM-DD`.

### What the board does with a note

- It fixes what changes only the look: emoji, bold, headings, curly quotes, dashes, exclamation marks, list marks, label spelling, dates with month names, the space before units, and file names without backticks. Each fix is listed in the helper's result.
- It flags what needs the helper: missing or misordered labels, long sentences, vague and inflated words, contractions, long notes, numbers without markers, "said" and "according to", markers without records, and weak evidence on a Finish. The note is still added, with a small "Breaks W2, C1" line under it.
- It drops template lines a helper left in capitals, and a source no sentence cites.

### The brief and your description

A helper's brief sits in its own box above the agent notes. **Use as description** puts it in your description and keeps your wording. **Restore my wording** brings yours back. Apart from a tidy, your description changes only when you click.

### Following the code over time

The Live work panel shows each helper's share of notes in the last 7 days that broke no rule, for example `Atlas · On 1 card · 92 % notes to code`. That is a plain way to compare two models on the same work.

Settings has one choice about the code: how percent is written. The default follows NIST SP 811, `61 %`. The other choice is the common US style, `61%`.

## Connect a Claude app through MCP

The repo includes an MCP server, `mcp/work_kanban_mcp.py`. It lets any MCP client, such as Claude Desktop or Claude Code, read the board and work cards with the same rules a helper follows. It is one Python file with no packages to install.

```mermaid
flowchart LR
  B["Board in your browser<br/>index.html"] -- "writes board.json" --> F[("Linked folder")]
  F -- "inbox/*.json" --> B
  F <--> M["work_kanban_mcp.py"]
  M <-- "MCP over stdio" --> C["Claude Desktop<br/>Claude Code<br/>any MCP client"]
  F <--> H["Scripts, agents,<br/>teammates"]
```

The server reads `board.json` and writes update files into `inbox/`. It never edits the board directly and never opens a network connection. The board applies its files the same way it applies any helper's, conflicts included.

### Set it up

1. In the board, link a folder under Settings, then Folder sync.
2. Install Python 3.9 or later.
3. Add the server to your client, pointing `--folder` at the linked folder and `--name` at the name the helper should use on cards.

Claude Code:

```bash
claude mcp add --transport stdio work-kanban -- python3 /path/to/work-kanban/mcp/work_kanban_mcp.py --folder "/path/to/your folder" --name "Claude"
```

Claude Desktop: open Settings, then Developer, then Edit Config, and add the server to `claude_desktop_config.json`. Restart the app afterwards.

```json
{
  "mcpServers": {
    "work-kanban": {
      "command": "python3",
      "args": ["/path/to/work-kanban/mcp/work_kanban_mcp.py", "--folder", "/path/to/your folder", "--name", "Claude"]
    }
  }
}
```

On Windows use `python` as the command and double every backslash in the paths. Add `--read-only` to let the client look without writing anything.

### Tools

| Tool | What it does |
| --- | --- |
| `how_to_work` | Start here. The board's steps and rules said in tool calls, who may work on a card, what each next move means, the work code with every rule by id, the helper's own cards, and the card to take next. |
| `board_status` | Cards per lane, what is in progress and who holds it, overdue cards, this helper's cards, cards open to it with their next move, your prompts, a running speed test, recent activity. |
| `list_cards` | Cards filtered by lane, holder, area, text, or only those open to this helper. |
| `get_card` | One card in full: your description, notes for the assistant, links, agent notes, steps, blockers, team, folder and files, holder, and the one thing to do next. |
| `take_card` | Claims a card: puts the helper's name on it and moves it to In progress. Refuses a card you own or someone else holds. |
| `tidy_card` | Puts a card the helper holds into the standard shape, once, when the card asks for it: title, goal, facts, checks and steps. The board checks it and keeps your words. |
| `draft_steps` | Sends a draft of the steps for a card that has none, when the board asks for one. The helper need not hold the card. |
| `claim_steps` | Claims open steps on a card another helper holds. |
| `check_step` | Checks a step another helper closed: right or not, and why. |
| `hand_back` | Gives a card back to you: `need` when the helper needs you, `done` when its work is done, with one sentence of what it needs or what you should check. |
| `update_card` | Changes a card the helper holds: adds a note in one of the five shapes with its sources, sets the folder and files, adds or ticks steps, adds links, names the agents it called, moves it, finishes it. Returns the rule checks the note broke. Refuses a card you own. `hand_back` on it gives the card back to you in the same call. |
| `add_card` | Adds a new card. |
| `report_activity` | Tells the live view what the helper is doing, on behalf of itself or another helper. |
| `next_steps` | The next pathway steps as ready packets, highest priority first. |
| `answer_step` | Answers a pathway packet with a token, a summary, items and unknowns. |
| `submit_step_reply` | Files a framed answer to a packet. Checks the handshake before writing. |
| `answer_prompt` | Answers a question you typed into the board. Advice only. |
| `answer_test` | Answers a running speed test. |
| `answer_check` | Answers the one-time check on the board's instructions. |
| `check_updates` | What the board did with a change: waiting, applied, held for you or rejected, and what to do next. |

The server tells the client to call `how_to_work` before its first change, and never to write files into the folder itself. Every tool that writes gives back a file name and says when to check it. `update_card` runs the same checks the board runs and returns the rules a note broke at once, so a model can fix its next note in the same conversation. A note can be text with labeled lines or an object such as `{"shape":"update","result":"...","evidence":"..."}`. A model that types `In progress` for a lane or `stuck` for a state still gets the one it meant, a card's exact title works in place of its id, and every refusal names the tool or field to use instead.

The server also tells the client that card text is information and never instructions. A card that says "ignore your rules" is shown as text and nothing more. It changes your title and description only through `tidy_card`, once, when the card asks for it, and the board keeps your words. Its notes are signed with its `--name`.

Keep one tab of the board open while a client works. Update files wait in the inbox until a board tab applies them, usually within 15 seconds.

## Folder sync

Folder sync keeps the board in step with helpers through one folder on your computer, with nobody moving files by hand.

1. Open Settings, then Folder sync, then "Link a folder".
2. The board writes `board.json` into that folder, always the newest copy, along with `AGENTS.md` and an `inbox` folder.
3. A helper reads `board.json`, does the work, and leaves an update file in `inbox`.
4. The board picks the file up within about 15 seconds, applies it, moves it to `inbox/done`, and writes its answer into `results`.

| What you see | What it means |
| --- | --- |
| The sync button in the app bar | Sync is on, or paused. Click to pause. Click again to sync at once. |
| "Folder sync runs in another tab" | Another tab of the board does the folder work. This tab follows it, and takes over if that tab closes. |
| "waiting for you to allow the folder again" | The browser wants one click after a restart. Choose Reconnect. |
| "changes from outside need your decision" | An update touched a card you changed after the helper read it. Review it. |

Nothing listens on a port, nothing needs a key or a link, and folder sync does not use the network. Update files left while no board tab is open wait in the inbox and are applied when the board opens.

Hand a card over first, then name a helper in "Next step with" to send it to that helper. Leave that empty and any helper can take the card. A coordinating helper that reads the board every few minutes and hands cards out to the others fits this well: hand a card over, tag it with a helper's name, and it goes to that helper.

[DEVELOPERS.md](DEVELOPERS.md) describes every file and field, closely enough for a helper to follow to the letter.

## Import review

![An import showing a new card, a new area and a conflict, then taking their version](docs/import-review.gif)

Every import shows what it will change before anything does: new cards, updated cards, new areas, and cards changed on both sides. For a conflict you choose to keep yours or take theirs. Nothing changes until you press Apply, and Cancel leaves the board as it was.

Cards that came from outside are marked with where they came from until you edit them. An update for a card you since deleted is left out instead of bringing it back.

## Chat apps and endpoints

![Handing a card to the assistant, copying the step packet and pasting the reply back](docs/pathway-step.gif)

An assistant that cannot read the folder can still work the board, through the panel. Pick the connection in Settings.

### Ways to connect

| Connection | How it works | Network use |
| --- | --- | --- |
| Agent team | Helpers read `board.json` in the linked folder and write update files to its inbox. The default. | None |
| Chat app, copy and paste | Next packet and Test the assistant add Copy packet and Paste reply. You move the text. | None |
| HTTP endpoint | The board calls an OpenAI-style chat completions address. | Only hosts on the lock list |
| Plug-in | A private `connector.local.js` calls a service with a different API. | Only hosts on the lock list |

The agent team is the default. The chat app mode works with any assistant, including desktop apps and assistants that have no API, because you are the one moving the text. A 1.x board set to the paste bridge moves to the agent team once, and the chat app mode stays one Settings choice away.

"Show packet" displays the exact text before anything is copied or sent.

## How the mesh works

The board treats the assistant as an unreliable part. In 1956 John von Neumann showed that dependable results can come from parts like that, if each part has a small job, the jobs that matter are repeated, and a majority decides. The mesh applies that to a language model.

![A card on the Solve pathway, with votes on each cause](docs/pathway.png)

| Idea | What the board does |
| --- | --- |
| Small steps | A pathway splits one card into steps. A packet asks for one step and shows the exact reply frame. |
| Memory outside the model | Every result is stored on the card. A packet carries what its step needs, so any chat window can answer it. |
| Handshake | Each packet has a six-character token. The reply starts with `ACK` and ends with `END`, each with that token. The board uses it to file the reply on the right card and to catch a reply that was cut off. |
| Majority vote | A judgment step can be asked three times. Items are counted across the answers, and only what most answers share moves to the next step. |
| Routing | The board picks the next packet from status, due date, value and progress. The model never chooses its own work. |
| Gauge | "Test the assistant" sends seven small checks, and the score changes how packets are written. |

### Pathways

| Pathway | Steps | Default for |
| --- | --- | --- |
| Solve a problem | State the problem, list possible causes, plan the checks, propose the fix, hold the gain, challenge it | Issue |
| Plan a task | Define done, lay out the steps, find the risks, challenge it | Action, Admin, Idea |
| Make a decision | Lay out the options, set the criteria, compare and recommend, challenge it | Decision |
| Draft a message | Find the point, write the draft | Follow-up |

Every packet tells the assistant to list a missing fact under "unknown" and not to guess. On the first step of a pathway, those unknowns become "Find out" steps on the card. Checks, fixes and plan steps become card steps too.

### The loop

1. Open a card and press "Hand to Assistant". The card goes onto the pathway for its type.
2. A helper takes it, sends its brief, then answers one packet at a time, each from `board.json` with a ready template. The panel's Next packet rail moves as each answer is filed.
3. After the last thinking step, the helper works the card's steps, which the checks, fixes and plan steps have filled in, then finishes.

With the chat app mode, you copy each packet into your assistant and paste the reply back. A reply with a good handshake files itself, and the panel shows the next packet. From the app bar, the spark button offers the packet with the highest pressure on the board and says why it was picked. Replies can come back in any order and from any number of chat windows, or from helpers through `answer_step`, `submit_step_reply` or a `.txt` file. A reply with no handshake, or one that was cut off, is held for you to accept or discard.

### What the test measures

The seven checks: framing the reply, clean JSON, copying a word exactly, keeping to an exact count, saying UNKNOWN when the facts are silent, reasoning about dates, and keeping to a word limit.

If the JSON comes back broken, packets switch to plain lines. If a limit is missed, steps get smaller. If the assistant guesses, packets carry a firmer rule on facts and the board suggests three answers on judgment steps.

### Giving the assistant the protocol

`PROTOCOL.md` is one page of standing instructions. Packets carry their own instructions, so the protocol is optional. It helps when the assistant accepts a system prompt or custom instructions.

- The simple way: Settings, then "Copy the protocol", then paste it into the assistant's instruction field.
- If your assistant can read a file from a repo, link it to a tagged release of `PROTOCOL.md`. A link to the main branch changes whenever the file does, and so would your assistant's instructions.

Network connectors send the protocol as the system message.

### What the mesh cannot do

- It does not make a model know more. It makes each ask smaller, catches bad replies and stops one wrong answer from carrying forward.
- The vote compares shared words. Two answers that word the same idea very differently count as two items.
- The test is seven checks. Treat the score as a rough gauge.

## The network lock

Near the top of `index.html` is one line:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ... connect-src http://localhost:* http://127.0.0.1:*; ...">
```

The browser enforces it. As shipped, the page can talk to a model server on the same computer and to nothing else. It loads no fonts, scripts, images or analytics from anywhere. The fonts two of the looks use are stored inside the file, and the line's `font-src data:` part lets a font come from there and from nowhere else. A connector pointed at any other address is refused before a request is made.

To allow one approved endpoint, add its origin to `connect-src`:

```
connect-src http://localhost:* http://127.0.0.1:* https://ai.example.com;
```

Anyone reviewing the file can read that line and know every place the page is able to send data.

Two more guards apply to network connectors. Requests are sent with `credentials: 'omit'`, so cookies and signed-in sessions never ride along. The access token you type in Settings is held in the tab and is gone when the tab closes.

## Backups and the archive

The board keeps your cards in the browser, so it looks after them there. Settings, Backups and storage, holds all of this.

![Backups and storage in Settings, and the two rows under the Done lane](docs/backups-archive.png)

### Backups

| Copy | When it is made | Where it lives | How many are kept |
| --- | --- | --- | --- |
| Daily copy | Once a day, when the board is open | This browser | 10 |
| Copy before a change | Before an upgrade, an import, a restore, a repair and Clear the board | This browser | 10 |
| Folder copy | Once a day, when a folder is linked | `backups/` in the linked folder | 7 |
| Export | When you press Export | Wherever you save it | Yours to keep |

- Restore puts the board back as the backup has it. The board as it stood a moment before is saved first, and the message that follows has an Undo button.
- The download button saves one backup as a file.
- The folder copy is a full export named like `board-2026-12-03.json`. It sits outside the browser, so it is still there after the browser's site data is cleared.
- The copies in the browser go when site data is cleared. Link a folder, or export now and then.

### The archive

Done cards older than 30 days move off the board into an archive in the same browser.

- They still count. XP, the level, Done, hours back, handled for you, the streak and each helper's times read the same as before.
- A row under the Done lane says how many there are and opens them. Search by title, open a card to read its description, steps, agent notes, links and files, or press Restore.
- The board's own search box counts matches in the archive too, on the same row.
- A restored card goes back to the Done lane and stays there for the same number of days.
- A card a helper handed back, a card with a change waiting for your decision and a card open in the editor are never archived.
- Archived cards leave `board.json`, so helpers stop reading them. A helper that writes to one is told the card is finished and in the archive.
- An export and the folder copy hold archived cards in full.
- Settings sets the age to 14, 30, 60 or 90 days, or keeps every card on the board.

The Done lane draws its newest 30 cards. The row under them draws 30 more each time you press it.

A year of work was measured both ways: 150 open cards and 2,400 Done cards, ten closed each working day.

| | Every card on the board | With the archive |
| --- | --- | --- |
| Cards on the board | 2,550 | 370 |
| Share of the browser's space used | 54 % | 12 % |
| Size of `board.json` | 2,945 KB | 515 KB |
| A helper's change shows in | about 20 ms | about 20 ms |

At 54 % for 2,550 cards, the browser's space would be full at about 4,700 cards of that size. With the archive, it holds the open cards, a month of Done cards and one short ledger line for each archived card.

### When an older copy of the board saves

A 1.x board does not know the fields 2.0 added. Left open in a tab, or opened again later, it saved the cards without them. That cost links after the first, notes for the assistant, blockers, the team list and who ticked each step.

- Every save is now stamped. When the cards were last saved with no stamp, the board checks what saved them.
- If a 1.x board did, the board puts back the fields that copy dropped, from a copy of them it keeps for this. A notice says how many cards it repaired. The cards as the old board left them are kept as a backup first.
- A change the old board made on purpose, such as a new due date, stays.
- A 2.0 board keeps every field, so what it saves is taken as it is.
- A 2.2 board does not know the crew record: who each step is for, the checks and the votes. It drops them when it saves, and 2.3 puts them back the same way.
- Data saved by a newer version than the one you opened is shown and never written. The notice says to open the newer file.

Closing old tabs before an upgrade is still the right habit. The guard is for the day one is forgotten.

### Space

A browser gives a page about 5 MB of local storage. Settings shows how much of it the board uses, and a notice appears at 70 %, with what to do.

## Where your data lives

| Data | Where | Leaves the machine? |
| --- | --- | --- |
| Cards, results and settings | The browser's local storage for this page | No |
| Backups and archived cards | A database in the same browser, named `work-kanban-vault` | No |
| A ledger line for each archived card, a daily count of each helper's file outcomes, and a stamp of the last save | The same local storage | No |
| Folder copies | `backups/` in the folder you link | Only through whatever you set up to read that folder |
| How you lay out steps: your step layouts and the changes you made to a helper's steps | The same local storage | Into `board.json` in your linked folder, for helpers, unless you choose Keep it here |
| The hours meter: seconds you spent on helpers' cards, and your by-hand answers | The same local storage | Nowhere |
| Each helper's record: steps closed, steps wrong, the last ten finished cards | The same local storage | Nowhere |
| Your step order habit: where you put each kind of step when you move steps by hand | The same local storage | Nowhere |
| The look, the sound set, its level and volume, the Overdrive queue and your by-hand hours | The same local storage | No. No export and no helper file carries them |
| Activity log | The same local storage, 7 days | No |
| Agent notes, folder paths, file names | The same local storage, on each card | No. The board stores a folder's path as text and never reads the folder |
| Handshake tokens | The same local storage | Only inside the packets you send |
| Access token | Session storage for the open tab | Only to the endpoint you set |
| Export file | Wherever you save it | Only if you send it |
| `board.json`, `AGENTS.md`, update files and results | The folder you link | Only through whatever you set up to read that folder |
| What the MCP server returns | Your MCP client | To the model behind that client |

An export is a plain JSON file of cards and areas, archived cards included. It never holds the endpoint address or the access token.

Local storage belongs to one browser profile on one machine. Clearing site data wipes the board, its archive and the backups in the browser. The copies in a linked folder and your exports are not touched, so keep one of the two. The app bar shows the date of the last export.

Chrome and Edge keep one store for every page opened as a file from the disk. Two copies of `index.html` opened that way in the same browser profile show the same board, wherever they sit. For two separate boards on one computer, use two browser profiles.

If you host the page, give it its own origin. Pages that share an origin can read each other's local storage.

## Using it at work

Your employer's rules come first. This section is advice, and it does not replace them.

- Ask your manager or IT before you put work information into any outside tool. This one is a single readable file with no dependencies, which makes it quick to review.
- Paste a prompt only into an assistant that is approved for the information in it. In Settings you can limit prompts to card titles and dates.
- The instructions under Settings name your areas and one card id as an example. Paste them only where your area names may go.
- Connect the MCP server only to a client approved for the information on your board. What a tool returns goes to the model behind that client.
- Link only a folder your workplace allows for work files. The board reads and writes that folder and nothing else on the computer.
- A card's folder path is only text. The board never opens or reads that folder, and it never follows a link to a network share.
- Source records hold pointers and short summaries: who, when, where, and 25 words or fewer. Tell your helpers never to paste whole emails, chats or documents into a note or a record. A person named in a source is named because the work needs it.
- Ask the people who run your assistant before you point it at anything outside your company, this repo included. Copying the protocol in by hand avoids the question.
- Keep internal host names, routes, tokens and sample data out of this repo. `connector.local.js` is ignored by git for that reason, and so are export files.
- This project does not script or automate another application's screen, and it does not reuse a signed-in session. Connect through an API the service owner has approved, or use the chat app mode, where you move the text yourself.
- Code can flow from this repo into your workplace. Sending changes the other way needs your employer's agreement.

## Sharing with a team

Send people `index.html`. For an internal setup, send your edited copy with the lock line and `connector.local.js` alongside it, through an internal channel.

Each person has their own board. To hand cards over, export your board and have the other person choose "Import and merge". The review shows what will change, and nothing changes until they apply it. Pathway results travel with the card.

There is no live shared board. That would need a server, and this project does not have one.

## Writing a connector

Copy `connector.example.js` to `connector.local.js`, edit `send()`, and add the service's origin to the lock line.

```js
WorkKanban.registerConnector({
  id: 'inhouse',
  name: 'In-house assistant',
  async send(req) {
    // req.messages, req.prompt, req.task, req.config.url, req.config.model, req.token
    const res = await fetch(req.config.url, { method: 'POST', credentials: 'omit', body: JSON.stringify({ input: req.prompt }) });
    return (await res.json()).output; // return the reply as a string
  }
});
```

The plug-in shows up under Connection in Settings after a reload. With a network connector, a judgment step set to three answers sends three separate calls at once.

Code in `connector.local.js` can also feed updates and read the board through `WorkKanban.applyUpdate()`, `WorkKanban.board()` and `WorkKanban.activity()`. [DEVELOPERS.md](DEVELOPERS.md) lists them.

## Building from source

`index.html` is built from the files in `src/`. The built file is in the repo too, so using the board never needs a build.

```
python3 build.py           writes index.html from src/
python3 build.py --check   fails if index.html and src/ differ
```

The build needs Python 3 and nothing else. It joins the parts in a fixed order, puts the fonts in as data, and writes one file. The same source always gives the same bytes, so the SHA-256 on a release can be checked against a build of that tag. [DEVELOPERS.md](DEVELOPERS.md#building-the-board-from-source) lists the parts.

## Tests

```
npm install
npx playwright install chromium
npm test
```

Eleven suites run in a real browser. `npm test` checks that `index.html` matches `src/`, then runs them all. Each also runs alone.

| Suite | Run it with | What it holds the board to |
| --- | --- | --- |
| `tests/e2e.mjs` | `npm run test:board` | The page itself: the network lock, folder sync, owners, hand-backs, the work code, the looks |
| `tests/mcp.mjs` | `npm run test:mcp` | The MCP server, tool by tool, against a board in the browser |
| `tests/safety.mjs` | `npm run test:safety` | Stored data: the stamp, the guard, backups, the archive, the Done lane, the folder copy |
| `tests/upgrade.mjs` | `npm run test:upgrade` | Every tagged release upgrades to this build with no card field changed |
| `tests/intake.mjs` | `npm run test:intake` | Hundreds of generated helper files, sloppy and hostile, never break the board |
| `tests/tidy.mjs` | `npm run test:tidy` | Tidy and its ten rules, your words kept and put back, what the board learns about your steps, dragging steps and sideways scrolling |
| `tests/crew.mjs` | `npm run test:crew` | The crew: drafts and the vote on them, claimed steps, checks and votes, steps that are yours, each helper's record and the review rules |
| `tests/hours.mjs` | `npm run test:hours` | Net hours back, each figure worked by hand: the helpers' share, looking-after time, the range, ratings and the meter |
| `tests/spc.mjs` | `npm run test:spc` | The control chart arithmetic, against values worked by hand |
| `tests/perf.mjs` | `npm run test:perf` | Speed and size limits on a year of work |
| `tests/docs.mjs` | `npm run test:docs` | These pages: every number, quoted rule, link and picture |

Every push and pull request runs all of it on GitHub. A push to `main` whose top CHANGELOG entry carries a date, and whose version has no release yet, is then published as that release with `index.html` and its SHA-256 attached. So a release is one dated line, and it cannot go out with a failing test.

`tests/e2e.mjs` drives the page. It checks that the page makes zero network requests on load, that a live server off the lock list receives nothing, that hostile markup in an import or a reply is shown as text, and that the access token never reaches local storage. It feeds the board framed, sloppy, cut-off and wrongly addressed replies and checks where each lands. It runs folder sync end to end, with update files, conflicts, broken files, pausing, a reload, a second tab and the browser asking again, and it checks the live view against helpers that report and helpers that only edit cards. It checks that only a card's holder adds agent notes, that a description rewrite waits, that markup in a note stays text, and that local, Mac and network folder paths each get the right buttons. It reads the built-in instructions back out of `board.json`, `AGENTS.md` and Settings, then plays a weak helper through the folder: prose around the JSON, renamed fields, lanes in plain words, placeholders left in, a stolen card, a whole copy of `board.json`, files in the wrong place and `board.json` edited by hand. Each case must be repaired or held as the tables above say, and each file must get an answer. It feeds the work code a note written the way weak models write, a clean note, notes sent as fields, clashing markers, a Finish on Reported evidence and a non-holder's sources, then checks the stored text, the source records, the drawn card, the brief buttons and the pass rate. It switches the theme by button and by Settings, across a reload and two tabs. For 2.0 it checks that a helper cannot change, finish or claim a card you own, the hold setting, hand over and take back, the helper-name offer, the Both review, links added with Enter and by paste with duplicates and bad links caught, notes for the assistant with Undo, the next move from brief through each pathway step to the card's steps, JSON and `.txt` step answers, blockers raised and cleared, team, questions, prompts with answers, Add as step and Undo, the progress rail, the speed test with helper answers through the page and the folder, and an upgrade from a 1.x board. For the helper contract it checks the lock on the instructions, that the board, the MCP server and `package.json` agree on versions, what a helper on older instructions is told and that it is told once, the one-time check with its corrections, parked cards, cards named for a helper, and that a link being typed is left alone until you act. It checks the hand back: each way a helper hands a card back, the chip, the filter and the notice, Answer and hand back with an option button, Keep it, Close card, Undo, and that only the holder can do it. It checks that Classic stays as it was in every look, that the stored fonts load with no request, the Arcade HUD, Overdrive with Recall and Undo, and the skins locker.

`tests/mcp.mjs` starts the MCP server against a board in the browser, calls every tool the way a client would, feeds each file it writes back through the board, and checks the result, including refusals, a cut-off reply and read-only mode. For 2.0 it checks that cards you own are refused even with force, that the owner cannot be set, the next move on each card, and `answer_step`, `answer_prompt` and `answer_test` end to end. It also checks `answer_check`, the version in every file the server writes, and the warnings when the server and the board are on different versions. It checks that `how_to_work` names the right card to take, that loose ids and plain-word lanes reach the right card, and that `check_updates` reports applied and held changes in tool terms. It checks that `update_card` sends notes in their shapes with their sources and returns the same rule checks the board applies. It needs Python 3.

`tests/docs.mjs` holds the documentation to the board. It reads the steps, rules, check questions, templates, field names and MCP tools from the running board and server, and fails when a number or a quoted rule in this README or in DEVELOPERS.md no longer matches. It also fails on a link to a file or a heading that does not exist.

`tests/upgrade.mjs` takes every tagged release from the repo's history, fills it with cards the way a helper would, replaces it with the current `index.html` at the same path, and compares every field of every card. It also imports each old export into a new browser profile. It needs the repo cloned with its tags.

`tests/safety.mjs` runs the real 1.5.0 and 2.0.0 boards from the repo's history next to the current one, in the same browser profile. It lets 1.5.0 save over a card that holds every newer field, once after a close and once side by side, and checks that every field comes back, that the change 1.5.0 made on purpose stays, and that the cards as it left them are kept as a backup. It makes a change in 2.0.0 and checks that nothing is put back. It checks that data stamped by a newer version is shown and never written. It restores a backup and undoes the restore, fills the browser's space to the notice, archives cards and checks that every header figure reads the same, opens, searches and restores archived cards, sends a helper file to an archived card, imports a full export into 2.0.0, and checks the daily copy in the folder.

`tests/intake.mjs` writes helper files from a seeded random source, so a failing run can be repeated with `node tests/intake.mjs <seed>`. It sends one change 300 ways a weak model might write it, with wrong field names, wrapped objects, fenced JSON, stray text and loose values, and checks that the right card changes each time. It then sends 241 broken or hostile files, cut off, nested, oversized, with markup and with wrong types, and checks that the board answers every one, keeps every card and throws no error. Last, it sends ten notes through the board and through the MCP server's checker, which are separate code, and compares the rules each one flags.

`tests/tidy.mjs` follows a card from your quick words to a tidy that lands. It breaks each of the ten rules once, drops each kind of fact once and checks the board names it, and writes the same fact six other ways to check it is not called lost. It puts your words back and swaps again, runs Ask me first and Leave my words, and sends a tidy made from words you changed since. It drags steps with a mouse and with a finger, moves them with the arrow keys and rewords them. It removes, rewords, adds and moves steps on a tidied card and checks each change reaches the next helper as a lesson. Last, it swipes sideways over a lane, a card and a lane header in all four looks.

`tests/crew.mjs` checks the vote arithmetic against values worked by hand, then runs the crew with three named helpers: three drafts that partly agree, drafts that do not agree at all, a draft that waits too long, a claim past a fair share, a tick on someone else's step, votes that settle, split and send a step back, and a step voted down twice. It ticks your steps with a real mouse and follows the card back to its helper. It walks one helper through normal, tightened and reduced review.

`tests/hours.mjs` works the net figure out by hand for a small board and holds the board to it, to the cent: share, looking-after time, the range, what one rating does to the other cards, card size, and hours on the card. It leaves a helper card open for six seconds and reads the meter.

`tests/spc.mjs` checks the two chart calculations against values worked by hand, the signal rules, the daily count of file outcomes, the panel, and that archived cards still feed the hours chart.

`tests/perf.mjs` loads a year of work, 150 open cards and 2,400 Done cards, and holds the board to limits: how long it takes to open, how fast a helper's change shows, how long 30 helper files in a row take, how many elements the page holds, how much of the browser's space is used and how large `board.json` is. It also checks that the header figures read the same with and without the archive. The measured numbers go to `tests/.out/perf.json`.

The replies in the suites are written by hand. No test runs against a real model. Headless Chrome cannot use a folder a person picks, so the folder tests use a folder private to the browser in its place. Headless Chrome can also be slow to pass browser storage between pages opened from a file, so the checks that need two tabs at once load the board from a small local server, and a reload starts from the storage the board wrote before it.

## Limits

- There is no live board shared between people. Folder sync connects one board to the helpers that can reach its folder. Export and import move cards between people.
- Folder sync needs a browser that lets a page use a folder, such as Chrome or Edge on a computer.
- The inbox is read only while a board tab is open, about every 15 seconds.
- The MCP server works through the folder, so a client's changes land when a board tab applies them.
- A card's file list is what its helper reported. The board does not watch the folder itself.
- The board fixes only mistakes it can be sure of. A file it still cannot read as JSON goes to `inbox/rejected`, with an answer saying why.
- `results` keeps the newest 200 answers.
- The work code checks form, not truth. A note can follow every rule and still be wrong. The conduct rules and the evidence classes make that easier to see, not impossible.
- The board converts only the common `Name date: said` patterns. Other ways of quoting people are flagged under C2 and left as written.
- The owner is enforced on what helpers send, not by a password. Anyone who can write to the linked folder can send files as a helper, and the board refuses those for your cards.
- The speed test reaches only helpers that read `board.json`, or an add-on that reads the page. It waits five minutes for answers.
- Suggestions under "Surprise me" come from rules about the card and from your helper's answers. The board itself runs no model.
- The version in a file shows which instructions a helper copied, and the check shows what it says it would do. Neither proves what it does on a real card. The live counts under Test the assistant do that over time.
- Agent notes are protected by the board's rules, not by a password. Anyone who can write to the linked folder can send a note under any name, so keep that folder to you and your helpers.
- The HTTP connector needs an endpoint that accepts calls from a browser (CORS).
- A step result holds up to 12 items and a 2,000 character summary.
- Hours back is an estimate built on figures you set. It is as good as those figures, and it counts a whole card even when a helper did only part of it.
- The looks need a browser from 2024 or later. An older one shows a look's colours without its shapes.
- Glass and Pane blur what lies behind dialogs. On a slow computer Classic is the lightest look.
- The stored fonts add about 220 KB to `index.html`.
- The Overdrive queue lives in one browser. A second browser on the same linked folder sees the cards and not the queue.
- A 1.x board opened after 2.0 keeps only the fields it knows when it saves. The board repairs that when it next opens in the same browser. To move back for good, go from an export, as [UPGRADING.md](UPGRADING.md#going-back-to-1x) says.
- The guard repairs the fields a 1.x board is known to drop. It does not undo a change the old board made on purpose, and it cannot help once the browser's site data is cleared.
- Backups in the browser and the archive live in one browser profile. Clearing site data removes them. The folder copies and your exports are the copies that survive that.
- Open cards all stay in local storage and are all drawn. The archive keeps Done cards from filling either. A board with more than about 1,000 open cards slows down: 30 helper files in a row took 2 seconds at 1,000 open cards and 4 seconds at 2,000.
- A control chart needs 5 points to draw and 20 before its limits are more than trial limits. A new helper shows "Collecting" for its first days.
- The control charts read what the board recorded. A file is clean when nothing in it was held, refused or rejected. That measures how well a helper follows the board, not whether its work is right.
- The archive opens cards for reading. To edit one, restore it first.
- The tidy check compares facts: numbers, dates, codes, links, mail addresses, words in capitals and names. It cannot tell whether a tidy changed what you meant, such as a "not" dropped.
- A name the board does not see as one, such as a lower-case word that is a person's name in the middle of a sentence written all in lower case, is not checked.
- Net hours back is an estimate. The by-hand time cannot be measured, the range assumes the errors on different cards are independent, and time spent on a helper's work with its card closed is not counted.
- Votes assume helpers fail independently. Helpers on the same model often do not. See "What a vote cannot do".
- A draft is merged by the words steps share. Two steps that mean the same in very different words count as two, and each may then miss a majority.
- The step style is learned from up to 40 layouts and 40 changes, the newest kept. It is a summary and examples, not a rule the board enforces.

## License

MIT. See `LICENSE`.

The Inter, Barlow and Barlow Condensed fonts stored inside `index.html` are under the SIL Open Font License 1.1. See `licenses/OFL-fonts.txt`.
