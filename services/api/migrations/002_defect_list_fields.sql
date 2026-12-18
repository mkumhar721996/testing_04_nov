ALTER TABLE defects
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS component_id uuid REFERENCES components(id),
  ADD COLUMN IF NOT EXISTS severity text;

CREATE INDEX IF NOT EXISTS defects_status_idx ON defects (status);
CREATE INDEX IF NOT EXISTS defects_component_idx ON defects (component_id);
CREATE INDEX IF NOT EXISTS defects_owner_idx ON defects (owner_id);
CREATE INDEX IF NOT EXISTS defects_severity_idx ON defects (severity);
