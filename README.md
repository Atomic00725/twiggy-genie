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

Every tool call shows up as one line while Genie works. Click a line to see exactly what Genie sent and what the shop answered.

Genie runs on Gemini's free tier, which allows about 5 orders a minute for all visitors together. When that is used up, Genie says it is busy and offers to try again.

**How it works:** [src/lib/genie.ts](src/lib/genie.ts) sends the chat and the 8 tools to Gemini, runs the tools that Gemini asks for, sends back the results, and repeats until Gemini answers in words. [src/lib/gemini.ts](src/lib/gemini.ts) tries a second and a third model if the first one doesn't answer. [src/components/turns.ts](src/components/turns.ts) turns the stream of events into what you see.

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
| M6 | Evals | Not started |
| G1 | Streaming replies with visible tool calls | Done |
| G2 | Memory of past orders | Not started |
| G3 | Live order tracking in the chat | Not started |

**Test logins:** press **Try it without an account** on the live link. Each visitor gets a new guest account, so nobody shares a cart. For the MCP server, use a test token.

## AI usage log

I built this with Claude Code.

- **My part:** I chose Vercel, Neon and Gemini, approved the plan, and decide what gets built next.
- **Claude's part:** it proposed the plan and wrote the code, the tests and this README.
- **How the work was checked:** 60 automated tests, whole orders placed with MCP Inspector and the official Python and JavaScript clients, real chats with Gemini, and a separate script that compared about 46,000 dish entries with the raw dataset.
- **Mistakes that the checks caught, all fixed:**
  - A word like "constructor" typed as a city crashed the server.
  - The MCP library would have shown raw error text to the assistant.
  - Genie answered English messages in Hinglish, and once showed its private reasoning.
  - A search for "dosa" in Delhi found Chinese dishes, because the restaurant was called Dosa Junction.
  - The profile window kept showing an allergy that was ticked but never saved.
