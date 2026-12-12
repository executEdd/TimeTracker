# Privacidad

Qué datos captura el sistema, dónde quedan, quién los ve y con qué base legal. Revisado en diciembre de 2026 contra la LFPDPPP vigente (DOF 20/03/2025). **Un abogado debe validar las bases legales y el aviso de privacidad antes de usar el sistema con datos reales.** El borrador del aviso para el personal está en [aviso-privacidad.md](aviso-privacidad.md).

## Qué se captura

| Dato | Origen | ¿Se envía a Supabase? | Base legal (por validar) |
|---|---|---|---|
| Ejecutable de la ventana activa | `capture/window.rs` | Sí | Relación laboral (LFPDPPP art. 9, fr. IV) |
| Título de la ventana | `capture/window.rs` | Sí | Relación laboral |
| Ruta del archivo | `capture/file_path.rs` | Sí | Relación laboral |
| URL y título de la pestaña | `capture/browser.rs` | Sí | Relación laboral |
| Periodos de inactividad y qué se decidió con ellos | `idle/detector.rs` | Sí | Relación laboral |
| Reuniones, llamadas, actividades manuales y sus notas | agente y web | Sí | Relación laboral |
| Equipo, usuario de Windows e instalación del agente (`agent_id`) | `auth.rs`, al iniciar sesión (decisión 009) | Sí (`AgentSession`) | Relación laboral |
| Nombre, correo, rol y costo por hora del contador | web (Usuarios y tarifas) | Sí | Relación laboral. El costo puede ser un dato patrimonial (art. 7): que el abogado diga si basta el art. 9, fr. IV |
| Foto de perfil | web (Mi perfil); la ven todos los usuarios y se puede quitar | Sí (`UserAvatar`) | Consentimiento: es voluntaria |
| Chat de Telegram vinculado y texto de los mensajes al bot | `backend/src/telegram` (decisión 011) | Sí: el identificador del chat en `User` y cada mensaje como evento `manual` | Consentimiento: es voluntario |
| Notas de voz al bot | `telegram.bot.ts` | No: se transcriben y el audio no se guarda | Consentimiento |

La ventana activa solo se lee dentro del horario que fija el administrador en Ajustes (decisión 014). Las reuniones, las llamadas y las actividades manuales las inicia el contador y se registran a cualquier hora.

El agente no captura nada hasta que el usuario acepta el aviso de privacidad vigente (decisión 015). La aceptación queda en `PrivacyAcceptance` con la versión, el texto, la fecha y dónde fue.

Sin capturas de pantalla, sin registro de teclas y sin leer el contenido de archivos, celdas, correos, mensajes ni formularios.

## Almacenamiento local

La cola local se guarda en SQLite. El payload de cada evento (título, ruta, URL) se cifra con DPAPI de usuario y solo lo puede abrir el mismo usuario de Windows. Quedan sin cifrar el `event_id`, las fechas y el estado de sincronización. El token del agente y la lista de carpetas de los clientes también van cifrados con DPAPI (`token.bin`, `folders.bin`).

## Cuánto se conserva

| Dato | Plazo | Cómo se borra |
|---|---|---|
| Eventos: títulos, rutas, URL y notas | 90 días, configurable de 30 a 1825 en Ajustes | Solo, una vez al día (`backend/src/retention`). No se puede recuperar |
| Bloques: horas por cliente y proceso, programas usados y nota | Sin límite | No se borran: de ellos salen los reportes |
| Constancias de aceptación del aviso | Sin límite | No se borran |
| Cola local del agente | Hasta que el backend confirma cada evento | Solo |

Los respaldos de la base (Supabase) conservan lo borrado hasta que vencen.

## Quién ve qué

| Rol | Ve |
|---|---|
| `OPERATOR` | Solo su propio registro, con el detalle de programas, títulos, rutas y URL |
| `SUPERVISOR` | El registro de todo el personal, con ese mismo detalle (`GET /blocks/:id/events`), y los reportes de horas, actividades, tiempo no registrado y reprocesos. No ve costos, tarifas ni rentabilidad |
| `ADMIN` y `SUPERUSER` | Todo lo anterior, más los costos por hora, las tarifas y la rentabilidad |

