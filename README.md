# Work Kanban

A kanban board for day-to-day work that fits in one HTML file. It tracks the tasks and feeds them, one small step at a time, to whatever chat assistant you are allowed to use.

![The board with sample cards](docs/screenshot.png)

## What it does

Open `index.html` in a browser and you have a board. There is nothing to install and no account.

- Six lanes: Inbox, Up next, In progress, Waiting on, Later, Done.
- Cards have an area, a type, steps, a due date, a value and a link to the ticket or document.
- A card can name who holds the next step, on or off the board.
- Group the board by status, area or owner. Filter by overdue, due this week, or one area. Areas can be renamed and reordered.
- Folder sync keeps the board in step with helpers through one folder on your computer.
- Every import shows what will change before anything does.
- Drag cards between lanes. On a touch screen, press and hold first.
- Finishing a card earns XP. Sound is off until you turn it on.
- Light and dark themes follow the system setting.

## Quick start

1. Download `index.html`, or clone the repo.
2. Open the file in Chrome or Edge.
3. Open Settings (the sliders button) and rename the areas to match your work.

The first run adds six sample cards that explain the board. Remove them from Settings when you are done reading. Your own cards stay.

## Working with an assistant

The spark button opens the assistant panel.

| Job | What you give it | What comes back |
| --- | --- | --- |
| Next packet | A card on a pathway | The result of its next step, filed on the card |
| Notes to cards | Meeting notes, an email, a rough list | Cards in your Inbox |
| Suggest steps | One card | Steps on that card |
| Status update | The board | An update grouped by done, in progress, blocked, next |
| What next | The board | Three cards to do next, with a reason each |
| Test the assistant | Nothing from your board | A score out of seven |

### Three ways to connect

| Connection | How it works | Network use |
| --- | --- | --- |
| Paste bridge | The board writes the prompt. You paste it into your chat app and paste the reply back. | None |
| HTTP endpoint | The board calls an OpenAI-style chat completions address. | Only hosts on the lock list |
| Plug-in | A private `connector.local.js` calls a service with a different API. | Only hosts on the lock list |

The paste bridge is the default. It works with any assistant, including desktop apps and assistants that have no API, because you are the one moving the text.

"Show prompt" and "Show packet" display the exact text before anything is copied or sent.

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

1. Open a card and tap "Hand to assistant". The card goes onto the pathway for its type.
2. Copy the packet into your assistant.
3. Paste the reply back. A reply with a good handshake files itself, and the panel shows the next packet.

From the app bar, the spark button always offers the packet with the highest pressure on the board and says why it was picked. Replies can come back in any order and from any number of chat windows. A reply with no handshake, or one that was cut off, is held for you to accept or discard.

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

## Folder sync

Folder sync lets helpers work the board with nobody moving files by hand. A helper is anything that reads the board and writes changes back: a teammate, a script, or an assistant your workplace approves.

1. Open Settings, then Folder sync, then "Link a folder".
2. The board writes `board.json` into that folder, always the newest copy, and makes an `inbox` folder.
3. A helper reads `board.json`, does the work, and leaves an update file in `inbox`.
4. The board picks the file up within about a minute, applies it, and moves it to `inbox/done`.

| What you see | What it means |
| --- | --- |
| The sync button in the app bar | Sync is on, or paused. Click to pause. Click again to sync at once. |
| "Folder sync runs in another tab" | Another tab of the board does the folder work. This tab follows it. |
| "waiting for you to allow the folder again" | The browser wants one click after a restart. Choose Reconnect. |
| "changes from outside need your decision" | An update touched a card you changed after the helper read it. Review it. |

Nothing listens on a port, nothing needs a key or a link, and folder sync does not use the network. Update files left while no board tab is open wait in the inbox and are applied when the board opens.

A card a helper should take can name it in "Next step with". Leave that empty and any helper can take the card.

