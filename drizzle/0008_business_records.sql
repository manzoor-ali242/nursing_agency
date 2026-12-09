ALTER TABLE care_requests ADD COLUMN billing_only INTEGER NOT NULL DEFAULT 0 CHECK (billing_only IN (0,1));
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN invoice_date TEXT;
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN billing_phone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN billing_email TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN billing_reference TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0);
--> statement-breakpoint
ALTER TABLE care_invoices ADD COLUMN billing_address TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE inventory_movements (
  number INTEGER PRIMARY KEY,
  inventory_id TEXT NOT NULL REFERENCES agency_records(id),
  sku TEXT NOT NULL,
  item_name TEXT NOT NULL,
  before_quantity INTEGER NOT NULL,
  after_quantity INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER inventory_opening_stock
AFTER INSERT ON agency_records
WHEN NEW.module='inventory'
BEGIN
  INSERT INTO inventory_movements(inventory_id,sku,item_name,before_quantity,after_quantity,reason)
  VALUES(NEW.id,json_extract(NEW.detail,'$.sku'),json_extract(NEW.detail,'$.name'),0,
    CAST(json_extract(NEW.detail,'$.quantity') AS INTEGER),'Opening stock');
END;
--> statement-breakpoint
CREATE TRIGGER inventory_stock_movement
AFTER UPDATE OF detail ON agency_records
WHEN NEW.module='inventory' AND
  CAST(json_extract(OLD.detail,'$.quantity') AS INTEGER)<>CAST(json_extract(NEW.detail,'$.quantity') AS INTEGER)
BEGIN
  INSERT INTO inventory_movements(inventory_id,sku,item_name,before_quantity,after_quantity,reason,reference)
  VALUES(NEW.id,json_extract(NEW.detail,'$.sku'),json_extract(NEW.detail,'$.name'),
    CAST(json_extract(OLD.detail,'$.quantity') AS INTEGER),CAST(json_extract(NEW.detail,'$.quantity') AS INTEGER),
    COALESCE(NULLIF(json_extract(NEW.detail,'$.stockReason'),''),'Stock adjustment'),
    COALESCE(json_extract(NEW.detail,'$.stockReference'),''));
END;
--> statement-breakpoint
DROP TRIGGER care_equipment_issue_stock;
--> statement-breakpoint
CREATE TRIGGER care_equipment_issue_stock
AFTER UPDATE OF issued_at ON care_equipment_requests
WHEN OLD.issued_at IS NULL AND NEW.issued_at IS NOT NULL AND NEW.inventory_id IS NOT NULL
BEGIN
  UPDATE agency_records
  SET detail=json_set(detail,'$.quantity',CAST(CAST(json_extract(detail,'$.quantity') AS INTEGER)-NEW.issued_quantity AS TEXT),
    '$.stockReason',CASE NEW.issued_mode WHEN 'Rent' THEN 'Rental delivery' ELSE 'Sale delivery' END,'$.stockReference',NEW.request_id),
    revision=revision+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.inventory_id AND module='inventory';
END;
--> statement-breakpoint
DROP TRIGGER care_equipment_return_stock;
--> statement-breakpoint
CREATE TRIGGER care_equipment_return_stock
AFTER UPDATE OF returned_at ON care_equipment_requests
WHEN OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL AND NEW.inventory_id IS NOT NULL
BEGIN
  UPDATE agency_records
  SET detail=json_set(detail,'$.quantity',CAST(CAST(json_extract(detail,'$.quantity') AS INTEGER)+NEW.issued_quantity AS TEXT),
    '$.stockReason','Rental return','$.stockReference',NEW.request_id),
    revision=revision+1,updated_at=CURRENT_TIMESTAMP
  WHERE id=NEW.inventory_id AND module='inventory';
END;
