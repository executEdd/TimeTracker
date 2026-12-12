# Registro de decisiones

Cada entrada: fecha, decisión, motivo y estado.

## 001 · Nuevo stack · 2026-12-02

**Decisión:** el agente se reescribe en Rust (servicio de Windows + app Tauri por sesión). Backend en NestJS + Prisma sobre PostgreSQL en Supabase. Frontend en React + Vite.
**Motivo:** solo se apunta a Windows (servidores RDS); Rust + Tauri da un binario nativo pequeño, ícono en bandeja y WebView2 sin runtime extra.
**Estado:** aceptada. Se descartó el prototipo anterior en Python.

## 002 · TypeScript 6 en backend y en la generación de tipos · 2026-12-02

**Decisión:** frontend y UI del agente usan TypeScript 7.0.2. El backend y `openapi-typescript` (en la raíz) usan TypeScript 6.0.x.
**Motivo:** TypeScript 7 ya no expone la API de compilador en JavaScript, y las herramientas del backend la usan. `@nestjs/cli` trae su propio `typescript ~6.0.2`; `@nestjs/swagger` (`^5.5 || ^6`), `@nestjs/schematics` (`^6`) y `ts-jest` (`<7`) lo piden como dependencia par. `openapi-typescript` 7.13 pide `^5.x`, pero con la 6 genera el mismo `schema.d.ts`; ese aviso de pnpm se acepta en `pnpm-workspace.yaml` (`peerDependencyRules`).
**Estado:** propuesta. Revisar cuando esas herramientas soporten TypeScript 7.

## 003 · Biome para formato y lint de TypeScript · 2026-12-03

**Decisión:** Biome 2.6.9 formatea y revisa TypeScript, JSON y CSS en todo el repo (`biome.json`, `pnpm lint`). Rust sigue con rustfmt y clippy.
**Motivo:** typescript-eslint 8.74 exige `typescript < 6.1`, así que no puede revisar el frontend ni la UI del agente, que usan TS 7. Biome no depende del compilador de TypeScript y es un solo binario para todo el repo. En el backend se apaga `useImportType`: la inyección de dependencias de Nest necesita los imports de clases como valores.
**Estado:** propuesta.

## 004 · React Router en el frontend · 2026-12-03

**Decisión:** react-router 8.5.3 en modo datos (`createBrowserRouter`). Cada sección tiene su URL: `/revision`, `/reportes`, `/catalogo`, `/reglas`, `/ajustes`.
**Motivo:** enlaces directos y recarga sin perder la sección; el modo datos permite usar loaders cuando lleguen las llamadas a la API.
**Estado:** aceptada.

## 005 · Sin servicio de Windows: el agente arranca con una tarea programada · 2026-12-03

**Decisión:** el agente de sesión se abre con una tarea programada "Al iniciar sesión", una instancia por sesión (`tauri-plugin-single-instance`). `crates/service` sale del workspace (`exclude`) pero se conserva.
**Motivo:** el servicio exige lanzar procesos como el usuario desde SYSTEM (`WTSQueryUserToken` + `CreateProcessAsUser`), solo se prueba en un RDS real y casi no se ve en la demo. La app detecta por su cuenta el bloqueo y la desconexión (`WTSRegisterSessionNotification`). Se pierde el relanzamiento automático si el usuario cierra la app o esta falla.
**Estado:** aceptada, cambiada por la 014: sigue sin haber servicio, pero el agente ya no arranca con una tarea programada sino con el registro de inicio del usuario, y `crates/service` se borró.

## 006 · SQLite normal con el payload cifrado con DPAPI · 2026-12-03

**Decisión:** `rusqlite` con `bundled` en lugar de SQLCipher. El payload de cada evento se guarda como BLOB cifrado con DPAPI de usuario; `event_id`, fechas y estado de sincronización quedan en claro.
**Motivo:** protege igual lo sensible (título, ruta, URL) frente a otros usuarios del servidor y quita la compilación de SQLCipher con OpenSSL en Windows. Un registro corrupto solo pierde ese evento.
**Estado:** aceptada.

## 007 · Plataforma propia en Supabase con login JWT · 2026-12-03

**Decisión:** los datos viven en nuestro PostgreSQL de Supabase y el backend tiene su propio login: JWT firmado por Nest (`passport-jwt`, contraseñas con `bcryptjs`) y roles `OPERATOR`, `SUPERVISOR`, `ADMIN` y `SUPERUSER`. El agente usa el mismo JWT. No se usa Firebase ni se conecta al sistema del despacho; `platform-adapter` se queda con el mock.
**Motivo:** no tenemos acceso al Firebase ni al sistema actual del despacho, y la rentabilidad, los reprocesos y los catálogos necesitan una base propia. Los roles y el modelo de tarifas y costos se copian de su sistema como referencia.
**Estado:** aceptada.

