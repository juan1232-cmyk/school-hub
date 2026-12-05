# Estado del proyecto (handoff)

Plan original: ver la conversacion. Diseno: tokens reales de cursor.com (en `src/app/globals.css`).

## Hecho
- Supabase: proyecto `mi-hub-escolar` (eu-west-3). Migracion aplicada: `supabase/migrations/20261204000000_init.sql` (RLS en todo, FKs compuestas, token no legible desde el navegador). Asesor de seguridad: 0 avisos.
- Libreria (`src/lib`): fechas Europe/Madrid, i18n `es.ts`, crypto AES-256-GCM, cliente Moodle (`moodle/`: url, params, client, errors, classify, mappers, sync, store, run), planner, quick add (parser propio + chrono.es de respaldo), grades, validation (zod), item-times, agenda, data, auth.
- Tests: `npm test` -> 188 pasan (classify, planner, params, sync con fixtures en `tests/fixtures/moodle`, crypto, url, quick add, grades, mappers, dates).
- Server actions: `src/app/actions/` (items, subjects, grades, settings, moodle, auth).
- Rutas: `/auth/confirm`, `POST /api/sync`, `GET /api/cron/sync`, middleware de sesion.
- UI: globals.css (claro/oscuro), botones/inputs estilo Cursor, AppShell (sidebar, tabs moviles, FAB), quick add (Ctrl+K), drawer de elementos, ItemRow, sync (auto + boton), tema, CountdownCard, pagina Inicio `src/app/(app)/page.tsx`.

## Falta
1. Paginas: `/calendario` (FullCalendar + luxon3, propuestas de estudio con `?plan=`), `/tareas` (filtros por URL), `/asignaturas` y `/asignaturas/[id]`, `/notas`, `/ajustes` (conectar Moodle, preferencias, colores, tema, cerrar sesion), `/login` (enlace + codigo), not-found/error.
2. PWA: `src/app/manifest.ts`, iconos (script con sharp), `icon.svg`, `apple-icon.png`.
3. `vercel.json` (regions cdg1), README en espanol, `supabase/cron.sql` (pg_cron + pg_net + Vault).
4. `npm run typecheck`, `npm run lint`, `npm run build` (aun no ejecutados sobre la UI).
5. Verificacion en navegador (escritorio y movil) y prueba de RLS con dos usuarios.
6. Necesita del usuario: `SUPABASE_SERVICE_ROLE_KEY` en `.env.local`, `vercel login`, en Supabase Auth: Site URL / Redirect URLs y plantilla del email con `{{ .Token }}`; desactivar registros tras crear la cuenta.
