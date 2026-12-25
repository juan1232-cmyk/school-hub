# Mi Hub Escolar

Un sitio personal donde vive todo el trabajo del instituto: tareas y fechas de entrega del aula virtual de EducaMadrid (Moodle), exámenes con cuenta atrás, un calendario grande, un planificador de estudio sencillo y las notas. Funciona en el ordenador y en el móvil (se puede instalar como app). Solo puede entrar su dueño.

## Qué hace

- **Inicio**: cuenta atrás de los próximos 3 exámenes, lo de hoy, lo de esta semana y lo atrasado.
- **Calendario**: vista de mes, semana y lista. Colores por asignatura, exámenes destacados. Arrastra para mover, pulsa un hueco para crear.
- **Tareas**: entregas y cuestionarios del aula virtual, con filtros y casilla de "hecha".
- **Asignaturas** y **Notas**: próximas fechas, notas con media ponderada, enlace al curso.
- **Planificar estudio**: propone bloques de estudio antes de cada examen respetando tus horas libres.
- **Estudiar**: temporizador que marca las sesiones del plan y suma el tiempo real de cada semana. Tres tipos de sesión: ejercicios, simulacro (sin pausa, y al acabar se corrige) y errores.
- **Errores**: cada problema fallado se apunta con foto o texto y su motivo. Vuelve a los 2 días, luego a los 4, y siempre antes del examen. Se cierra al hacerlo bien dos veces seguidas.
- **Añadir rápido**: Ctrl+K (o el botón + en el móvil). Escribe "examen mates jueves" y listo.
- **Sincronización** con el aula virtual al abrir la app (si han pasado más de 15 minutos), con el botón "Sincronizar" y cada 30 minutos de forma automática.

## Tecnología

Next.js 15 (App Router) + TypeScript + Tailwind CSS + shadcn/ui, Supabase (Postgres + Auth con enlace mágico + Row Level Security), FullCalendar, chrono-node, date-fns (zona horaria Europe/Madrid), zod y vitest. El diseño usa los colores y tipografía de cursor.com.

## Requisitos

- Node.js 22 o superior y npm.
- Un proyecto de Supabase (el plan gratuito basta).
- Opcional para publicarlo: una cuenta de Vercel.

## Puesta en marcha en tu ordenador

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Copia `.env.example` a `.env.local` y rellena:

   | Variable | De dónde sale |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase > Project Settings > API Keys (clave publicable o "anon") |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API Keys (clave secreta / "service_role"). Solo en el servidor, nunca en el navegador. |
   | `TOKEN_ENCRYPTION_KEY` | 32 bytes aleatorios en base64 (ver abajo) |
   | `CRON_SECRET` | Una cadena larga y aleatoria (ver abajo) |
   | `OWNER_EMAIL` | Opcional: el único correo que puede recibir enlaces de acceso |

   Para generar las dos claves:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Arranca la app:

   ```bash
   npm run dev
   ```

   Abre http://localhost:3000, escribe tu correo y pulsa el enlace que te llega (en el mismo navegador) o escribe el código del correo.

## Configurar Supabase

1. **Base de datos**: ejecuta en orden los archivos de `supabase/migrations/` en Supabase > SQL Editor (o con `supabase db push`). Crean las tablas con Row Level Security: cada fila solo la puede ver su dueño.
2. **Auth > URL Configuration**:
   - *Site URL*: la dirección de la app (`http://localhost:3000` en local o tu dominio de Vercel).
   - *Redirect URLs*: añade `http://localhost:3000/auth/confirm` y `https://<tu-app>.vercel.app/auth/confirm`.
3. **Auth > Email Templates > Magic Link**: para poder entrar también con un código (útil en iPhone, donde la app instalada no comparte sesión con Safari), usa una plantilla como esta:

   ```html
   <h2>Tu acceso a Mi Hub Escolar</h2>
   <p>Tu código: <strong>{{ .Token }}</strong></p>
   <p>O pulsa este enlace:
     <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/">Entrar</a>
   </p>
   ```

