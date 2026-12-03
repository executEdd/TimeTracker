# Redes · Servidor RDS, red y demo

**Tu misión:** que exista un servidor como el del despacho, donde 2 contadores trabajan a la vez por Escritorio Remoto, con todo lo necesario para la demo. **Eres el camino crítico:** el punto de control de la hora 14 depende de ti. Empieza ya.

**Tus archivos en el repo:** `agent/packaging/windows/` (scripts y la carpeta `demo/`) y `docs/despliegue-rds.md`. Ramas `feature/r…` desde `develop`, como todos.

## Versión de Windows Server

**Windows Server 2025 Standard — Evaluation**, con **Experiencia de escritorio** (Desktop Experience).

| Dato | Valor |
|---|---|
| Dónde | Microsoft Evaluation Center → Windows Server 2025 → ISO de 64 bits (~5 GB, pide registro con correo) |
| Idioma | Español si aparece; si no, inglés (el agente funciona igual) |
| Licencia | Evaluación gratis por 180 días |
| Edición al instalar | **Standard Evaluation (Desktop Experience)**. La que no dice "Desktop Experience" es solo consola. |
| Escritorio Remoto multiusuario | Rol **Host de sesión de Escritorio remoto**: 120 días sin licencia |

Si ninguna laptop aguanta la VM: Windows Server 2025 en Azure (créditos de Azure for Students) o AWS EC2 `t3.large`.

## Tareas en orden

### R1 · Máquina virtual (empieza ya) — 1.5 h
1. Descargar el ISO (que baje mientras haces lo demás).
2. En la laptop con más RAM (16 GB o más): **Hyper-V** (Windows Pro → "Activar o desactivar características de Windows") o **VirtualBox**.
3. VM: 2 o más CPU, **8 GB de RAM** (mínimo 4), 60 GB de disco y la red en **modo puente** (Hyper-V: "Conmutador externo").
4. Instalar Windows Server, contraseña de Administrador y nombre `TT-SERVER`.
5. IP fija en la red del hackathon, o anotar la del DHCP.
- ✅ Ping a la VM desde otra laptop.

### R2 · Escritorio Remoto con 2 usuarios — 45 min
1. Administrador del servidor → Agregar roles y características → **Servicios de Escritorio remoto** → Instalación basada en roles → **Host de sesión de Escritorio remoto**. Reinicia.
2. Usuarios locales `contador1` y `contador2` (contraseña `Demo.2026!`) en el grupo **Usuarios de escritorio remoto**. **No** administradores.
3. Firewall: permitir Escritorio remoto (TCP 3389).
4. Desde 2 laptops: `mstsc` → IP → cada uno con su usuario, **al mismo tiempo**.
- ✅ Los dos dentro a la vez, cada uno con su escritorio. Avisa al equipo.

### R3 · Software y unidad Z: — 1 h
1. **Chrome** y **Excel** (o LibreOffice Calc si no hay licencia; avisa a Dev 1, porque el proceso será `soffice.bin`).
2. **WebView2 Evergreen Runtime** (Tauri lo necesita y Windows Server no siempre lo trae).
3. Crear `C:\Despacho\Clientes\` y compartir `C:\Despacho` como `Despacho`. Mapear `Z:` **para cada usuario** al iniciar sesión, con un `.bat` en `C:\ProgramData\Microsoft\Windows\Start Menu\Programs\StartUp`: `net use Z: \\TT-SERVER\Despacho /persistent:no`. Así queda `Z:\Clientes\...`.
- ✅ `contador1` y `contador2` ven `Z:\Clientes\`.

### R4 · Archivos de prueba — 45 min
Por cada cliente del seed (`BS_ECOLOGICO`, `PLANETA`, `RENACIDO`, `LUIS_FERNANDEZ`, `VERONICA_TELLEZ`), en `Z:\Clientes\<CLIENTE>\2026\12_Diciembre\`: `Prenomina_<X>.xlsx`, `Papel_Trabajo_Impuestos_<X>_Dic2026.xlsx`, `Recibos_Nomina_<X>.pdf` y un `.xml` de factura. Además, 2 archivos **sin** el nombre del cliente en la ruta, para mostrar "Sin clasificar".

### R5 · Simular Aspel COI y NOI — 45 min
El agente reconoce Aspel por el ejecutable y el título. Sin Aspel real:
1. Copiar `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe` a `C:\Demo\NOI.exe` y `C:\Demo\COI.exe`.
2. `C:\Demo\ventana.ps1`: abre una ventana de Windows Forms con el título que recibe por parámetro.
3. Accesos directos en el escritorio de cada usuario, por ejemplo:
   `C:\Demo\NOI.exe -NoProfile -WindowStyle Hidden -File C:\Demo\ventana.ps1 -Titulo "Aspel NOI 11.0 - Empresa 04 - BS ECOLOGICO SA DE CV"`
4. Guardar script e instrucciones en `agent/packaging/windows/demo/` (PR a `develop`).
- ✅ Dev 1 confirma que el agente lee `NOI.exe` con ese título.

### R6 · Base de datos y backend en red — 1 h
1. Crear el proyecto de **Supabase**. Pasar a Dev 3 `DATABASE_URL` (pooler, puerto 6543) y `DIRECT_URL` (puerto 5432) **por privado**: nunca al repo.
2. Con Dev 3: dónde corre el backend en la demo (su laptop con IP fija o la VM) y abrir el puerto 3000 en el firewall.
- ✅ Desde una sesión de `contador1`, `http://<ip-backend>:3000/docs` abre en Chrome.

### R7 · Arranque del agente por sesión (decisión 005) — 45 min
`agent/packaging/windows/registrar-agente.ps1` (se ejecuta como administrador): crea la tarea programada "TimeTracker", con desencadenador **Al iniciar sesión, cualquier usuario**, que ejecuta el agente **como el usuario que inicia sesión** y sin privilegios elevados. Debe quedar listo para incluirse en el MSI (`installer.wxs` lo tiene como pendiente R7).
- ✅ Al entrar `contador2`, su ícono aparece solo en la bandeja.

### R8 · Instalar y probar con el equipo (hora 14)
Instalar el `.msi` de Dev 2, poner en `%LOCALAPPDATA%\TimeTracker\config.json` de cada usuario la IP del backend y probar `contador1` y `contador2` a la vez: cada uno ve solo lo suyo; al cortar la red no se pierde nada.

### R9 · Guion de la demo (hora 20) — 1 h
5 minutos, 2 personas conectadas:
1. El problema en una frase: "No saben si un cliente les deja ganancia o pérdida".
2. `contador1`: prenómina de BS en Excel → NOI → portal del IDSE → WhatsApp. El panel dice "BS Ecológico · Nóminas".
3. `contador2` al mismo tiempo: factura de Planeta.
4. Botón "Reunión" → cliente → terminar.
5. Aviso de inactividad → "Reasignar a llamada".
6. Web, "Revisión diaria": bloques limpios, un "Sin clasificar" que se reasigna, unir, marcar reproceso, confirmar el día.
7. Reportes → **Rentabilidad: un cliente en rojo.**

Ensayarlo 3 veces seguidas sin errores.

### R10 · Solo si todo lo anterior está listo: Telegram
Bot que recibe "voy a Pachuca con Luis Fernández, 3 h" y crea una actividad manual (`POST /blocks`) con el token de ese usuario.