## 008 · Alcance del hackathon · 2026-12-03

**Decisión:** entran la captura en RDS (solo Windows), la clasificación por reglas, la consolidación en bloques, la revisión diaria, el aviso de inactividad con botones rápidos y captura manual, los reprocesos y los reportes de rentabilidad. La IA solo sugiere cliente en los bloques "Sin clasificar" y recibe únicamente títulos y ejecutables. Quedan fuera macOS, el aprendizaje de correcciones, Google Calendar, Firebase y la conexión al sistema del despacho. El chatbot de Telegram va al final, si sobra tiempo.
**Motivo:** 24 horas y 4 desarrolladores; se prioriza lo que el despacho pidió primero (rentabilidad por cliente) y lo que exige la privacidad.
**Estado:** aceptada.

## 009 · Una cuenta, un agente, y la web unida a la sesión del agente · 2026-12-04

**Decisión:** el agente entra con `POST /auth/agent/login`, que aparta la cuenta para su instalación (`agent_id` en `%LOCALAPPDATA%\TimeTracker\`, uno por perfil de Windows). Si otra sesión de Windows la tiene, responde 409 con el equipo y el usuario de Windows. El apartado no vence por tiempo: solo lo libera esa instalación con "Cerrar sesión" o al cerrar el agente, y eso sube `User.tokenVersion`, que invalida todos los tokens de la cuenta (web y agente). "Ver mi día" abre `/acceso#code=…` con un código de un solo uso (60 s) para entrar a la web sin contraseña. La web conserva su propio login, que no aparta la cuenta, y su "Salir" solo cierra la web.
**Motivo:** en RDS dos sesiones podían registrar tiempo con la misma cuenta y mezclarlo en los bloques de un contador. Sin servidor local en `localhost`, porque en RDS lo verían las demás sesiones.
**Estado:** aceptada. Requiere publicar a la vez el backend y el agente nuevo: el agente 1.0.0 sigue usando `/auth/login` y no queda bloqueado, y los tokens sin `ver` dejan de servir (todos vuelven a entrar una vez). Desde la 014, "Ver mi día" abre la ventana Dashboard con la sesión del agente, sin código; `/acceso` se conserva para los agentes anteriores. Una cuenta, un agente sigue igual: ahora también evita que la misma cuenta registre en dos laptops.

## 010 · IA en la web con Claude Haiku 5.5 · 2026-12-04

**Decisión:** la web tiene cuatro funciones de IA, todas con Claude Haiku 5.5 (`claude-haiku-5-5`) por la API de Anthropic y llamadas solo desde el backend: (1) sugerir cliente y proceso en los bloques "Sin clasificar", que el contador acepta o cambia; (2) explicar la rentabilidad de un cliente a Admin y Superusuario; (3) describir en una nota corta lo que se hizo en cada bloque; (4) responder preguntas en lenguaje natural sobre los reportes, con las mismas reglas de rol que la API. La IA nunca clasifica ni confirma sola. Recibe solo títulos de ventana, ejecutables, dominios y números ya sumados, nunca contenido; antes de enviar se tapan RFC y CURP. La llave `ANTHROPIC_API_KEY` va en `backend/.env`; sin llave las funciones no aparecen, sin internet responden con un error, y el resto sigue igual. Amplía la decisión 008, que solo contemplaba la sugerencia de cliente.
**Motivo:** el despacho quiere IA pero le preocupan el costo y la LFPDPPP. Haiku 5.5 cuesta $0.10 / $0.50 USD por millón de tokens (menos de $1 USD al mes con unos 10 contadores), lo mismo que DeepSeek, que se descartó porque su política de privacidad guarda la información en servidores en China. Un modelo local en TT-SERVER no tiene GPU.
**Estado:** aceptada. El uso de IA está declarado en `docs/privacidad.md` y en el borrador del aviso de privacidad (`docs/aviso-privacidad.md`), que falta validar con un abogado. La explicación de la rentabilidad queda solo para ADMIN y SUPERUSER (decisión 012).

## 011 · Bot de Telegram para registrar actividades manuales · 2026-12-04

**Decisión:** el backend incluye un bot de Telegram (grammY, módulo `telegram`) para registrar actividades fuera de la computadora con frases como "Reunión con BS de 4 a 5". El chat se vincula con un código de un solo uso que da la web (`POST /me/telegram-link`). Cada mensaje se guarda como un evento `manual` con `IngestService`; el cliente y el proceso salen de las reglas de clasificación aplicadas a la nota, y las horas, de un parser propio sin IA. Usa long polling, no webhook. Las notas de voz se transcriben con Gemini (`GEMINI_API_KEY`) solo en pruebas; para producción se usa una llave de un proyecto con facturación activa (en la cuota de pago Google no usa el audio para mejorar sus productos), se cambia de `Transcriber` o se deja sin llave y se usa el dictado del teclado.
**Motivo:** el despacho necesita registrar reuniones y llamadas sin abrir la web. Telegram ya está en los teléfonos y no requiere app ni Firebase. El long polling funciona detrás del router de TT-SERVER sin IP pública ni puertos abiertos. En el plan gratuito de Gemini, Google puede usar el audio, por eso no se usa con datos reales.
**Estado:** aceptada. Amplía la 008: el bot entra al alcance. Los recordatorios ("¿Sigue en reunión?") quedaron en el agente (PR #48): si durante una reunión o llamada el contador usa la computadora 5 min seguidos, Aura le pregunta si sigue en ella. El bot no manda recordatorios; adaptar sus intervalos no sería el "aprendizaje de correcciones" que sigue fuera.

## 012 · Rentabilidad solo para ADMIN y SUPERUSER · 2026-12-11

**Decisión:** los costos por hora, las tarifas, el ingreso, el margen y la rentabilidad solo los ven ADMIN y SUPERUSER: en la API, en la web y en Conti (sus herramientas y la explicación de la rentabilidad). SUPERVISOR sigue viendo de todo el personal las horas, las actividades, el tiempo no registrado y los reprocesos.
**Motivo:** el plan (§1.3) deja los costos solo a ADMIN y SUPERUSER, como en el sistema del despacho, pero el contrato decía "SUPERVISOR o superior" y SUPERVISOR veía la rentabilidad, de la que se puede deducir el costo por hora de cada contador.
**Estado:** aceptada.

## 013 · El agente conserva la sesión 30 días · 2026-12-11

**Decisión:** el token del agente dura 30 días; el de la web sigue en 12 h. En cada petición el backend revisa que la cuenta esté activa y que su `tokenVersion` no haya cambiado (decisión 009), y toma el rol de la base, no del token.
**Motivo:** con 12 h el agente pedía la contraseña cada mañana y, mientras nadie la escribiera, los eventos esperaban en la cola local sin llegar a la web. El token va cifrado con DPAPI en el perfil de Windows y se revoca al momento al cerrar sesión en el agente o al desactivar la cuenta. Leer el rol de la base hace que un cambio de rol aplique sin esperar a que el token venza.
**Estado:** aceptada.

## 014 · Una app para laptops y servidores multisesión · 2026-12-12

**Decisión:** el mismo agente sirve en la laptop de cada contador y en un servidor multisesión (Escritorio Remoto), sin pasos propios para ninguno de los dos.
- **Instalador por usuario** (NSIS, sin administrador): cada quien lo instala en su perfil de Windows y se abre solo con la clave `Run` de su registro. Reemplaza al MSI, a la tarea programada y a los scripts de TT-SERVER, que eran del hackathon y se borraron. También se borra el servicio de Windows (`crates/service`): necesitaría permisos de administrador.
- **Dashboard:** el agente incluye la web en su propia ventana, con su misma sesión.
- **Actualizaciones** firmadas desde GitHub Releases: cada cambio que deba llegar a los usuarios es un release.
- **Horario de captura** que fija el administrador en Ajustes (días, inicio y fin, hora de Ciudad de México). Fuera de él, el agente no lee ventanas ni pregunta por inactividad; las reuniones y lo manual se registran siempre. Por omisión, lunes a viernes de 8:00 a 19:00.
- **Sin conexión:** la cola, los Ajustes y las carpetas de los clientes quedan en el equipo, y solo sale de la cola lo que el backend confirma.
- **Backend en internet:** límite de intentos en los logins (10 cada 15 min por correo e IP, 100 por IP) y encabezados de seguridad (`helmet`).

**Motivo:** los despachos trabajan en laptops, en servidores o en los dos, y mantener dos formas de instalar duplicaba el trabajo. Una laptop se suspende, cambia de red y se lleva a casa: por eso el horario, que además limita la captura a la jornada, y la tolerancia a días sin internet. El horario se aplica en el agente y no en el backend, para que lo de fuera de horario ni siquiera se capture.
**Estado:** aceptada. Cambia la 005 y la 009. La zona horaria es fija, la misma con que el backend arma los días. El límite de intentos se guarda en memoria: con más de un backend habría que compartirlo.

## 015 · Aviso de privacidad aceptado y borrado automático del detalle · 2026-12-12

**Decisión:**
- **Aviso simplificado** al entrar, en el agente y en la web, con el enlace al integral. El texto está en `backend/src/privacy/notice.ts` y se completa con los datos que cada despacho escribe en Ajustes (nombre, domicilio, correo y enlace). La versión sale del texto: si cambia, hay que aceptarlo otra vez.
- **Constancia** en `PrivacyAcceptance`: usuario, versión, texto que leyó, fecha y si fue en el agente o en la web. No se borra.
- **Sin aceptar no se captura.** El agente no lee ninguna ventana hasta que el usuario acepta; tampoco si al despacho le faltan sus datos, ni después de cerrar sesión. Sin conexión vale lo que ya aceptó.
- **Borrado automático:** una vez al día, y al arrancar, el backend borra los eventos (títulos, rutas, URL y notas) de más de 90 días. El plazo se cambia en Ajustes, de 30 a 1825 días. No se puede deshacer.
- **Los bloques se conservan**, con sus horas, cliente, proceso, programas usados y nota. El bloque que pierde su detalle queda marcado (`Block.detailPurgedAt`) y ya no se recalcula: si llega un evento atrasado de ese día, abre un bloque aparte.

**Motivo:** la LFPDPPP pide informar antes de recabar (art. 16) y no guardar los datos más de lo necesario (art. 10). El detalle sirve para revisar y corregir el día; la rentabilidad sale de los bloques.
**Estado:** aceptada. El texto y los plazos los debe validar un abogado. La aceptación bloquea la captura en el agente; el backend no rechaza los eventos de quien no ha aceptado.

## 016 · La IA la elige y la paga el despacho · 2026-12-12

**Decisión:** Conti usa una sola llave, del despacho. La ponen `ADMIN` o `SUPERUSER` al entrar por primera vez (paso opcional) o en Ajustes, y puede ser de **Claude, ChatGPT, Gemini u OpenRouter**. Los modelos se piden al proveedor con esa llave y se sugiere uno económico. Antes de guardarla se hace una prueba real (JSON y herramientas).
- **Quién la usa:** siempre administración. Los demás, solo si está encendido "Todo el equipo puede usarla" (`ai_shared`, apagado al inicio). Se exige en el backend, y cada quien ve lo que su rol permite.
- **Tope:** `ai_daily_limit` consultas por persona y día (50 al inicio). Una consulta que falla no cuenta.
- **La llave** se guarda cifrada (AES-256-GCM, clave derivada de `JWT_SECRET`) y la API nunca la devuelve. `ANTHROPIC_API_KEY` en el servidor sigue sirviendo como respaldo, con las mismas reglas.
- **Direcciones fijas:** no se acepta escribir la de otra API, para que el backend no llame a donde alguien le diga.

**Motivo:** cada despacho ya paga una IA distinta, y con llaves personales los datos de los clientes pasarían por las cuentas de los empleados.
**Estado:** aceptada. Amplía la 010, que solo contemplaba Claude. Elegir otro proveedor cambia quién recibe los datos: hay que ponerlo en el aviso de privacidad y que el abogado lo revise. OpenRouter puede llevarlos a otros países según el modelo. Cambiar `JWT_SECRET` obliga a poner la llave otra vez.

## 017 · Perfil de usuario · 2026-12-12

**Decisión:** cada usuario tiene "Mi perfil", con una foto opcional que ven todos los usuarios (`UserAvatar`) y preferencias visuales (color, animaciones, burbuja de Conti) que se quedan en cada equipo.
**Motivo:** reconocer a cada quien y ajustar la vista sin tocar cómo se registra el tiempo.
**Estado:** aceptada.

## 018 · Primeros pasos, login en la app y registro en pausa al abrir · 2026-12-12

**Decisión:** la primera vez, la app muestra los primeros pasos (`/bienvenida`) y termina en el login. La sesión se inicia en la ventana Dashboard; la bandeja ya no pide la contraseña. Al aceptar el aviso se abre el panel del agente, que **empieza siempre en pausa**: el usuario enciende el registro cada vez que abre el agente. Solo sigue registrando por su cuenta si se reinició para actualizarse mientras lo hacía. El umbral de inactividad va de 1 a 10 minutos.
**Motivo:** que se entienda qué hace el sistema antes de usarlo y que nada se registre sin que el usuario lo encienda.
**Estado:** aceptada. Si alguien olvida encenderlo, ese tiempo no se registra.
