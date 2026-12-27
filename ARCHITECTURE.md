# Architecture

How Twiggy Genie is built, and why. The [README](README.md) explains how to use it.

**The main idea:** there is only one shop. The website, Genie and the MCP server are three doors to it. The safety rules are inside the shop, not at the doors, so no door can go around them.

## Diagram

```mermaid
flowchart LR
    browser["Chat page<br/>typed or spoken"]
    gemini["Gemini<br/>the AI model"]
    assistant["Any AI assistant<br/>with an MCP client"]

    subgraph app["One Next.js app on Vercel"]
        api["Door 1: shop API<br/>/api/cart, ..."]
        genie["Door 2: Genie<br/>/api/chat"]
        mcp["Door 3: MCP server<br/>/mcp"]
        tools["The 8 tools"]
        shop["The shop<br/>search, cart, orders,<br/>safety rules"]
    end

    db[("Postgres<br/>on Neon")]

    browser -->|"cart buttons,<br/>live tracking"| api
    browser <-->|"messages"| genie
    gemini <-->|"words or<br/>tool calls"| genie
    assistant -->|"bearer token"| mcp
    genie --> tools
    mcp --> tools
    api --> shop
    tools --> shop
    shop --> db
```

| Part | Files | What it does |
|---|---|---|
| Shop (the Commerce API of the brief) | [catalog.ts](src/lib/catalog.ts), [cart.ts](src/lib/cart.ts), [orders.ts](src/lib/orders.ts) | Search, menus, cart, preview, order, track, cancel |
| Safety rules | [rules.ts](src/lib/rules.ts) | Allergens, diet, the second yes, and what counts as a "yes" |
| Tools | [tools.ts](src/lib/tools.ts) | One list of 8 tools. The MCP server and Genie both use it |
| MCP server | [mcp.ts](src/lib/mcp.ts), [route.ts](src/app/mcp/route.ts) | Offers the tools to any assistant, as the one user who owns the token |
| Genie | [genie.ts](src/lib/genie.ts), [gemini.ts](src/lib/gemini.ts), [chat.ts](src/lib/chat.ts) | The agent loop, the line to Gemini, and the saved chat |
| Accounts | [auth.ts](src/lib/auth.ts), [profile.ts](src/lib/profile.ts), [http.ts](src/lib/http.ts) | Passwords, tokens, the profile, and who is calling |
| Page | [Chat.tsx](src/components/Chat.tsx) and the files next to it | Chat, live cart, order tracking, voice |
| Database | [schema.sql](db/schema.sql), [setup.ts](db/setup.ts) | The tables, and loading the dataset |
| Tests | [tests/](tests) | 85 automated tests. No internet or AI needed |
| Evals | [evals/](evals) | A robot customer who talks to the real Genie, and a judge |

## From a message to an order

```mermaid
sequenceDiagram
    actor C as Customer
    participant G as Genie (code)
    participant M as Gemini (AI)
    participant S as Shop (code)

    C->>G: "Something spicy under ₹300"
    G->>M: the chat, the profile, dish names, 8 tools
    M-->>G: please run search_restaurants
    G->>S: search, as this user
    S-->>G: only dishes that are open and safe
    G->>M: the result
    M-->>G: please run add_to_cart and preview_order
    G->>S: add the dish, make the preview
    S-->>G: total, address and a confirmation id
    G->>M: the results
    M-->>G: "I picked ... Shall I order it?"
    G-->>C: the words and the bill
    C->>G: "Yes, order it"
    G->>M: the chat, with this new message
    M-->>G: please run place_order with that id
    Note over G: Lock 1: did the customer see this preview<br/>before writing, and is it a clear yes?
    G->>S: place the order
    Note over S: Lock 2: is the id real, unused and fresh,<br/>and is the cart still the same?
    S-->>G: PLACED
    G-->>C: the bill with a stamp, then live tracking
```

The AI never touches the shop itself. It can only ask for a tool, and the code runs it, or refuses and says why.

This loop is `runGenie` in [genie.ts](src/lib/genie.ts). It ends when Gemini answers in words, or after 8 rounds. Each step goes to the page at once as a small event, and into the database at the end of the round. The page draws a saved chat and a live one from the same events, so both look the same.

## Why the confirmation id lives in code

"Ask before you order" could be one sentence in the prompt. But a prompt is a request, not a lock. A model can forget it, or a text with planted instructions can talk it out of it. And other assistants, like Claude or Cursor, never see Genie's prompt at all. So the order itself needs proof:

1. `preview_order` saves exactly what was shown (dishes, quantities, prices and address) and returns a random id. No model can guess one.
2. `place_order` only works if that id belongs to this user, is less than 10 minutes old, was never used, and the cart and address are still the same.
3. Above ₹2,000, or above the user's own budget, the first yes orders nothing. It returns a second id, which needs a second yes.