## IA de la web (decisión 010)

Las funciones de IA usan el proveedor que elija administración en Ajustes (Claude, ChatGPT, Gemini u OpenRouter, decisión 016) y solo las llama el backend, con la llave del despacho, que se guarda cifrada. Los demás usuarios solo las tienen si administración lo activa. La IA solo sugiere: nada se guarda sin que el usuario lo acepte en la web. Sin llave, la web no muestra estas funciones; sin internet, responden con un error y el resto sigue igual.

| Función | Qué se envía al proveedor de IA | Qué no se envía |
|---|---|---|
| Sugerir cliente y proceso de un bloque | Ejecutables, títulos de ventana y de pestaña, dominio de la URL, notas de llamadas y actividades manuales; catálogo de clientes (nombre, alias, empresas de Aspel) y de procesos | Rutas de archivos, la URL completa, parámetros de la URL, contenido de archivos |
| Nota de lo que se hizo en un bloque | Lo mismo que la sugerencia, más el cliente y el proceso del bloque | Lo mismo |
| Explicar la rentabilidad (ADMIN y SUPERUSER) | Números ya sumados por cliente, actividad y contador: horas, costo, ingreso, margen, tarifa y reprocesos; nombres de clientes y contadores | Títulos, rutas y URLs |
| Preguntas sobre los reportes | La pregunta y las cifras de los reportes que pide la IA, con los mismos permisos que el rol de quien pregunta | Lo que ese rol no puede ver en la web |

Antes de enviar, el backend tapa RFC, CURP y correos en los títulos y las notas (`backend/src/ai/redact.ts`).

## Proveedores

Tratan los datos por cuenta del despacho (encargados, LFPDPPP art. 2, fr. XII). Comunicarles datos no es una transferencia (art. 2, fr. XX).

| Proveedor | Para qué | Dónde | Qué dicen sus términos |
|---|---|---|---|
| Supabase (sobre Amazon Web Services) | Base de datos | EE. UU. (`us-east-1`) | Actúa como encargado según su DPA |
| OpenAI, Google u OpenRouter, si administración elige uno en lugar de Anthropic | Funciones de IA | Según el proveedor; OpenRouter, también según el modelo | Por revisar antes de usarlo. Gemini, solo con facturación activa |
| Anthropic | Funciones de IA | EE. UU. | No entrena modelos con los datos de la API y los borra en 30 días, salvo excepciones (contenido marcado por sus filtros, acuerdos especiales) |
| Google, Gemini API | Transcribir las notas de voz del bot | Donde Google tenga instalaciones | **Solo con un proyecto con facturación activa:** en la cuota gratuita Google usa el audio para mejorar sus productos y puede revisarlo una persona. En la de pago no lo usa para eso y guarda registros hasta 55 días para detectar abusos |

Telegram no es proveedor del despacho: cada contador usa su propia cuenta, con la política de privacidad de Telegram. El bot recibe el identificador del chat, el nombre, el usuario, el idioma y los mensajes; el despacho guarda solo el identificador y el texto.

Fuentes: [términos comerciales de Anthropic](https://www.anthropic.com/legal/commercial-terms), [retención de la API](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [términos adicionales de la Gemini API](https://ai.google.dev/gemini-api/terms), [DPA de Supabase](https://supabase.com/legal/dpa), [política de Telegram](https://telegram.org/privacy).

## Pendientes antes de producción

- [ ] Que un abogado valide las bases legales y el [aviso de privacidad](aviso-privacidad.md), y entregarlo a cada contador (con acuse) antes de instalar el agente.
- [ ] Escribir en Ajustes los datos del despacho para el aviso simplificado y publicar el integral: sin ellos los agentes no capturan.
- [ ] Definir con el abogado cuánto se conservan los bloques y las constancias: el sistema solo borra el detalle.
- [ ] Transcribir voz solo con una llave de Gemini de un proyecto con facturación activa, o dejar `GEMINI_API_KEY` vacía: el bot pide entonces que se escriba el mensaje.
- [ ] Decidir si TimeTracker será el registro electrónico de jornada que pide la reforma a la LFT (art. 132, fr. XXXIV; sus reglas aplican desde 2027). Ese registro solo necesita la hora de inicio y fin.
