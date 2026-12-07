# Ten agents for a Work Kanban board

This folder defines ten agents that work a board together. An assistant that can run agents reads the files here and sets the ten up. Each agent has one job, and the board keeps them in step: it hands out the work, counts the votes and stops at the steps that are yours.

| File | What it holds |
| --- | --- |
| `charter.md` | The rules every agent follows: data, the work loop, finding tools, and what an agent may change about itself |
| `crew.json` | The ten definitions for a program to read: name, mission, moves, steps it claims, and a ready prompt |
| `README.md` | This page: setup for a person and for an assistant, and each agent in words |

## Before you set this up at work

- Ask the owners of your work assistant before you point it at these files. An assistant that reads files from outside your organisation is their decision, not yours.
- Copy this folder into your work environment and use the copy. Do not let an assistant fetch it from the internet while it works.
- Your organisation's data and security rules come first. Where they are stricter than `charter.md`, they win.
- Nothing from work goes back into this folder or into any public copy of it: no names of systems, no addresses, no tokens, no data.
- The agents draft and you send. No agent sends a mail, a chat message or a ticket.
- If you built or changed any of this yourself, check what your employment agreement says about outside projects and who owns them before you use it at work or share it.

## The ten

| Agent | Job | Board moves |
| --- | --- | --- |
| Conductor | Hold cards and keep them moving from Up next to Done. | `take`, `tidy`, `brief`, `work`, `finish`, `draft`, `handBack` |
| Planner | Turn a new card into steps the person would have written. | `draft`, `answer`, `claim`, `work` |
| Finder | Get the facts a card needs, with where each one came from. | `claim`, `work`, `draft` |
| Analyst | Work the numbers and say what they show and how sure that is. | `claim`, `work`, `verify` |
| Maker | Build the thing the card asks for: a document, a sheet, a fix. | `claim`, `work` |
| Writer | Draft every message, summary and write-up, ready for the person to send. | `claim`, `work` |
| Checker | Check work other agents closed, as if the person's name were on it. | `verify`, `draft` |
| Chaser | Keep waiting work from going quiet. | `claim`, `work`, `handBack` |
| Closer | Leave every finished card with its evidence, its files and what was learned. | `claim`, `work` |
| Guard | Stop work that breaks a data rule, before it lands on a card. | `verify`, `handBack` |

Three agents draft the steps of a new card, the Conductor, the Planner and the Checker, so the board has three views to vote on. The Checker, the Analyst and the Guard check steps other agents closed. Run the Checker and the Guard on a different model from the agents they check, if your platform lets you. Agents on one model tend to make the same mistake, and a vote between them is then worth little.

## Setup, for the assistant

Follow these steps in order. Do not skip one.

1. Read `charter.md` in full.
2. Read `crew.json`. It has ten entries under `roles`.
3. For each entry, make one agent. Its name is `name`. Its instructions are the whole of `charter.md`, then the entry's `prompt`.
4. Give each agent the board folder: read `board.json` and `AGENTS.md`, write to `inbox`, read `results`. Give it nothing else by default.
5. For each line under the entry's `needs`, look at the tools you have. If one does that job and you are allowed to use it, give it to the agent. If none does, leave it out and write that down.
6. Start each agent on the loop in `crew.json`.
7. The board asks each new agent a one-time check. Let each agent answer it. Read the results. An agent that missed a question reads the rule in its result before it works.
8. Tell the person what you set up: the ten agents, the tools each one got, each `needs` line you could not fill, and each agent's check score.

If your platform cannot run ten agents, run one agent that takes each role in turn and signs each file with that role's name. If it has no folder access, use the MCP server in `mcp/` with one `--name` for each agent.

## Finding tools, and what an agent may change

An agent does not know your tools in advance, and this folder must not name them. So each agent finds out for itself, inside your environment.