The id proves that there was a preview. It can't prove that the customer said yes, because the shop doesn't hear the chat. Genie does, so Genie has one more lock, `checkUserSaidYes`: the preview must be older than the customer's message, and the message must be a clear yes. "Yes, but make it two" is not.

For other assistants, `place_order` is marked as a risky tool (`destructiveHint`), so their app can ask its user first. The shop can't check if it really does.

## How Genie decides to ask or act

The model decides, with three rules in its instructions:

| The customer | Genie | Example |
|---|---|---|
| asks a question | answers it and leaves the cart alone | "What desserts do you have?" |
| gives anything to go on | acts: picks a dish, puts it in the cart, shows a preview | "Something spicy under ₹300" |
| gives nothing to go on | asks one short question and uses no tools | "Something nice" |

Acting early is safe, because a wrong pick costs nothing: the customer says "something else", and it changes. Only ordering costs money, so that step is not left to the model.

Code gives the model the facts it needs to decide well. Before it says a word, it knows the profile, the cart, and the names of all dishes this person can have in their city, about 30. That came out of [the evals](README.md#evals): without the list, Genie offered food that nobody there cooks.

## Safety rules, and the tests that attack them

| Rule | Code | Test |
|---|---|---|
| No dish with the user's allergen, or against their diet | `whyBlocked` in [rules.ts](src/lib/rules.ts), used by search, menu, cart, preview and order | [mcp.test.ts](tests/mcp.test.ts): tries all 25 dishes of a menu |
| No order without a confirmation id | `placeOrder` in [orders.ts](src/lib/orders.ts) | [shop.test.ts](tests/shop.test.ts): made-up, used, expired and someone else's id |
| A second yes for costly orders | `reasonsToAskAgain` in [rules.ts](src/lib/rules.ts) | [mcp.test.ts](tests/mcp.test.ts), [genie.test.ts](tests/genie.test.ts) |
| Genie orders only after a clear yes | `checkUserSaidYes` in [genie.ts](src/lib/genie.ts) | [genie.test.ts](tests/genie.test.ts): an "AI" that orders without asking |
| Planted instructions never reach an AI | `DISH_COLUMNS` in [catalog.ts](src/lib/catalog.ts) leaves out the descriptions, and each tool only lets out the fields in its output schema | [mcp.test.ts](tests/mcp.test.ts), [shop.test.ts](tests/shop.test.ts) |
| Closed restaurants take no orders | `checkCanOrder` and `viewCart` in [cart.ts](src/lib/cart.ts) | [shop.test.ts](tests/shop.test.ts): it closes after the preview |
| Nobody sees another user's things | The user comes from the token, and every query about carts, orders and chats asks for that user only | [shop.test.ts](tests/shop.test.ts), [mcp.test.ts](tests/mcp.test.ts) |

The tests run the real database code against an in-memory Postgres, and a stand-in plays Gemini. So a test can make the "AI" do the wrong thing on purpose.

## Data model

```mermaid
erDiagram
    users ||--o{ tokens : "logs in with"
    users ||--o{ cart_items : "has in the cart"
    users ||--o{ confirmations : "was shown"
    users ||--o{ orders : "placed"
    users ||--o{ chat_steps : "chatted"
    restaurants ||--o{ dishes : "cooks"
    restaurants ||--o{ orders : "gets"
    dishes ||--o{ cart_items : "is in"
    dishes ||--o{ order_items : "is in"
    confirmations ||--o| orders : "allows one"
    orders ||--|{ order_items : "contains"

    users {
        uuid id PK
        text email UK
        text password_hash "scrypt, with a salt"
        text diet
        text[] allergens
        integer budget "rupees per order"
        text city
        float lat
        float lng
        boolean is_test "deleted after a week"
    }
    tokens {
        text token_hash PK "only a hash"
        uuid user_id FK
        text kind "session or mcp"
        timestamptz expires_at
    }
    restaurants {
        text id PK "R001 to R120"
        text city
        text cuisine
        text description "untrusted, never sent out"
        boolean is_open
        float lat
        float lng
    }
    dishes {
        text id PK "D0001 to D3000"
        text restaurant_id FK
        text veg_type
        boolean jain_friendly
        text[] allergens
        integer price
        integer prep_minutes
    }
    cart_items {
        uuid user_id PK, FK
        text dish_id PK, FK
        integer quantity "1 to 20"
    }
    confirmations {
        text id PK "random"
        uuid user_id FK
        text agreed_to "what was shown"
        integer step "first or second yes"
        timestamptz expires_at
        timestamptz used_at
    }
    orders {
        text id PK
        uuid user_id FK
        text restaurant_id FK
        text confirmation_id FK, UK
        integer total
        integer prep_minutes
        integer travel_minutes
        timestamptz placed_at
        timestamptz cancelled_at
    }
    order_items {
        text order_id PK, FK
        text dish_id PK, FK
        text name "copied"
        integer price "copied"
        integer quantity
    }
    chat_steps {
        bigint id PK
        uuid user_id FK
        jsonb step "in Gemini's format"
    }
```

The diagram leaves out a few plain columns. [schema.sql](db/schema.sql) has them all.

- **One cart per user.** The cart is that user's rows in `cart_items`. A dish that Claude adds over MCP is also there when you open the website.
- **One order per confirmation.** `orders.confirmation_id` is unique. Even if the code had a bug, Postgres would refuse a second order with the same id.
- **No status column.** `orders` keeps when it was placed and how long it takes. The status is worked out from that.
- **Copied names and prices.** An old order stays correct when the menu changes.
- **Only hashes of tokens and passwords.** Whoever steals the database still has no token and no password.
- **One change at a time.** Every cart or order change first locks the user's row. So two requests at the same moment can't use one confirmation twice.

## Order status and live tracking

[simulator.ts](src/lib/simulator.ts) works out the status from the time that has passed: placed, accepted, preparing, out for delivery, delivered. It runs 10 times faster than real life. Nothing runs in the background, because Vercel stops the code between requests.

The page keeps one connection open while food is on its way (server-sent events). Behind it, [live.ts](src/lib/live.ts) looks at the orders every 2 seconds and sends only what changed. Vercel cuts every connection after 300 seconds. So it ends after 280, and the browser connects again by itself.

## Voice

[voice.ts](src/components/voice.ts) uses what the browser already has: speech recognition to listen, and speech synthesis to talk. The spoken words become a normal message. So there is no second way to order, and every lock above still holds.

The microphone is only on after a press, and on a computer it waits for 1.5 seconds of silence before it sends. A "yes" costs money, and "yes ... but make it two" is not a yes.

## When something goes wrong

| Problem | What happens |
|---|---|
| A Gemini model is overloaded, or stuck | After 4 silent seconds the next model gets the question. All models get three rounds, and the last one waits 15 seconds |
| All of them fail | Genie says that it is busy. "Try again" goes on with the same answer, so nothing is added or ordered twice |
| The AI makes up a dish id, or breaks a rule | The tool refuses, and the AI gets the reason as text, so it can correct itself |
| Something crashes | The details go to the server log. The outside world only reads "Something went wrong on our side" |
| The line breaks during tracking | The browser connects again and gets the current state of every order |

## Trade-offs

| Decision | Why | The price |
|---|---|---|
| One Next.js app for shop, MCP server, Genie and page | One deployment, one link, and the parts call each other directly | They can't grow or be updated separately |
| Genie calls the 8 tools directly, not through `/mcp` | The same list with the same checks, but no extra trip over the network at every step | Using Genie doesn't prove that `/mcp` works, so the tests do that with the official MCP client |
| My own agent loop, no framework | Less than 150 lines, and a clear place for the lock between the AI and `place_order` | Streaming and trying again are written by hand, and only for Gemini |
| Gemini's small, free model | It costs nothing and usually answers within 4 seconds | It makes more mistakes, so code does more: it picks the language, hands over the dish names and cleans up search words. All visitors share 15 questions a minute |
| The status is calculated, not stored | Nothing has to run in the background, and it is right whenever somebody looks | A restaurant can't be late or refuse an order. Real ones would have to send their own updates |
| Live tracking looks every 2 seconds | Simple, and it also finds an order that was cancelled over MCP | One small query every 2 seconds for each open page, while food is on its way |
| Descriptions never leave the database | Planted instructions can't work if no AI reads them. There is no filter that could miss one | Genie can't tell what a restaurant says about itself |
| Plain SQL, no ORM | Every query is easy to read, and Postgres does the locking and checking | No tool for changing a table later. `schema.sql` only creates new ones |
| Voice comes from the browser, not from an AI service | Free, no key, and no extra question to Gemini | How well it listens depends on the browser. Firefox can't do it at all |
| Straight-line distance at 25 km/h | Free, and the same answer every time, so it can be tested | No roads and no traffic. It is always rounded up, so it doesn't promise too much |
| My own login, no outside service | Little code, and one outside service less | No email check, and no "forgot password" yet |

## What I would do next

1. **A login page for MCP clients (OAuth)**, so nobody has to copy a token.
2. **Memory of past orders**, for "your usual?".
3. **A limit per visitor.** Today one person could use up the free AI questions of everyone.
4. **A daily clean-up** of old confirmations and expired tokens.
5. **Servers closer to India.** The app and the database are next to each other, but in the US.
