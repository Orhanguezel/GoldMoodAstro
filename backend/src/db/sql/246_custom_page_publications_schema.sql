-- Blog yazısının okuma onayı ve yayın saati. Onay yalnız okunan metne bağlıdır (approval_hash).
CREATE TABLE IF NOT EXISTS custom_page_publications (
  custom_page_id CHAR(36) NOT NULL,
  approval_hash  CHAR(64) NULL,
  approved_at    DATETIME(3) NULL,
  editor_note    TEXT NULL,
  publish_at     DATETIME(3) NULL,
  updated_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (custom_page_id),
  KEY custom_page_publications_due_idx (publish_at),
  CONSTRAINT fk_custom_page_publications_page FOREIGN KEY (custom_page_id)
    REFERENCES custom_pages (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
