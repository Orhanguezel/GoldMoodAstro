-- Türkiye ödemeleri için Shopier ürün/sipariş eşleşmesi. Kimlik bilgileri env'dedir.
CREATE TABLE IF NOT EXISTS shopier_checkout_sessions (
  order_id CHAR(36) PRIMARY KEY,
  product_id VARCHAR(64) NULL,
  provider_order_id VARCHAR(255) NULL,
  checkout_url TEXT NULL,
  state VARCHAR(24) NOT NULL DEFAULT 'initializing',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY shopier_product_unique (product_id),
  UNIQUE KEY shopier_order_unique (provider_order_id),
  CONSTRAINT fk_shopier_checkout_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Bir siparişin ödeme sağlayıcısı ilk checkout isteğinde sabitlenir.
CREATE TABLE IF NOT EXISTS order_checkout_routes (
  order_id CHAR(36) PRIMARY KEY,
  provider VARCHAR(20) NOT NULL,
  checkout_id VARCHAR(255) NULL,
  checkout_url TEXT NULL,
  currency CHAR(3) NULL,
  amount DECIMAL(12,2) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_order_checkout_route_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS shopier_refund_requests (
  order_id CHAR(36) PRIMARY KEY,
  refund_id VARCHAR(255) NULL,
  state VARCHAR(24) NOT NULL DEFAULT 'requesting',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY shopier_refund_id_unique (refund_id),
  CONSTRAINT fk_shopier_refund_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO payment_gateways (id, name, slug, is_active, is_test_mode, config)
VALUES ('24200000-0000-4000-8000-000000000001', 'Shopier', 'shopier', 0, 0, '{}')
ON DUPLICATE KEY UPDATE name = VALUES(name);
