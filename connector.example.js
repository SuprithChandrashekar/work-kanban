/*
  Example private connector for Work Kanban.

  Use this when your assistant has an approved API that is not OpenAI-style.
  If it is OpenAI-style, you do not need this file. Pick "HTTP endpoint" in Settings.

  How to use it
  1. Copy this file to connector.local.js in the same folder as index.html.
     Git ignores that name, so your version never reaches a public repo.
  2. Edit send() below so it calls your service and returns the reply text.
  3. Add your service's origin to the connect-src line at the top of index.html.
     Until you do, the browser refuses the call.
  4. Reload the board, open Settings and choose your plug-in under Connection.

  What send() receives
    req.messages  [{ role: 'system', content }, { role: 'user', content }]
                  For a pathway step the system message is the protocol (also at WorkKanban.protocol)
                  and the user message is the packet.
    req.prompt    the text to send when the service takes a single string
    req.task      'cards', 'steps', 'status', 'next' or 'work'
    req.config    { url, model, label } as typed in Settings
    req.token     the access token typed in Settings. It lives in the tab only.

  What send() returns
    A string with the assistant's reply. Throw an Error with a short message if the call fails.

  This file can also bring outside changes in with WorkKanban.applyUpdate(update). The rules are the
  ones in DEVELOPERS.md, and changes to cards the person edited since are held for them.

  Keep anything that belongs to your employer out of the public repo:
  host names, routes, request shapes, tokens and sample data all stay in connector.local.js.
*/
WorkKanban.registerConnector({
  id: 'example',
  name: 'Example service',
  async send(req) {
    const res = await fetch(req.config.url, {
      method: 'POST',
      credentials: 'omit', // do not ride on a signed-in browser session
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + req.token },
      body: JSON.stringify({ model: req.config.model, input: req.prompt })
    });
    if (!res.ok) throw new Error('The service answered ' + res.status + '.');
    const data = await res.json();
    return String(data.output || '');
  }
});
