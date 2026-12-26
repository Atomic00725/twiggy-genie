# Twiggy Genie

Order food from any AI assistant, over MCP. My entry for India AI Open Round 2 (AI Engineer, Build).

It has three parts:

1. **Shop backend:** restaurants, menus, carts, orders and a delivery simulator.
2. **MCP server** at `/mcp`: 8 tools that let an AI assistant use the shop as one user, safely.
3. **Genie:** Twiggy's own chat website on the same 8 tools. Not built yet.

**Live link:** https://twiggy-genie-six-opal.vercel.app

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

**2. Connect a client.** Use the token as a bearer token with any client that supports Streamable HTTP. With [MCP Inspector](https://github.com/modelcontextprotocol/inspector), which needs a recent version of Node 22, 24 or 26:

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
npm test                     # uses its own in-memory Postgres
```

## Feature status

| | Feature | Status |
|---|---|---|
| M1 | Sign-up, login and profile | API done, screens not built yet |
| M2 | Search, menus, carts, orders and order stages | Done |
| M3 | MCP server | Done |
| M4 | Genie chat agent | Not started |
| M5 | Safety rules in code | Done for the shop and the MCP server |
| M6 | Evals | Not started |
| G1–G3 | Streaming, preference memory, live tracking | Not started |

**Test logins:** the login page comes with the chat website. Until then, use a test token.

## AI usage log

I built this with Claude Code.

- **My part:** I chose Vercel, Neon and Gemini, approved the plan, and decide what gets built next.
- **Claude's part:** it proposed the plan and wrote the code, the tests and this README.
- **How the work was checked:** 45 automated tests, whole orders placed with MCP Inspector and the official Python and JavaScript clients, and a separate script that compared about 46,000 dish entries with the raw dataset.
- **Mistakes that the checks caught:** a word like "constructor" typed as a city crashed the server, and the MCP library would have shown raw error text to the assistant. Both are fixed and have tests.
