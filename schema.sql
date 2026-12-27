CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT,                       -- NULL for eval users: they cannot log in
  city          TEXT NOT NULL CHECK (city IN ('Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune')),
  address       TEXT NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  diet          TEXT NOT NULL CHECK (diet IN ('veg','jain','eggetarian','nonveg')),
  allergens     TEXT[] NOT NULL DEFAULT '{}',
  budget        INT CHECK (budget > 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE api_tokens (
  token_hash TEXT PRIMARY KEY,              -- sha256 of the token, never the token
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('web','mcp','eval')),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE restaurants (
  id         TEXT PRIMARY KEY,              -- R001..R120, unchanged
  name       TEXT NOT NULL,
  city       TEXT NOT NULL,
  cuisine    TEXT NOT NULL,
  lat        DOUBLE PRECISION NOT NULL,
  lng        DOUBLE PRECISION NOT NULL,
  rating     NUMERIC(2,1) NOT NULL,
  open_hours TEXT NOT NULL,
  is_open    BOOLEAN NOT NULL,
  price_band INT NOT NULL
);                                          -- no description column, on purpose
CREATE INDEX ON restaurants (city, cuisine) WHERE is_open;

CREATE TABLE dishes (
  id            TEXT PRIMARY KEY,           -- D0001..D3000, unchanged
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  name          TEXT NOT NULL,
  veg_type      TEXT NOT NULL CHECK (veg_type IN ('veg','egg','nonveg')),
  jain_friendly BOOLEAN NOT NULL,
  spice_level   INT NOT NULL CHECK (spice_level BETWEEN 0 AND 5),
  allergens     TEXT[] NOT NULL,
  price         INT NOT NULL CHECK (price > 0),
  prep_minutes  INT NOT NULL,
  rating        NUMERIC(2,1) NOT NULL
);
CREATE INDEX ON dishes (restaurant_id);

CREATE TABLE carts (
  user_id         BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  avoid_allergens TEXT[] NOT NULL DEFAULT '{}',  -- extra allergies said in chat
  diet            TEXT CHECK (diet IN ('veg','jain','eggetarian')),  -- stricter diet said in chat
  max_total       INT CHECK (max_total > 0),     -- limit said in chat
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE cart_items (
  user_id  BIGINT NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
  dish_id  TEXT NOT NULL REFERENCES dishes(id),
  quantity INT NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  PRIMARY KEY (user_id, dish_id)
);

CREATE TABLE confirmations (
  id              TEXT PRIMARY KEY,         -- secrets.token_urlsafe(16)
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_hash       TEXT NOT NULL,
  total           INT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL,
  second_asked_at TIMESTAMPTZ,              -- set by the first place_order on a big order
  used_at         TIMESTAMPTZ
);

CREATE TABLE orders (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  confirmation_id TEXT NOT NULL UNIQUE REFERENCES confirmations(id),
  restaurant_id   TEXT NOT NULL REFERENCES restaurants(id),
  address         TEXT NOT NULL,
  total           INT NOT NULL,
  eta_minutes     INT NOT NULL,
  placed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at    TIMESTAMPTZ
);
CREATE INDEX ON orders (user_id, placed_at DESC);

CREATE TABLE order_items (
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id  TEXT NOT NULL REFERENCES dishes(id),
  name     TEXT NOT NULL,                   -- copied, so history never changes
  price    INT NOT NULL,
  quantity INT NOT NULL,
  PRIMARY KEY (order_id, dish_id)
);

CREATE TABLE messages (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('user','assistant','tool')),
  content    JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON messages (user_id, id);
