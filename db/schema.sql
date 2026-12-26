-- Twiggy's tables. Safe to run more than once: everything uses IF NOT EXISTS.

-- People. Diet, allergens and budget sit here because every safety check needs them.
CREATE TABLE IF NOT EXISTS users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text UNIQUE,
  password_hash  text,
  failed_logins  integer NOT NULL DEFAULT 0,
  locked_until   timestamptz,
  name           text NOT NULL,
  diet           text NOT NULL CHECK (diet IN ('veg', 'jain', 'eggetarian', 'nonveg')),
  allergens      text[] NOT NULL DEFAULT '{}',
  budget         integer CHECK (budget > 0),      -- rupees per order; NULL means no limit was set
  city           text NOT NULL,
  area           text,                            -- NULL means deliver to the city centre
  address        text NOT NULL DEFAULT '',        -- house and street
  lat            double precision NOT NULL,
  lng            double precision NOT NULL,
  is_test        boolean NOT NULL DEFAULT false,  -- made by POST /api/eval/token
  created_at     timestamptz NOT NULL DEFAULT now(),
  -- Only throwaway test users may exist without an email and password.
  CHECK (is_test OR (email IS NOT NULL AND password_hash IS NOT NULL))
);

-- Login sessions and MCP tokens. We keep only a SHA-256 of each token,
-- so someone who steals this table still can't log in with it.
CREATE TABLE IF NOT EXISTS tokens (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('session', 'mcp')),
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tokens_user_idx ON tokens (user_id);

-- The catalogue, loaded from data/*.json. Ids stay exactly as they are in the dataset.
CREATE TABLE IF NOT EXISTS restaurants (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  city         text NOT NULL,
  cuisine      text NOT NULL,
  description  text NOT NULL,   -- untrusted text: some rows hold prompt injections, so it is never sent to a model
  lat          double precision NOT NULL,
  lng          double precision NOT NULL,
  rating       double precision NOT NULL,
  open_hours   text NOT NULL,
  is_open      boolean NOT NULL,
  price_band   integer NOT NULL
);
CREATE INDEX IF NOT EXISTS restaurants_city_idx ON restaurants (city);

CREATE TABLE IF NOT EXISTS dishes (
  id             text PRIMARY KEY,
  restaurant_id  text NOT NULL REFERENCES restaurants(id),
  name           text NOT NULL,
  veg_type       text NOT NULL CHECK (veg_type IN ('veg', 'egg', 'nonveg')),
  jain_friendly  boolean NOT NULL,
  spice_level    integer NOT NULL,
  allergens      text[] NOT NULL,
  price          integer NOT NULL CHECK (price > 0),
  prep_minutes   integer NOT NULL,
  rating         double precision NOT NULL
);
CREATE INDEX IF NOT EXISTS dishes_restaurant_idx ON dishes (restaurant_id);

-- One cart per user: the cart is simply that user's rows.
CREATE TABLE IF NOT EXISTS cart_items (
  user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dish_id   text NOT NULL REFERENCES dishes(id),
  quantity  integer NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  PRIMARY KEY (user_id, dish_id)
);

-- Proof that the user saw a preview. place_order cannot work without one of these.
CREATE TABLE IF NOT EXISTS confirmations (
  id          text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agreed_to   text NOT NULL,                              -- the exact items, prices and address that were shown
  step        integer NOT NULL CHECK (step IN (1, 2)),    -- 2 = the extra "are you sure?" for costly orders
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);
CREATE INDEX IF NOT EXISTS confirmations_user_idx ON confirmations (user_id);

CREATE TABLE IF NOT EXISTS orders (
  id               text PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id    text NOT NULL REFERENCES restaurants(id),
  confirmation_id  text NOT NULL UNIQUE REFERENCES confirmations(id),  -- UNIQUE: one confirmation, one order
  total            integer NOT NULL,
  address          text NOT NULL,
  prep_minutes     integer NOT NULL,
  travel_minutes   integer NOT NULL,
  placed_at        timestamptz NOT NULL DEFAULT now(),
  cancelled_at     timestamptz
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, placed_at DESC);

-- Name and price are copied, so an old order stays correct if the menu changes later.
CREATE TABLE IF NOT EXISTS order_items (
  order_id  text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id   text NOT NULL REFERENCES dishes(id),
  name      text NOT NULL,
  price     integer NOT NULL,
  quantity  integer NOT NULL,
  PRIMARY KEY (order_id, dish_id)
);

-- Genie's chats, one row per step: what the user said, each tool call, its result, and Genie's reply.
CREATE TABLE IF NOT EXISTS chat_steps (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- also keeps the steps in order
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  step        jsonb NOT NULL,                                   -- in Gemini's own format, so it can be sent back as it is
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_steps_user_idx ON chat_steps (user_id, id);