4. **Cierra el registro**: cuando ya hayas entrado una vez con tu correo, ve a Auth > Sign In / Providers y desactiva "Allow new users to sign up". Así nadie más puede crear una cuenta.

## Conectar el aula virtual

1. **Encuentra la dirección**: abre tu aula virtual en el navegador. La dirección tiene esta forma:

   `https://aulavirtual33.educa.madrid.org/ies.tucentro.madrid/`

   Copia desde `https://` hasta el nombre de tu centro, incluido. Si pegas una dirección más larga (por ejemplo terminada en `/my/` o `/course/view.php?id=12`), la app la recorta sola. Solo se aceptan direcciones de `educa.madrid.org`.

2. **Ajustes > Aula virtual**: escribe la dirección, tu usuario y tu contraseña de EducaMadrid y pulsa **Conectar**. La app pide a Moodle un acceso de la app oficial de Moodle (servicio `moodle_mobile_app`). **La contraseña solo se usa en ese momento: no se guarda ni se escribe en ningún registro.** Lo que se guarda es el token de acceso, cifrado.

3. **Conectar con token**: si tu centro usa otro inicio de sesión, entra en el aula virtual, ve a *Preferencias > Claves de seguridad* y copia el token del servicio "Moodle mobile web service". Pégalo en "Conectar con un token".

**Si tu centro tiene desactivado el acceso por la app de Moodle**, verás el aviso "Tu aula virtual no permite el acceso por la app de Moodle". La app sigue funcionando igual: añade tus tareas, exámenes y notas a mano.

Raíces/Roble no tiene una API pública: los exámenes y notas de ahí se añaden a mano.

## Publicar en Vercel

1. `vercel login` y después `vercel` desde esta carpeta (o importa el repositorio en vercel.com).
2. En Vercel > Settings > Environment Variables añade las mismas variables de `.env.local`.
3. La región ya está fijada en `cdg1` (París) con `vercel.json`, cerca de Madrid.
4. Añade la URL de Vercel a las *Redirect URLs* de Supabase (ver arriba).

## Sincronización automática cada 30 minutos

El plan gratuito de Vercel solo permite cron diario, así que la sincronización la lanza Supabase:

1. Despliega la app y apunta su URL pública.
2. Abre `supabase/cron.sql`, sustituye `<TU-APP>` y el `CRON_SECRET`, y ejecútalo en Supabase > SQL Editor.
3. Comprueba que `last_sync_at` (Ajustes > Aula virtual) se actualiza cada media hora.

El endpoint `GET /api/cron/sync` solo responde si recibe `Authorization: Bearer <CRON_SECRET>`.

## Pruebas

```bash
npm test          # vitest: clasificador, planificador, sincronización con datos de Moodle grabados, cifrado, fechas...
npm run typecheck # TypeScript
npm run lint      # ESLint
```

Los datos de ejemplo de Moodle están en `tests/fixtures/moodle/`.

## Seguridad

- **Row Level Security** en todas las tablas: cada fila pertenece a un usuario y solo él puede leerla o cambiarla. Las referencias entre tablas impiden apuntar a datos de otra cuenta.
- **Token de Moodle cifrado** con AES-256-GCM (`TOKEN_ENCRYPTION_KEY`). El navegador no puede leer esa columna: solo el servidor la usa.
- **La contraseña de EducaMadrid nunca se guarda** ni aparece en los registros.
- La clave `SUPABASE_SERVICE_ROLE_KEY` solo se usa en el servidor, y cada consulta con ella filtra por usuario.
- Acceso de un solo usuario: `OWNER_EMAIL` y el registro cerrado en Supabase.

## Estructura

```
src/app/            páginas (inicio, calendario, tareas, asignaturas, notas, ajustes, login) y rutas /api
src/app/actions/    acciones del servidor (crear, editar, mover, notas, conectar Moodle...)
src/components/     interfaz (menú, añadir rápido, panel de detalles, sincronización)
src/lib/moodle/     cliente de Moodle, clasificador y sincronización
src/lib/planner.ts  planificador de estudio
src/lib/i18n/es.ts  todos los textos de la interfaz
supabase/           migración de la base de datos y cron
tests/              pruebas y datos de ejemplo
```
