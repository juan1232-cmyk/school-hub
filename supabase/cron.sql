-- Sincronizacion automatica cada 30 minutos (Supabase pg_cron + pg_net).
-- Ejecutar UNA vez en Supabase > SQL Editor, despues de desplegar la app.
-- Sustituye los dos valores entre <...> antes de ejecutarlo.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Guarda la URL publica de la app y el CRON_SECRET en Vault (cifrados en la base de datos).
select vault.create_secret('https://<TU-APP>.vercel.app', 'mi_hub_app_url', 'URL publica de Mi Hub Escolar');
select vault.create_secret('<EL-MISMO-CRON_SECRET-QUE-EN-VERCEL>', 'mi_hub_cron_secret', 'Secreto del endpoint /api/cron/sync');

-- Cada 30 minutos llama a GET /api/cron/sync con "Authorization: Bearer <CRON_SECRET>".
select cron.schedule(
  'mi-hub-sync',
  '*/30 * * * *',
  $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'mi_hub_app_url') || '/api/cron/sync',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'mi_hub_cron_secret')
    ),
    timeout_milliseconds := 55000
  );
  $$
);

-- Comprobar las ultimas ejecuciones:
--   select * from cron.job_run_details order by start_time desc limit 10;
--   select * from net._http_response order by created desc limit 10;

-- Para quitar la tarea:
--   select cron.unschedule('mi-hub-sync');
