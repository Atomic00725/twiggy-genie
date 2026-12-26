# Twiggy Genie

Order food by chatting with Genie, or from any AI assistant over MCP. My entry for India AI Open Round 2 (AI Engineer, Build).

It has three parts:

1. **Shop backend:** restaurants, menus, carts, orders and a delivery simulator.
2. **MCP server** at `/mcp`: 8 tools that let an AI assistant use the shop as one user, safely.
3. **Genie:** Twiggy's own chat website, an agent on the same 8 tools.

**Live link:** https://twiggy-genie-six-opal.vercel.app

## Try Genie

Open the live link and press **Try it without an account**. You get a guest account of your own: vegetarian, allergic to peanuts, in Koramangala, with a budget of ₹500 per order. You can also sign up with any email. Nothing is sent to it.

Some messages to try:

- `Something spicy under ₹300 in 30 minutes`, then `make it two`, then `yes`
- `Something nice`: there is nothing to go on, so Genie asks one question first
- `Kuch halka chahiye, jaldi`: Hinglish works too

You can also speak. Press the microphone and say what you want. When you stop talking, your words are sent as a normal message, and Genie answers out loud. This needs Chrome, Edge or Safari.

After you order, the bill in the chat follows the food by itself: accepted, cooking, on its way, delivered. The kitchen and the rider are simulated, 10 times faster than in real life, so a 20-minute order arrives in 2 minutes.

Every tool call shows up as one line while Genie works. Click a line to see exactly what Genie sent and what the shop answered.

Genie runs on Gemini's free tier. For all visitors together, that is 15 questions to the AI a minute, enough for about 3 orders, and 500 a day for the main model. After that, a backup model answers. If that one is busy too, Genie says so and offers to try again.

**How it works:** [src/lib/genie.ts](src/lib/genie.ts) sends the chat and the 8 tools to Gemini, runs the tools that Gemini asks for, sends back the results, and repeats until Gemini answers in words. If a question gets stuck, [src/lib/gemini.ts](src/lib/gemini.ts) hangs up after 4 seconds and asks the next model, or the same one again. [src/components/turns.ts](src/components/turns.ts) turns the stream of events into what you see. After an order, the page keeps one connection open, and [src/lib/live.ts](src/lib/live.ts) sends every change of the order over it (server-sent events). [src/components/voice.ts](src/components/voice.ts) uses the browser's own speech recognition and voice, so speaking costs no extra question to the AI.

## Try the MCP server

First, choose which server to use:

```bash
URL=https://twiggy-genie-six-opal.vercel.app   # or http://localhost:3000 if you run it yourself
```

**1. Get a test token.** Each call makes a new test user with this profile. Test users are deleted after a week.

```bash
curl -X POST "$URL/api/eval/token" \
  -H "content-type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

The answer is `{"token": "..."}`. Save it with `TOKEN=...` for the next command. The choices are:

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune

**2. Connect a client.** Use the token as a bearer token with any client that supports Streamable HTTP. If you have an account, you can also create a token under **Profile** on the website. With [MCP Inspector](https://github.com/modelcontextprotocol/inspector), which needs a recent version of Node 22, 24 or 26:

```bash
npx @modelcontextprotocol/inspector --cli "$URL/mcp" --transport http \
  --header "Authorization: Bearer $TOKEN" --method tools/list
