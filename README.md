# Claim Check

Type a claim. A GPT model researches it on the web and gives a verdict with sources and quotes. Then plain code opens every source again and looks for each quote. A verdict stands only when two different sites have a confirmed quote for it.

![Claim Check says that the claim "Lightning never strikes the same place twice" is refuted, with three confirmed quotes](cover.png)

A language model can give a real address and a sentence that is not on that page. A second model that checks the first can make the same mistake. Whether a sentence is on a page is a question for code, so here code answers it.

## Run it

You need Node 20.6 or newer. There is nothing to install.

1. Create an API key at [automatio.ai/integrations](https://automatio.ai/integrations?tab=api-keys). Tick **Agent runs** and the tool that reads a web page. A new account starts with 1,000 free credits, no card needed. Six checks with the model below cost 186 to 309 credits each and took one to one and a half minutes.
2. Start it:

   ```
   git clone https://github.com/automatio-co/claim-check
   cd claim-check
   AUTOMATIO_API_KEY=your-key npm start
   ```

3. Open http://localhost:4321.

`OPENAI_MODEL` chooses the model, for example `openai/gpt-6-luna` for a lower price (47 to 131 credits in six checks). Without it, it is `openai/gpt-6.1-terra`.

## How it works

1. [`lib/automatio.mjs`](lib/automatio.mjs) starts a task. The GPT model runs on [Automatio](https://automatio.ai), with web search and page reading as its tools, and answers with JSON: verdict, summary, three to five sources with a quote each.
2. [`lib/check.mjs`](lib/check.mjs) has the part without a model. `isOnPage` compares letters and digits only, so line breaks and kinds of quotation marks make no difference, but a changed word or number does. `settle` lowers a verdict to "not settled" when fewer than two sites have a confirmed quote for it, and the page says so.
3. [`server.mjs`](server.mjs) is a small server for your own computer. The key stays in it and never reaches the page.

## Limits

- Code checks that a quote is on its page, not what it means. The model decides whether a quote speaks for or against the claim, and it can be wrong. So can the page. Open the sources.
- Pages that change by the minute, such as weather and prices, can lose a quote between the two looks.
- A page behind a sign-in, or one that refuses to be opened again, counts as not confirmed.
- The claim goes to automatio.ai and to the provider of the model.
- The server is for one person on one computer. It has no sign-in and forgets the checks when it stops.

## Test

`npm test` checks the rules above and one whole check against a stand-in for the API.

MIT License. Made by [Automatio](https://automatio.ai). GPT is a trademark of OpenAI. OpenAI did not make, support or check this project.
