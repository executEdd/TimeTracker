# Qué hay que pagar para usarlo con clientes

Precios en dólares, consultados el 12 de diciembre de 2026. **Son aproximados: confírmalos en la página de cada proveedor antes de contratar.** Mientras no haya un cliente no se paga nada: se puede mostrar con el backend y la base en una computadora (ver "Primeros pasos" en el [README](../README.md)).

## Por qué hay que hospedarlo

El agente va en cada computadora, pero todas hablan con un mismo backend y una misma base de datos. Para un cliente, los dos deben estar encendidos siempre y en una dirección que alcancen todas. Si el backend se apaga, los agentes siguen registrando y envían todo al volver, pero nadie puede entrar ni ver reportes.

## Lo necesario

| Qué | Costo aproximado | Notas |
|---|---|---|
| Backend siempre encendido | Desde [7 al mes en Render](https://render.com/articles/best-railway-alternatives) (0.5 CPU, 512 MB) | Los planes gratuitos se duermen: tampoco correrían el bot de Telegram ni el borrado diario. Basta **un solo** proceso |
| Base de datos: Supabase Pro | [25 al mes](https://supabase.com/pricing) | El plan gratuito [se pausa tras una semana sin uso](https://supabase.com/kb/faqs/platform/free-project-pausing). El de pago incluye respaldos diarios |
| Firma Authenticode del instalador | Por cotizar | Sin ella, Windows puede bloquear el instalador y las actualizaciones. El servicio de Microsoft [parece limitar por país](https://learn.microsoft.com/en-us/answers/questions/5810735/cant-create-a-new-trusted-signing-individual-ident): confirmar si acepta México o cotizar con otra autoridad certificadora |
| Abogado | Por cotizar, una vez | Valida el [aviso de privacidad](aviso-privacidad.md) antes de usar datos reales |

**Total mensual: unos 32**, más la firma.

## Lo opcional

| Qué | Costo aproximado | Notas |
|---|---|---|
| IA de Conti | Según el uso | La paga el despacho con su llave, que conecta en Ajustes. Conviene poner un límite de gasto con el proveedor |
| Notas de voz del bot de Telegram | Según el uso | Llave de Gemini de un proyecto con facturación activa |
| Dominio propio | 10 a 15 al año | El hospedaje ya da una dirección `https` |

GitHub, los releases y el bot de Telegram no agregan costo.

## Sin mensualidad: un servidor del despacho

El backend y PostgreSQL pueden correr en un equipo del cliente. A cambio, el despacho se encarga de que esté encendido, de los respaldos y de darle una dirección `https` si se usará fuera de la oficina. La firma y el abogado siguen haciendo falta.

## Orden al tener un cliente

1. Contratar la base y el backend, y configurar sus variables ([produccion.md](produccion.md)).
2. Cambiar `JWT_SECRET` y la contraseña de la base.
3. Respaldar la base y aplicar las migraciones (`prisma migrate deploy`), antes de encender el backend: al arrancar borra el detalle de más de 90 días.
4. Firmar y publicar el release con la dirección `https` del backend ([actualizaciones.md](actualizaciones.md)).
5. Entrar como administración, completar el aviso de privacidad en Ajustes y crear a los usuarios.
6. Probar una actualización completa en una laptop antes de repartirlo.
