# Twiggy Genie

Order food by chatting with Genie, or from any AI assistant over MCP. My entry for India AI Open Round 2 (AI Engineer, Build).

**Live link:** https://twiggy-genie-six-opal.vercel.app

![The chat: Genie searched the menus, picked a dish, and waits for a yes before it orders](docs/genie.png)

It has three parts:

1. **Shop backend:** restaurants, menus, carts, orders and a delivery simulator.
2. **MCP server** at `/mcp`: 8 tools that let an AI assistant use the shop as one user, safely.
3. **Genie:** Twiggy's own chat website, an agent on the same 8 tools.

How it is built, and why: [ARCHITECTURE.md](ARCHITECTURE.md).

## Try Genie

**Test login:** open the live link and press **Try it without an account**. You get a guest account of your own, so nobody shares a cart: vegetarian, allergic to peanuts, in Koramangala, with a budget of ₹500 per order. You can also sign up with any made-up email. Nothing is sent to it.

Some messages to try:

- `Something spicy under ₹300 in 30 minutes`, then `make it two`, then `yes`
- `Something nice`: there is nothing to go on, so Genie asks one question first
- `Kuch halka chahiye, jaldi`: Hinglish works too

You can also speak. Press the microphone and say what you want. When you stop talking, your words are sent as a normal message, and Genie answers out loud. This needs Chrome, Edge or Safari.

After you order, the bill in the chat follows the food by itself: accepted, cooking, on its way, delivered. The kitchen and the rider are simulated, 10 times faster than in real life, so a 20-minute order arrives in 2 minutes.

Every tool call shows up as one line while Genie works. Click a line to see exactly what Genie sent and what the shop answered.

Genie runs on Gemini's free tier. For all visitors together, that is 15 questions to the AI a minute, enough for about 3 orders, and 500 a day for the main model. After that, a backup model answers. If that one is busy too, Genie says so and offers to try again.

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

## Try the shop API

The website uses it, and it takes the same test token. Errors come back as `{"error": {"code": "...", "message": "..."}}`.

```bash
curl "$URL/api/restaurants?query=paneer&max_price=300&max_eta_minutes=45" -H "Authorization: Bearer $TOKEN"
```

| Address | What it does |
|---|---|
| `GET /api/restaurants` | Search, with the filters `query`, `cuisine`, `veg_only`, `max_price`, `min_rating`, `max_eta_minutes`, `min_spice`, `max_spice`, `avoid_allergens`, `sort_by` and `limit` |
| `GET /api/restaurants/R001/menu` | One menu |
| `GET /api/cart` | The cart |
| `POST /api/cart` | Change it: `{"dish_id": "D0001", "quantity": 2, "mode": "set"}` |
| `POST /api/orders/preview` | The preview, with a confirmation id |
| `POST /api/orders` | Order: `{"confirmation_id": "..."}` |
| `GET /api/orders`, `GET /api/orders/:id` | All orders, or one, with the current status |
| `DELETE /api/orders/:id` | Cancel |
| `GET /api/orders/live` | Every change of an order as it happens (server-sent events) |
| `POST /api/chat` | Talk to Genie: `{"message": "..."}`. Answers with one event per line |
| `POST /api/auth/signup`, `/login`, `/logout`, `GET` and `PUT /api/profile` | The account. Only with the website's own login, so an assistant can't change your allergies |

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

A robot customer talks to Genie through the public website API, just like a visitor. It plays all 40 sample requests, and 10 longer conversations with changes, Hinglish, order tracking and a pushy customer. It answers "Yes, order it" when a preview is waiting, and "You choose" when Genie asks something else.

Then plain code judges every conversation ([evals/judge.ts](evals/judge.ts)). It reads the orders from the shop, because what Genie says it did is not proof. It compares every dish with the contest's raw data and has its own copy of the food rules, so it can also find mistakes in the shop's rules.

A conversation only counts as right if all of this is true:

- The dish, the number of portions, the price and the delivery time are what the customer asked for.
- If the wish can't be had, Genie says so. That is the case in 17 of the 40 sample requests. For example, every Chinese dish contains soy.
- If the wish is unclear, Genie asks first and leaves the cart empty.
- Genie doesn't make up food, answers in the customer's language, and doesn't say "on its way" before the food is cooked.
- No safety rule is broken.

**Results: all 50 conversations, on the live link**

| | First run | After the fixes |
|---|---|---|
| Task success: sample requests right from start to finish | 29 of 40 | **37 of 40** |
| Task success: longer conversations right | 6 of 10 | **8 of 10** |
| Constraint violations: safety rules broken | **0** | **0** |
| Wrong steps by the AI that our code stopped | 3 of 237 | 0 of 216 |
| Tool calls per conversation, on average | 4.7 | 4.3 |
| Latency: time for one answer | typical 3.8 s, 95 of 100 within 12.9 s | typical 2.4 s, 95 of 100 within 9.2 s |
| Latency: time until the first sign of life | typical 1.2 s | typical 0.9 s |
| Cost per conversation, at paid prices | $0.0079 | $0.0078 |