[DEVELOPERS.md](DEVELOPERS.md) describes the files in full, for whoever sets up a helper.

## The network lock

Near the top of `index.html` is one line:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ... connect-src http://localhost:* http://127.0.0.1:*; ...">
```

The browser enforces it. As shipped, the page can talk to a model server on the same computer and to nothing else. It loads no fonts, scripts, images or analytics from anywhere. A connector pointed at any other address is refused before a request is made.

To allow one approved endpoint, add its origin to `connect-src`:

```
connect-src http://localhost:* http://127.0.0.1:* https://ai.example.com;
```

Anyone reviewing the file can read that line and know every place the page is able to send data.

Two more guards apply to network connectors. Requests are sent with `credentials: 'omit'`, so cookies and signed-in sessions never ride along. The access token you type in Settings is held in the tab and is gone when the tab closes.

## Where your data lives

| Data | Where | Leaves the machine? |
| --- | --- | --- |
| Cards, results and settings | The browser's local storage for this page | No |
| Handshake tokens | The same local storage | Only inside the packets you send |
| Access token | Session storage for the open tab | Only to the endpoint you set |
| Export file | Wherever you save it | Only if you send it |
| `board.json` and update files | The folder you link | Only through whatever you set up to read that folder |

An export is a plain JSON file of cards and areas. It never holds the endpoint address or the access token.

Local storage belongs to one browser profile on one machine. Clearing site data wipes the board, so export a backup now and then. The app bar shows the date of the last one.

If you host the page, give it its own origin. Pages that share an origin can read each other's local storage.

## Using it at work

Your employer's rules come first. This section is advice, and it does not replace them.

- Ask your manager or IT before you put work information into any outside tool. This one is a single readable file with no dependencies, which makes it quick to review.
- Paste a prompt only into an assistant that is approved for the information in it. In Settings you can limit prompts to card titles and dates.
- Link only a folder your workplace allows for work files. The board reads and writes that folder and nothing else on the computer.
- Ask the people who run your assistant before you point it at anything outside your company, this repo included. Copying the protocol in by hand avoids the question.
- Keep internal host names, routes, tokens and sample data out of this repo. `connector.local.js` is ignored by git for that reason, and so are export files.
- This project does not script or automate another application's screen, and it does not reuse a signed-in session. Connect through an API the service owner has approved, or use the paste bridge.
- Code can flow from this repo into your workplace. Sending changes the other way needs your employer's agreement.

## Sharing with a team

Send people `index.html`. For an internal setup, send your edited copy with the lock line and `connector.local.js` alongside it, through an internal channel.

Each person has their own board. To hand cards over, export your board and have the other person choose "Import and merge". The board shows what will change first, and nothing changes until they apply it. If they edited a card after your copy was made, they choose which version to keep. Cards that came from a file are marked until they are edited. Pathway results travel with the card.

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

## Tests

```
npm install
npx playwright install chromium
npm test
```

The suite drives the page in a real browser. It checks that the page makes zero network requests on load, that a live server off the lock list receives nothing, that hostile markup in an import or a reply is shown as text, and that the access token never reaches local storage. It also feeds the board framed, sloppy, cut-off and wrongly addressed replies and checks where each one lands.

It also runs folder sync end to end: linking, update files, conflicts, broken files, pausing, a reload, a second tab and the browser asking again.

The replies in the suite are written by hand. No test runs against a real model. Headless Chrome cannot use a folder a person picks, so the folder tests use a folder private to the browser in its place.

## Limits

- There is no live board shared between people. Folder sync connects one board to the helpers that can reach its folder. Export and import move cards between people.
- Folder sync needs a browser that lets a page use a folder, such as Chrome or Edge on a computer.
- The inbox is read only while a board tab is open, about once a minute.
- The HTTP connector needs an endpoint that accepts calls from a browser (CORS).
- A step result holds up to 12 items and a 2,000 character summary.

## License

MIT. See `LICENSE`.