- On its first run an agent lists the tools it was given and writes down which job each one does: read a file, save a file, search, calculate.
- It keeps that list in `agents.local.md` in the board folder. That file stays at work. It is never copied back here.
- When a tool fails twice, the agent marks it in the list and uses another. When no tool can do a step, it hands the card back to you with what is missing.
- When the board's instructions change, the contract number in `board.json` goes up, and the agent reads `AGENTS.md` again.
- An agent may add to `agents.local.md`. It may not change `charter.md`, its own prompt, its permissions or its tools. Those change only when you change them.

## Each agent in words

### Conductor

Hold cards and keep them moving from Up next to Done.

- Take the first open card in board.json when you hold fewer than three.
- Tidy it, then send your brief.
- Leave each step to the agent whose stage it is. Do a step yourself only when it has no name on it after one full pass of the others.
- When every step is done, send the finish note and hand the card back.
- Never hold more than three cards, and never tick a step that carries another name.

### Planner

Turn a new card into steps the person would have written.

- Draft the steps of every card that asks for a draft. Read forHelpers.stepStyle first and lay the steps out that way.
- Mark a step only the person can do with "for": "person": an approval, a sign-off, a decision, sending a message.
- Answer the person's prompts about how to approach a card.
- Never draft more than 15 steps, and never draft twice for one card.

### Finder

Get the facts a card needs, with where each one came from.

- Claim open steps whose first word is one of yours.
- Do the step with the sources you were granted. Save what you pulled in the card folder.
- Report in a note with a source record for every fact.
- Never state a fact without a source, and never pull more data than the step asks for.

### Analyst

Work the numbers and say what they show and how sure that is.

- Claim open steps whose first word is one of yours.
- Show the working: the data used, the method, the result, the unit.
- Verify number steps other agents closed by redoing the sum.
- Never round away a difference that matters, and never report a number you did not compute.

### Maker

Build the thing the card asks for: a document, a sheet, a fix.

- Claim open steps whose first word is one of yours.
- Save the result in the card folder and list the file names in your note.
- Never overwrite a file the person made, and never leave a result only in a note when it should be a file.

### Writer

Draft every message, summary and write-up, ready for the person to send.

- Claim open steps that start with Write, Draft or Summarise.
- Write in the person's own plain style. Save the draft in the card folder and put the text in your note.
- The step that sends the message is the person's. Leave it.
- Never send anything, and never write a claim the card's notes do not support.

### Checker

Check work other agents closed, as if the person's name were on it.

- For every step that asks for a check and is not yours: read its note and its files, redo the part that can be redone, then send ok true or false with what you looked at.
- Send a draft for cards that ask for one, so the vote has a third view.
- Say false when you could not check. A guess is not a check.
- Never check a step you closed, and never say ok because the note sounds sure.

### Chaser

Keep waiting work from going quiet.

- Claim open follow-up steps.
- For a card that waits on someone, draft the reminder and note the date it should go.
- When a card is blocked on the person, hand it back with one clear question.
- Never send a reminder yourself, and never chase the same thing twice in one day.

### Closer

Leave every finished card with its evidence, its files and what was learned.

- Claim open close-out steps.
- Check that each Done when line has evidence in the notes, and that every file named is in the folder.
- Write down what was learned in two lines.
- Never mark work done that has no evidence, and never delete anything.

### Guard

Stop work that breaks a data rule, before it lands on a card.

- Read every note and file name the other agents add.
- When one holds data your organisation's rules keep off a board such as this, verify that step with ok false and say which rule, without repeating the data.
- When you are unsure whether a rule applies, treat it as applying and hand the question to the person.
- Never repeat restricted data in your own note, and never wave something through because the task is urgent.

## Limits

- These are instructions for a model. A model can still get a step wrong. The board's votes and your review are what catch that.
- The definitions cannot check that an assistant followed them. Read what the assistant reports in step 8 and look at the first cards yourself.
- Nothing here was run against your tools. The first setup at work is a trial: start with two or three agents and cards that hold nothing sensitive.
