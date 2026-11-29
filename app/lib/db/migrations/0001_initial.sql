-- 0001_initial: every entity of docs/data-model.md. APPEND-ONLY: never edit this file once released; add 0002_*.sql.
-- Conventions: money = INTEGER whole Toman. Instants = UTC ISO text (24 chars, sortable). business_date = Tehran
-- calendar date YYYY-MM-DD (ADR-003). Nothing is deleted: archived_at / status / voided_at.
-- Keep ";" out of comments and string literals (statements are split on line-ending semicolons).
-- Restore replays migrations over an existing device_local table, so it is created IF NOT EXISTS.

CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name TEXT NOT NULL DEFAULT '',
  logo_b64 TEXT,
  shop_phone TEXT NOT NULL DEFAULT '',
  shop_address TEXT NOT NULL DEFAULT '',
  invoice_footer TEXT NOT NULL DEFAULT '',
  ui_language TEXT NOT NULL DEFAULT 'fa' CHECK (ui_language IN ('fa', 'ar')),
  currency_display TEXT NOT NULL DEFAULT 'toman' CHECK (currency_display IN ('toman', 'rial')),
  digits TEXT NOT NULL DEFAULT 'local' CHECK (digits IN ('local', 'latin')),
  low_stock_default INTEGER NOT NULL DEFAULT 2 CHECK (low_stock_default >= 0),
  privacy_rehide_minutes INTEGER CHECK (privacy_rehide_minutes IS NULL OR privacy_rehide_minutes BETWEEN 1 AND 1440),
  backup_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (backup_interval IN ('weekly', 'monthly')),
  last_backup_at TEXT,
  last_backup_kind TEXT CHECK (last_backup_kind IS NULL OR last_backup_kind IN ('full', 'data_only')),
  last_full_backup_at TEXT,
  next_order_number INTEGER NOT NULL DEFAULT 1 CHECK (next_order_number >= 1),
  next_purchase_number INTEGER NOT NULL DEFAULT 1 CHECK (next_purchase_number >= 1),
  next_barcode_number INTEGER NOT NULL DEFAULT 1 CHECK (next_barcode_number >= 1),
  updated_at TEXT NOT NULL
);

INSERT INTO settings (id, privacy_rehide_minutes, updated_at) VALUES (1, 5, '1970-01-01T00:00:00.000Z');

