CREATE TABLE IF NOT EXISTS app_blobs (
  store_name text NOT NULL,
  blob_key text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_name, blob_key)
);
