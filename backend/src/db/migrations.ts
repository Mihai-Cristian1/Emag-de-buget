export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const migrations: readonly Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('CUSTOMER', 'VENDOR', 'ADMIN')),
        approval_status TEXT NOT NULL CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE user_luck (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        accumulated_active_seconds INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_active_seconds >= 0),
        last_heartbeat_at TEXT,
        last_access_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE shops (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        logo_url TEXT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        platform TEXT NOT NULL CHECK (platform IN ('STEAM', 'EPIC', 'GOG', 'PLAYSTATION', 'XBOX', 'NINTENDO', 'OTHER')),
        description TEXT NOT NULL DEFAULT '',
        base_price_cents INTEGER NOT NULL CHECK (base_price_cents > 0),
        stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
        cover_image_url TEXT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE user_prices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        base_price_cents INTEGER NOT NULL,
        tax_cents INTEGER NOT NULL,
        margin_rate REAL NOT NULL CHECK (margin_rate >= -0.2 AND margin_rate <= 0.5),
        margin_cents INTEGER NOT NULL,
        final_price_cents INTEGER NOT NULL CHECK (final_price_cents >= 1),
        luck_factor REAL NOT NULL,
        pity_count INTEGER NOT NULL DEFAULT 0,
        rolled_at TEXT NOT NULL,
        UNIQUE (user_id, listing_id)
      );

      CREATE TABLE price_rolls (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        base_price_cents INTEGER NOT NULL,
        tax_cents INTEGER NOT NULL,
        margin_cents INTEGER NOT NULL,
        final_price_cents INTEGER NOT NULL,
        margin_rate REAL NOT NULL,
        luck_factor REAL NOT NULL,
        pity_before INTEGER NOT NULL,
        pity_after INTEGER NOT NULL,
        forced_pity INTEGER NOT NULL DEFAULT 0 CHECK (forced_pity IN (0, 1)),
        created_at TEXT NOT NULL
      );

      CREATE TABLE cart_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL CHECK (quantity >= 1),
        base_price_cents INTEGER NOT NULL,
        tax_cents INTEGER NOT NULL,
        margin_cents INTEGER NOT NULL,
        final_price_cents INTEGER NOT NULL CHECK (final_price_cents >= 1),
        margin_rate REAL NOT NULL,
        locked_at TEXT NOT NULL,
        locked_until TEXT NOT NULL,
        UNIQUE (user_id, listing_id)
      );

      CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('PENDING', 'DELIVERED', 'CANCELLED')),
        subtotal_cents INTEGER NOT NULL,
        tax_cents INTEGER NOT NULL,
        margin_cents INTEGER NOT NULL,
        total_cents INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        paid_at TEXT NOT NULL,
        delivers_at TEXT NOT NULL,
        delivered_at TEXT
      );

      CREATE TABLE order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        listing_id INTEGER REFERENCES listings(id) ON DELETE SET NULL,
        shop_id INTEGER,
        shop_name TEXT NOT NULL,
        title_snapshot TEXT NOT NULL,
        platform_snapshot TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity >= 1),
        base_price_cents INTEGER NOT NULL,
        tax_cents INTEGER NOT NULL,
        margin_rate REAL NOT NULL,
        margin_cents INTEGER NOT NULL,
        final_price_cents INTEGER NOT NULL,
        item_total_cents INTEGER NOT NULL
      );

      CREATE TABLE order_item_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_item_id INTEGER NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
        key_code TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );

      CREATE TABLE emails (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        to_email TEXT NOT NULL,
        subject TEXT NOT NULL,
        body_text TEXT NOT NULL,
        body_html TEXT NOT NULL,
        template TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENT', 'FAILED')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_shops_owner_id ON shops(owner_id);
      CREATE INDEX idx_listings_shop_id ON listings(shop_id);
      CREATE INDEX idx_user_prices_listing_id ON user_prices(listing_id);
      CREATE INDEX idx_price_rolls_user_listing ON price_rolls(user_id, listing_id, created_at);
      CREATE INDEX idx_cart_items_user_id ON cart_items(user_id);
      CREATE INDEX idx_orders_user_id ON orders(user_id, created_at);
      CREATE INDEX idx_order_items_order_id ON order_items(order_id);
      CREATE INDEX idx_order_item_keys_order_item_id ON order_item_keys(order_item_id);
    `,
  },
];