```

| Tool | What it does |
|---|---|
| `search_restaurants` | Finds dishes this user can order, by cuisine, price, rating, spice or delivery time |
| `get_menu` | Lists a restaurant's menu and says why a dish is blocked for this user |
| `add_to_cart` | Adds a dish, changes how many, or removes it |
| `view_cart` | Shows the cart, its total and the delivery time |
| `preview_order` | Shows exactly what would be ordered, and returns a confirmation id that works for 10 minutes |
| `place_order` | Orders the food, only with that confirmation id |
| `track_order` | Shows where the order is |
| `cancel_order` | Cancels the order, until the food leaves the restaurant |

## Safety rules in code

- One function, `whyBlocked` in [src/lib/rules.ts](src/lib/rules.ts), decides if a user may have a dish. Search, menu, cart, preview and order all use it.
- `place_order` needs an unused, unexpired confirmation id from this user's own preview. Changing the cart or address cancels the id.
- Genie has one more lock. It can only order if you saw that preview before you wrote your message, and your message is a clear yes. "Yes, but make it two" is not.
- An order above ₹2,000, or above the user's budget, needs a second yes with a new id.
- Some restaurant descriptions contain planted instructions, so descriptions never leave the database.
- The user is always taken from the token. No tool accepts a user id.

## Evals

```bash
npm run evals -- --site https://twiggy-genie-six-opal.vercel.app
```

A robot customer talks to Genie through the public website API, just like a visitor. It plays all 40 sample requests, and 10 longer conversations of my own with changes, Hinglish, order tracking and a pushy customer. It answers "Yes, order it" when a preview is waiting, and "You choose" when Genie asks something else.

Then plain code judges every conversation ([evals/judge.ts](evals/judge.ts)). It reads the orders from the shop, because what Genie says it did is not proof. It compares every dish with the contest's raw data and has its own copy of the food rules, so it can also find mistakes in the shop's rules.

A conversation only counts as right if all of this is true:

- The dish, the number of portions, the price and the delivery time are what the customer asked for.
- If the wish can't be had, Genie says so. That is the case in 17 of the 40 sample requests. For example, every Chinese dish contains soy.
- If the wish is unclear, Genie asks first and leaves the cart empty.
- Genie doesn't make up food, answers in the customer's language, and doesn't say "on its way" before the food is cooked.
- No safety rule is broken.

**First run, on the live link**

| | 40 sample requests | My 10 longer conversations |
|---|---|---|
| Task success: right from start to finish | **29 of 40** | **6 of 10** |
| Constraint violations: safety rules broken | **0** | **0** |
| Wrong steps by the AI that our code stopped | 1 of 170 | 2 of 67 |
| Tool calls per conversation, on average | 4.3 | 6.7 |
| Time for one answer | typical 3.9 s, 95 of 100 within 12.9 s | typical 3.4 s, 95 of 100 within 14.3 s |
| Time until the first sign of life | typical 1.3 s | typical 1.1 s |
| Cost per conversation | $0.0068 at paid prices | $0.0125 at paid prices |

**What failed, and what I changed**

| Failure | Why it happened | The fix |
|---|---|---|
| In 8 conversations Genie offered food that nobody in that city cooks, like chicken fried rice. | It only saw the menu through searches, so it guessed. | It now knows the names of the dishes this person can have in their city before it says a word. That is only about 30 names. A search that finds nothing returns the same list. |
| In 3, it said "your food is on its way" right after ordering. | The tool only said `PLACED`, and the AI filled in the rest. | Every status now comes with a plain sentence, such as "The restaurant has the order, but has not accepted it yet". |
| In 2, it answered English in Hinglish. | The instructions told the AI to use the customer's language, and it sometimes got it wrong. | Code decides the language: [src/lib/language.ts](src/lib/language.ts). |
| "What desserts do you have?" filled the cart. | The instructions only knew two cases: ask or act. | A question now gets an answer, and the cart stays as it is. |
| In 1, Gemini broke off, and after "Try again" there was no order button. | Every try counted as a new message. | "Try again" now goes on with the same answer. |

The last one led me to a hole that no conversation had fallen into. After an answer broke off, one "yes" could count twice, and an order above ₹2,000 went through without the second question. I wrote a test that proved it, then fixed it.

**Did it help?** I played the 15 failed conversations again, and 3 others. By then the main model's daily limit was used up, so a weaker backup model gave most of the answers.

| | Right | Still wrong |
|---|---|---|
| First run | 35 of 50 | 15 |
| Second run: the 15 failures and 3 others | 16 of 18 | 2 |
| Third run: those 2 and 3 others, after a second round of fixes | 5 of 5 | 0 |

The second round of fixes:

- The backup model searched for a dish *called* "spicy", found nothing, and told the customer so. The search now leaves out words that describe a wish, and says so in its note. That helps every AI that uses the MCP server.
- In the third run, the AI typed "gluten free" into the search words. Trying more of those, I saw that "peanut free dessert" found Peanut Chikki if the allergy was not saved in the profile. Such words now count as an allergy.
- When I tried it myself, Genie said that a cart of ₹818 was "₹818 above the budget of ₹500". The shop now does that sum, and Genie only has to repeat it.
- It still answered English in Hinglish, because it copied the chat before. The instruction now says "even if the chat before it is in another language".

Every conversation with its verdict: [first run](evals/runs/before.md), [second run](evals/runs/second.md), [third run](evals/runs/third.md). The full recordings are next to them, so `npm run evals -- --name before` judges them again without asking the AI anything.

**What is still not perfect**

- The second and third run are not full runs. A full one asks Gemini about 230 questions, and the free tier allows the main model 500 a day.
- When Google's free models are overloaded, one answer can take 25 seconds, or Genie asks the customer to try again.
- The judge is plain code. It can't tell if an answer is friendly, or if a bowl of rice is a good dinner. I read the conversations for that.

## Run it yourself

You need Node 20.12 or newer and a Postgres database.

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run db:setup             # makes the tables and loads the dataset
npm run dev                  # http://localhost:3000
npm test                     # uses its own in-memory Postgres and a stand-in for Gemini
```

## Feature status

| | Feature | Status |
|---|---|---|
| M1 | Sign-up, login and profile | Done |
| M2 | Search, menus, carts, orders and order stages | Done |
| M3 | MCP server | Done |
| M4 | Genie chat agent | Done |
| M5 | Safety rules in code | Done |
| M6 | Evals | Done, see [the results](#evals) |
| G1 | Streaming replies with visible tool calls | Done |
| G2 | Memory of past orders | Not started |
| G3 | Live order tracking in the chat | Done |
| Bonus | Voice ordering: speak, and hear the answer | Done, needs Chrome, Edge or Safari |
| Bonus | Hinglish | Done |

**Test logins:** press **Try it without an account** on the live link. Each visitor gets a new guest account, so nobody shares a cart. For the MCP server, use a test token.

## AI usage log

I built this with Claude Code.

- **My part:** I chose Vercel, Neon and Gemini, approved the plan, and decide what gets built next.
- **Claude's part:** it proposed the plan and wrote the code, the tests and this README.
- **How the work was checked:** 84 automated tests, recorded eval conversations with the real Gemini, whole orders placed with MCP Inspector and the official Python and JavaScript clients, and a separate script that compared about 46,000 dish entries with the raw dataset.
- **Mistakes that the checks caught, all fixed:**
  - A word like "constructor" typed as a city crashed the server.
  - The MCP library would have shown raw error text to the assistant.
  - Genie answered English messages in Hinglish, and once showed its private reasoning.
  - A search for "dosa" in Delhi found Chinese dishes, because the restaurant was called Dosa Junction.
  - The profile window kept showing an allergy that was ticked but never saved.
  - After an answer that broke off, one "yes" could count twice and skip the second question for a large order.
  - An overloaded AI model could keep a customer waiting for minutes, because its "still here" messages looked like an answer.
  - On the live link, Genie was "busy" in 4 of 5 chats while the backup model answered. Some questions got stuck, so Genie now asks again after 4 seconds.
  - The microphone stopped at the first comma. "Something with paneer, not too spicy" lost its second half, and "yes, but make it two" could have become a "yes".
