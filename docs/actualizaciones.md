# Instalador y actualizaciones del agente

El agente se instala **por usuario**, sin permisos de administrador, y se actualiza solo desde los [Releases](https://github.com/executEdd/TimeTracker/releases) de este repo, que es público.

## Regla: cada actualización del agente es un release

Todo cambio del agente o del frontend que deba llegar a las laptops sale como un release nuevo con su propia versión, cuando ya está en `main`. Un release publicado no se edita ni se reutiliza su número. Los instaladores van adjuntos al release, nunca dentro de Git.

1. Sube la versión en `agent/Cargo.toml` y `agent/crates/session/src-tauri/tauri.conf.json` (la misma en los dos) y pásala a `main` por PR.
2. En GitHub → Actions → **Release del agente** → Run workflow, sobre `main`, con la URL del backend y qué cambió. GitHub compila, firma y publica (`.github/workflows/release-agente.yml`).

   También se puede hacer desde un equipo con la clave y `gh auth login`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File agent\packaging\windows\publicar-release.ps1 -ApiUrl https://URL-DEL-BACKEND -Notas "Qué cambió" -Publicar
   ```

   Compila, firma y publica el instalador y `latest.json`, el archivo que consultan los agentes. Todos los releases del repo deben llevarlo: los agentes leen siempre el más reciente. Sin `-Publicar` solo deja los archivos en `agent\target\release\bundle\nsis`.

`-ApiUrl` es el backend que usará una instalación nueva. Después manda `api_base_url` de `%LOCALAPPDATA%\TimeTracker\config.json`, que las actualizaciones no tocan.

### Versiones de demostración

Mientras no haya backend hospedado, el instalador busca el backend en `http://localhost:3000`: solo sirve en una computadora que también lo corra. Se publica como **pre-release** y sin `latest.json`, para que ningún agente instalado se actualice a esa versión. La primera versión para clientes lleva un número mayor.

## Cómo se actualiza una laptop

Un minuto después de arrancar, y luego cada 6 h, el agente busca una versión nueva, la descarga y comprueba su firma. Espera a que no haya una reunión en curso, el dashboard abierto ni la captura en pausa; guarda lo pendiente, instala en silencio y se vuelve a abrir en segundo plano con la misma sesión.

## Clave de firma

Cada actualización va firmada y el agente rechaza las que no lo estén con nuestra clave. La pública está en `tauri.conf.json`. La **privada** está en `%USERPROFILE%\.tauri\timetracker.key` del equipo donde se generó (12 de diciembre de 2026) y no tiene contraseña:

- El workflow usa la copia guardada como secreto del repo (`TAURI_SIGNING_PRIVATE_KEY`). GitHub no deja volver a leerla, así que el archivo del equipo es el respaldo. Quien puede escribir en el repo podría llegar a usarla.
- Conviene otra copia en un gestor de contraseñas, con acceso solo para quien publica. Nunca en el repo, chats ni correo.
- Si se pierde, los agentes instalados no aceptan más actualizaciones y hay que reinstalarlos a mano.
- Si se filtra, hay que publicar cuanto antes una versión con una clave nueva, firmada con la anterior.

## Pendiente: certificado Authenticode

La firma anterior no es Authenticode. En la prueba del 12 de diciembre de 2026, el Control inteligente de aplicaciones de Windows 11 bloqueó el instalador de la actualización y el desinstalador por no tener ese certificado. El agente siguió funcionando con la versión anterior y la misma sesión; reintenta esa versión cada 24 h. Antes de repartir el agente hay que firmar los `.exe` con Authenticode y repetir la prueba.
