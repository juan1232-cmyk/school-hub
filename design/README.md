# Diseño

Propuestas de rediseño de la interfaz de Mi Hub Escolar, hechas como lienzo de Claude Design. Cada archivo de `canvas/` es una pantalla.

Hay tres versiones:

| Prefijo | Estilo | Estado |
| --- | --- | --- |
| `V4-` | Tipo Notion: páginas con título grande, etiquetas de colores suaves, tablas y listas | Propuesta actual |
| `V3-` | Tipo ChatGPT: blanco, barra para escribir y añadir, botones redondos | Alternativa |
| sin prefijo | Crema: la primera propuesta, con el tema claro crema | Alternativa |

Cada versión tiene las mismas siete pantallas: Inicio (móvil), Calendario, Examen, Tareas, Notas, Añadir e Inicio (escritorio).

Reglas que comparten todas:

- El calendario solo muestra exámenes, entregas y cuestionarios.
- Las sesiones de estudio aparecen dentro de cada examen y en "Hoy" en Inicio, no en el calendario.
- Texto de 15 a 17 px en gris oscuro; todo lo que se toca mide al menos 44 px.
- Cuatro secciones: Inicio, Calendario, Tareas y Notas (Asignaturas está dentro de Notas).

Los archivos `.dc.html` necesitan el visor de Claude Design (`support.js`), que no está en este repositorio. Fuera de él se pueden abrir en el navegador, pero sin las fuentes ni los enlaces entre pantallas. `canvas.json` guarda la posición de cada pantalla en el lienzo.

La app todavía usa el diseño anterior; estas pantallas son la referencia para cambiarla.