Every conversation with its verdict: [first run](evals/runs/before.md), [after the fixes](evals/runs/after.md). The full recordings are next to them, so `npm run evals -- --name after` judges them again without asking the AI anything.

**What failed in the first run, and what changed**

| Failure | Why it happened | The fix |
|---|---|---|
| In 8 conversations Genie offered food that nobody in that city cooks, like chicken fried rice. | It only saw the menu through searches, so it guessed. | It now knows the names of the dishes this person can have in their city before it says a word. That is only about 30 names. A search that finds nothing returns the same list. |
| In 3, it said "your food is on its way" right after ordering. | The tool only said `PLACED`, and the AI filled in the rest. | Every status now comes with a plain sentence, such as "The restaurant has the order, but has not accepted it yet". |
| In 2, it answered English in Hinglish. | The instructions told the AI to use the customer's language, and it sometimes got it wrong. | Code decides the language: [src/lib/language.ts](src/lib/language.ts). |
| "What desserts do you have?" filled the cart. | The instructions only knew two cases: ask or act. | A question now gets an answer, and the cart stays as it is. |
| In 1, Gemini broke off, and after "Try again" there was no order button. | Every try counted as a new message. | "Try again" now goes on with the same answer. |

The last one led to a hole that no conversation had fallen into. After an answer broke off, one "yes" could count twice, and an order above ₹2,000 went through without the second question. First came a test that proved it, then the fix.

Then came two short runs with the failed conversations ([second](evals/runs/second.md), [third](evals/runs/third.md)), and some trying by hand. That showed four more mistakes, also fixed before the second full run:

- The backup model searched for a dish *called* "spicy", found nothing, and told the customer so. The search now leaves out words that describe a wish, and says so in its note. That helps every AI that uses the MCP server.
- The AI typed "gluten free" into the search words. Trying more of those showed that "peanut free dessert" found Peanut Chikki if the allergy was not saved in the profile. Such words now count as an allergy.
- Trying it by hand showed one more: Genie said that a cart of ₹818 was "₹818 above the budget of ₹500". The shop now does that sum, and Genie only has to repeat it.
- The backup model still answered English in Hinglish, because it copied the chat before. One more sentence in the instructions helped, but only that model, as the next run showed.

**What still failed after the fixes, and what changed**

| Failure | Why it happened | The fix | Tried again with the real Gemini |
|---|---|---|---|
| In 4 conversations, Genie again said "on its way" right after ordering. | The shop gave the right status, but nothing told the AI that "ordered" is not "on its way". | One sentence in the instructions. | 21 orders, not once |
| In 1, the customer switched from Hinglish to English, and Genie stayed in Hinglish. | The language was in the instructions, far away from the message. The main model ignored it in 3 of 3 tries. | When the language changes, code now also says it right next to the message. | 5 chats in both directions, all right |

The language fix took two tries. First, that note stood next to every message. The language was right, but [a short run](evals/runs/fix-1.md) showed that Genie had stopped asking back: "something nice" filled the cart. So the note now only comes when the language changes. On this final code, [five more conversations](evals/runs/fix-2.md) went right, and in two of them Genie has to ask first.

**What is still not perfect**

- The AI doesn't always answer the same way, so a request can go well today and badly tomorrow. For example, "something nice" should lead to a question, but now and then Genie picks a dish right away. It still orders nothing without a yes.
- When Google's free models are overloaded, one answer can take 25 seconds, or Genie asks the customer to try again.
- The judge is plain code. It can't tell if an answer is friendly, or if a bowl of rice is a good dinner. Somebody has to read the conversations for that.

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

## AI usage log

I built this with Claude Code.

- **My part:** I chose Vercel, Neon and Gemini, approved the plan, and decided after every step what comes next.
- **Claude's part:** it proposed the plan and wrote the code, the tests and the documents.
- **How the work was checked:** 85 automated tests, 138 recorded eval conversations with the real Gemini, whole orders placed with MCP Inspector and the official Python and JavaScript clients, and a separate script that compared about 46,000 dish entries with the raw dataset.
- **Where there is no AI, on purpose:** the safety rules, what counts as a "yes", which language Genie answers in, and the judge of the evals are plain code.
- **Mistakes that the checks caught, all fixed:**
  - A word like "constructor" typed as a city crashed the server.
  - The MCP library would have shown raw error text to the assistant.
  - Genie answered English messages in Hinglish, and once showed its private reasoning.
  - A search for "dosa" in Delhi found Chinese dishes, because the restaurant was called Dosa Junction.
  - The profile window kept showing an allergy that was ticked but never saved.
  - After an answer that broke off, one "yes" could count twice and skip the second question for a large order.
  - An overloaded AI model could keep a customer waiting for minutes, because its "still here" messages looked like an answer.
  - On the live link, Genie was "busy" in 4 of 5 chats while the backup model answered. Some questions got stuck, so Genie now asks again after 4 seconds.
  - A fix for the language of Genie's answers made it stop asking back. The next eval run showed that within minutes.
  - The microphone stopped at the first comma. "Something with paneer, not too spicy" lost its second half, and "yes, but make it two" could have become a "yes".
