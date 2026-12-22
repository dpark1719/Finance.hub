-- Scheduled job uses a narrowly scoped worker secret kept in Supabase Vault.
-- Vault entries financehub_catalyst_token and financehub_catalyst_anon_jwt
-- are provisioned separately; values are never part of the migration or repository.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- No public function or plaintext credential in the job. The worker also enforces
-- a global DB lease, so manual invocations cannot overlap and exceed SEC rates.
select cron.schedule(
  'financehub-catalyst-evidence',
  '7,37 13-23 * * 1-5',
  $job$
  select net.http_post(
    url := 'https://ogaqqxppwvmuvrgfiugi.supabase.co/functions/v1/catalyst-evidence',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='financehub_catalyst_anon_jwt' limit 1),
      'x-evidence-token', (select decrypted_secret from vault.decrypted_secrets where name='financehub_catalyst_token' limit 1)
    ),
    body := '{"mode":"refresh"}'::jsonb,
    timeout_milliseconds := 130000
  );
  $job$
);
