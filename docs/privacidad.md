# Privacidad

Qué datos captura el agente, cuáles llegan a Supabase y con qué autorización.

> Pendiente de completar y validar antes de instalar en producción.

| Dato | Origen | ¿Se envía a Supabase? | Autorización |
|---|---|---|---|
| Ejecutable de la ventana activa | `capture/window.rs` | Sí | Por definir |
| Título de la ventana | `capture/window.rs` | Sí | Por definir |
| Ruta del archivo | `capture/file_path.rs` | Sí | Por definir |
| URL y título de la pestaña | `capture/browser.rs` | Sí | Por definir |
| Periodos de inactividad | `idle/detector.rs` | Sí | Por definir |
| Usuario de Windows | `auth.rs` | Sí (como identidad del token) | Por definir |

## Almacenamiento local

La cola local se guarda en SQLite. El payload de cada evento (título, ruta, URL) se cifra con DPAPI de usuario y solo lo puede abrir el mismo usuario de Windows. Quedan sin cifrar el `event_id`, las fechas y el estado de sincronización.

## IA de la web (decisión 010)

Las funciones de IA usan Claude Haiku 5.5 por la API de Anthropic y solo las llama el backend, con la llave `ANTHROPIC_API_KEY` de `backend/.env`. La IA solo sugiere: nada se guarda sin que el usuario lo acepte en la web. Sin llave o sin internet, la web no muestra estas funciones.

| Función | Qué se envía a la API de Anthropic | Qué no se envía |
|---|---|---|
| Sugerir cliente y proceso de un bloque | Ejecutables, títulos de ventana y de pestaña, dominio de la URL, notas de llamadas y actividades manuales; catálogo de clientes (nombre, alias, empresas de Aspel) y de procesos | Rutas de archivos, la URL completa, parámetros de la URL, contenido de archivos |
| Nota de lo que se hizo en un bloque | Lo mismo que la sugerencia, más el cliente y el proceso del bloque | Lo mismo |
| Explicar la rentabilidad (ADMIN y SUPERUSER) | Números ya sumados por cliente, actividad y contador: horas, costo, ingreso, margen, tarifa y reprocesos; nombres de clientes y contadores | Títulos, rutas y URLs |
| Preguntas sobre los reportes | La pregunta y las cifras de los reportes que pide la IA, con los mismos permisos que el rol de quien pregunta | Lo que ese rol no puede ver en la web |

Antes de enviar, el backend tapa RFC, CURP y correos en los títulos y las notas (`backend/src/ai/redact.ts`). El despacho debe mencionar en su aviso de privacidad que usa un proveedor de IA (Anthropic, en Estados Unidos) para estas funciones.