CREATE TABLE size_system (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('letters', 'numbers', 'free')),
  values_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE category (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  size_system_id TEXT NOT NULL REFERENCES size_system (id),
  low_stock_threshold INTEGER CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE product (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  category_id TEXT NOT NULL REFERENCES category (id),
  sale_price INTEGER NOT NULL CHECK (sale_price >= 0),
  low_stock_threshold INTEGER CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
  notes TEXT NOT NULL DEFAULT '',
  search_text TEXT NOT NULL DEFAULT '',
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_product_category ON product (category_id);

CREATE TABLE variant (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES product (id),
  size TEXT NOT NULL,
  colour TEXT NOT NULL,
  price_override INTEGER CHECK (price_override IS NULL OR price_override >= 0),
  barcode TEXT NOT NULL,
  avg_cost INTEGER NOT NULL DEFAULT 0 CHECK (avg_cost >= 0),
  on_hand INTEGER NOT NULL DEFAULT 0,
  reserved INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER CHECK (low_stock_threshold IS NULL OR low_stock_threshold >= 0),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_variant_barcode ON variant (barcode);
CREATE UNIQUE INDEX uq_variant_combo ON variant (product_id, size, colour);

CREATE TABLE product_photo (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES product (id),
  colour TEXT,
  width INTEGER,
  height INTEGER,
  bytes INTEGER,
  absent INTEGER NOT NULL DEFAULT 0 CHECK (absent IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_photo_product ON product_photo (product_id);

CREATE TABLE stock_movement (
  id TEXT PRIMARY KEY,
  variant_id TEXT NOT NULL REFERENCES variant (id),
  type TEXT NOT NULL CHECK (type IN ('purchase', 'sale', 'reserve', 'release', 'return_in', 'damaged', 'adjust', 'purchase_return')),
  qty_on_hand_delta INTEGER NOT NULL DEFAULT 0,
  qty_reserved_delta INTEGER NOT NULL DEFAULT 0,
  unit_cost INTEGER,
  ref_type TEXT NOT NULL CHECK (ref_type IN ('order', 'purchase', 'return', 'adjustment')),
  ref_id TEXT,
  reason TEXT,
  note TEXT,
  at TEXT NOT NULL,
  business_date TEXT NOT NULL
);
CREATE INDEX idx_movement_variant ON stock_movement (variant_id, at, id);
CREATE INDEX idx_movement_ref ON stock_movement (ref_type, ref_id);

CREATE TRIGGER trg_movement_no_update BEFORE UPDATE ON stock_movement
BEGIN
  SELECT RAISE(ABORT, 'stock_movement is append-only');
END;
CREATE TRIGGER trg_movement_no_delete BEFORE DELETE ON stock_movement
BEGIN
  SELECT RAISE(ABORT, 'stock_movement is append-only');
END;

CREATE TABLE customer (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone TEXT,
  phone_key TEXT,
  city TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  credit_balance INTEGER NOT NULL DEFAULT 0 CHECK (credit_balance >= 0),
  search_text TEXT NOT NULL DEFAULT '',
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_customer_phone ON customer (phone) WHERE phone IS NOT NULL;
CREATE INDEX idx_customer_phone_key ON customer (phone_key);

CREATE TABLE supplier (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  phone TEXT NOT NULL DEFAULT '',
  focus TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('order', 'quick_sale')),
  source TEXT NOT NULL CHECK (source IN ('whatsapp', 'telegram', 'instagram', 'walkin', 'other')),
  customer_id TEXT REFERENCES customer (id),
  status TEXT NOT NULL CHECK (status IN ('new', 'delivered', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
  invoice_discount INTEGER NOT NULL DEFAULT 0 CHECK (invoice_discount >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0,
  returned INTEGER NOT NULL DEFAULT 0,
  balance_due_date TEXT,
  exchange_of_return_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  cancel_reason TEXT,
  business_date TEXT NOT NULL,
  delivered_at TEXT,
  delivered_business_date TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_orders_number ON orders (number);
CREATE INDEX idx_orders_status_number ON orders (status, number);
CREATE INDEX idx_orders_status_date ON orders (status, business_date);
CREATE INDEX idx_orders_status_pay ON orders (status, payment_status, number);
-- The "open" tab of the orders list: new, or delivered and not fully paid. Same expression as in repositories/orders.ts.
CREATE INDEX idx_orders_open ON orders (number) WHERE (status = 'new' OR (status = 'delivered' AND payment_status <> 'paid'));
CREATE INDEX idx_orders_customer ON orders (customer_id, number);
CREATE INDEX idx_orders_source ON orders (source, number);
CREATE INDEX idx_orders_delivered_date ON orders (delivered_business_date);

CREATE TABLE order_line (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders (id),
  line_no INTEGER NOT NULL,
  variant_id TEXT NOT NULL REFERENCES variant (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  line_discount INTEGER NOT NULL DEFAULT 0 CHECK (line_discount >= 0),
  unit_cost INTEGER,
  sale_at TEXT,
  sale_business_date TEXT,
  exchange_return_id TEXT
);
CREATE UNIQUE INDEX uq_order_line_no ON order_line (order_id, line_no);
CREATE INDEX idx_order_line_variant ON order_line (variant_id);
CREATE INDEX idx_order_line_sale_date ON order_line (sale_business_date);

CREATE TABLE payment (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders (id),
  customer_id TEXT REFERENCES customer (id),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'refund')),
  method TEXT NOT NULL CHECK (method IN ('cash', 'card', 'transfer', 'store_credit')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  reference TEXT,
  note TEXT,
  received_at TEXT NOT NULL,
  business_date TEXT NOT NULL,
  voided_at TEXT,
  void_reason TEXT,
  voided_business_date TEXT,
  CHECK ((voided_at IS NULL) = (void_reason IS NULL))
);
CREATE INDEX idx_payment_order ON payment (order_id);
CREATE INDEX idx_payment_date_method ON payment (business_date, method);
CREATE INDEX idx_payment_void_date ON payment (voided_business_date) WHERE voided_business_date IS NOT NULL;
CREATE INDEX idx_payment_customer ON payment (customer_id);

CREATE TABLE installment (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders (id),
  seq INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_amount INTEGER NOT NULL DEFAULT 0,
  CHECK (paid_amount >= 0 AND paid_amount <= amount)
);
CREATE UNIQUE INDEX uq_installment_seq ON installment (order_id, seq);
CREATE INDEX idx_installment_due ON installment (due_date);

CREATE TABLE customer_reminder (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customer (id),
  installment_id TEXT REFERENCES installment (id),
  prepared_at TEXT NOT NULL,
  business_date TEXT NOT NULL
);
CREATE INDEX idx_reminder_customer ON customer_reminder (customer_id);

CREATE TABLE returns (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders (id),
  kind TEXT NOT NULL CHECK (kind IN ('return', 'exchange')),
  refund_method TEXT NOT NULL CHECK (refund_method IN ('cash', 'card', 'transfer', 'store_credit', 'none')),
  return_value INTEGER NOT NULL CHECK (return_value >= 0),
  refund_amount INTEGER NOT NULL CHECK (refund_amount >= 0),
  reason TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL,
  business_date TEXT NOT NULL
);
CREATE INDEX idx_returns_order ON returns (order_id);
CREATE INDEX idx_returns_date ON returns (business_date);

CREATE TABLE return_line (
  id TEXT PRIMARY KEY,
  return_id TEXT NOT NULL REFERENCES returns (id),
  order_line_id TEXT NOT NULL REFERENCES order_line (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  restock INTEGER NOT NULL CHECK (restock IN (0, 1)),
  refund_amount INTEGER NOT NULL CHECK (refund_amount >= 0)
);
CREATE INDEX idx_return_line_return ON return_line (return_id);
CREATE INDEX idx_return_line_order_line ON return_line (order_line_id);

CREATE TABLE purchase (
  id TEXT PRIMARY KEY,
  number INTEGER NOT NULL,
  supplier_id TEXT REFERENCES supplier (id),
  kind TEXT NOT NULL CHECK (kind IN ('purchase', 'purchase_return')),
  extra_costs INTEGER NOT NULL DEFAULT 0 CHECK (extra_costs >= 0),
  extra_note TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card', 'transfer')),
  total INTEGER NOT NULL CHECK (total >= 0),
  reason TEXT,
  notes TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL,
  business_date TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_purchase_number ON purchase (number);
CREATE INDEX idx_purchase_date ON purchase (business_date);
CREATE INDEX idx_purchase_supplier ON purchase (supplier_id);

CREATE TABLE purchase_line (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchase (id),
  variant_id TEXT NOT NULL REFERENCES variant (id),
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0),
  extra_share INTEGER NOT NULL DEFAULT 0 CHECK (extra_share >= 0),
  line_cost INTEGER NOT NULL CHECK (line_cost >= 0)
);
CREATE INDEX idx_purchase_line_purchase ON purchase_line (purchase_id);
CREATE INDEX idx_purchase_line_variant ON purchase_line (variant_id);

CREATE TABLE expense_category (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT
);

CREATE TABLE expense (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES expense_category (id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'card', 'transfer')),
  expense_date TEXT NOT NULL,
  business_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  voided_at TEXT,
  void_reason TEXT,
  voided_business_date TEXT,
  CHECK ((voided_at IS NULL) = (void_reason IS NULL))
);
CREATE INDEX idx_expense_date ON expense (business_date);
CREATE INDEX idx_expense_void_date ON expense (voided_business_date) WHERE voided_business_date IS NOT NULL;

CREATE TABLE day_close (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL,
  opening_cash INTEGER NOT NULL,
  expected_cash INTEGER NOT NULL,
  counted_cash INTEGER NOT NULL CHECK (counted_cash >= 0),
  cash_taken_out INTEGER NOT NULL DEFAULT 0 CHECK (cash_taken_out >= 0),
  difference_note TEXT NOT NULL DEFAULT '',
  totals_snapshot TEXT NOT NULL,
  closed_at TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_day_close_date ON day_close (business_date);

CREATE TRIGGER trg_day_close_no_update BEFORE UPDATE ON day_close
BEGIN
  SELECT RAISE(ABORT, 'a closed day is immutable');
END;
CREATE TRIGGER trg_day_close_no_delete BEFORE DELETE ON day_close
BEGIN
  SELECT RAISE(ABORT, 'a closed day is immutable');
END;

CREATE TABLE backup_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('full', 'data_only')),
  result TEXT NOT NULL CHECK (result IN ('shared', 'failed')),
  error TEXT,
  file_name TEXT,
  size_bytes INTEGER,
  photo_count INTEGER
);

CREATE TABLE app_log (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  level TEXT NOT NULL,
  message TEXT NOT NULL
);

-- Not in backups: the unsaved order/quick-sale entry (FR-16).
CREATE TABLE draft (
  key TEXT PRIMARY KEY,
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- DEVICE_LOCAL: never in a backup, never touched by a restore (ADR-004, ADR-008).
CREATE TABLE IF NOT EXISTS device_local (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  privacy_pin_hash TEXT,
  privacy_pin_salt TEXT,
  pin_iterations INTEGER,
  pin_failures INTEGER NOT NULL DEFAULT 0,
  pin_locked_until TEXT,
  printer_id TEXT,
  setup_complete INTEGER NOT NULL DEFAULT 0 CHECK (setup_complete IN (0, 1)),
  app_lock_enabled INTEGER NOT NULL DEFAULT 1 CHECK (app_lock_enabled IN (0, 1)),
  restore_pending INTEGER NOT NULL DEFAULT 0 CHECK (restore_pending IN (0, 1))
);
INSERT OR IGNORE INTO device_local (id) VALUES (1);
