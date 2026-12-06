ALTER TABLE agency_records ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
CREATE TABLE care_equipment_requests (
  request_id TEXT NOT NULL REFERENCES care_requests(id),
  item_key TEXT NOT NULL,
  inventory_id TEXT REFERENCES agency_records(id),
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('Rent','Buy','Either')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 25),
  periods INTEGER NOT NULL CHECK (periods BETWEEN 1 AND 24),
  rate_minor INTEGER,
  billing_unit TEXT,
  issued_name TEXT,
  issued_at TEXT,
  issued_quantity INTEGER CHECK (issued_quantity BETWEEN 1 AND 25),
  issued_mode TEXT CHECK (issued_mode IN ('Rent','Buy')),
  returned_at TEXT,
  PRIMARY KEY (request_id, item_key)
);
--> statement-breakpoint
CREATE TRIGGER care_equipment_issue_stock
AFTER UPDATE OF issued_at ON care_equipment_requests
WHEN OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL AND NEW.inventory_id IS NOT NULL
BEGIN
  UPDATE agency_records
  SET detail=json_set(detail,'$.quantity',CAST(CAST(json_extract(detail,'$.quantity') AS INTEGER)-NEW.issued_quantity AS TEXT)),
    revision=revision+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.inventory_id AND module='inventory';
END;
--> statement-breakpoint
CREATE TRIGGER care_equipment_return_stock
AFTER UPDATE OF returned_at ON care_equipment_requests
WHEN OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL AND NEW.inventory_id IS NOT NULL
BEGIN
  UPDATE agency_records
  SET detail=json_set(detail,'$.quantity',CAST(CAST(json_extract(detail,'$.quantity') AS INTEGER)+NEW.issued_quantity AS TEXT)),
    revision=revision+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.inventory_id AND module='inventory';
END;
