CREATE TABLE IF NOT EXISTS services(id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE IF NOT EXISTS providers(
  id int PRIMARY KEY, name text NOT NULL,
  quota int NOT NULL DEFAULT 10, active boolean NOT NULL DEFAULT true,
  sub_status text NOT NULL DEFAULT 'none', reset_at timestamptz NOT NULL DEFAULT 'epoch');
CREATE TABLE IF NOT EXISTS allocation_rules(
  service_id int REFERENCES services, provider_id int REFERENCES providers,
  mandatory boolean NOT NULL, PRIMARY KEY(service_id, provider_id));
CREATE TABLE IF NOT EXISTS rotation(service_id int PRIMARY KEY REFERENCES services, last_provider_id int NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS leads(
  id serial PRIMARY KEY, name text NOT NULL, mobile text NOT NULL, city text NOT NULL,
  service_id int NOT NULL REFERENCES services, description text NOT NULL,
  status text NOT NULL DEFAULT 'pending', reason text,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(mobile, service_id));
CREATE TABLE IF NOT EXISTS assignments(
  lead_id int REFERENCES leads, provider_id int REFERENCES providers,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(lead_id, provider_id));
CREATE TABLE IF NOT EXISTS notifications(
  lead_id int, provider_id int, status text NOT NULL DEFAULT 'pending',
  attempts int NOT NULL DEFAULT 0, error text, PRIMARY KEY(lead_id, provider_id),
  FOREIGN KEY(lead_id, provider_id) REFERENCES assignments);
CREATE TABLE IF NOT EXISTS payments(
  id text PRIMARY KEY, provider_id int NOT NULL REFERENCES providers,
  status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS webhook_events(event_id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS payment_history(
  id serial PRIMARY KEY, event_id text, payment_id text, outcome text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now());

INSERT INTO services VALUES (1,'Service 1'),(2,'Service 2'),(3,'Service 3') ON CONFLICT DO NOTHING;
INSERT INTO providers(id,name) SELECT g, 'Provider '||g FROM generate_series(1,8) g ON CONFLICT DO NOTHING;
INSERT INTO allocation_rules VALUES
 (1,1,true),(1,2,false),(1,3,false),(1,4,false),
 (2,5,true),(2,6,false),(2,7,false),(2,8,false),
 (3,1,true),(3,4,true),(3,2,false),(3,3,false),(3,5,false),(3,6,false),(3,7,false),(3,8,false)
 ON CONFLICT DO NOTHING;
INSERT INTO rotation(service_id) VALUES (1),(2),(3) ON CONFLICT DO NOTHING;

-- "used" counts this calendar month, or since the last subscription reset
CREATE OR REPLACE VIEW provider_usage AS
SELECT p.*, (SELECT count(*)::int FROM assignments a WHERE a.provider_id=p.id
   AND a.created_at >= greatest(date_trunc('month', now()), p.reset_at)) AS used
FROM providers p;
