//! Actualización automática desde GitHub Releases (ver `docs/actualizaciones.md`).
//!
//! Busca una versión nueva al arrancar y cada 6 h. La descarga, comprueba su firma y, cuando no
//! interrumpe a nadie, guarda lo pendiente e instala en silencio. La sesión no se cierra: al
//! terminar, el instalador vuelve a abrir el agente en segundo plano.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::external::ExternalState;
use crate::tray::PauseState;
use crate::{dashboard, sync};

/// Deja que el agente termine de arrancar antes de buscar.
const FIRST_CHECK: Duration = Duration::from_secs(60);
const EVERY: Duration = Duration::from_secs(6 * 60 * 60);
/// Con la actualización lista pero el agente en uso, cada cuánto se vuelve a intentar.
const RETRY_BUSY: Duration = Duration::from_secs(60);
/// Si Windows bloquea el instalador, cuánto se espera para intentar otra vez la misma versión: cada
/// intento reinicia el agente.
const RETRY_FAILED: Duration = Duration::from_secs(24 * 60 * 60);
const SEND_LIMIT: Duration = Duration::from_secs(10);

pub fn start(app: &AppHandle) {
    // En desarrollo no hay nada instalado que reemplazar.
    if tauri::is_dev() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        loop {
            // Sin internet o sin release: se intenta en la siguiente vuelta.
            if let Err(e) = update(&app).await {
                tracing::warn!("no se pudo actualizar: {e}");
            }
            tokio::time::sleep(EVERY).await;
        }
    });
}

async fn update(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let updater = app
        .updater_builder()
        // El instalador le pasa esto al agente cuando lo vuelve a abrir.
        .installer_arg(dashboard::BACKGROUND_ARG)
        .build()?;
    let Some(update) = updater.check().await? else {
        return Ok(());
    };
    if failed_recently(&failure_file(app)?, &update.version) {
        tracing::warn!("la versión {} falló hace poco; se espera", update.version);
        return Ok(());
    }
    tracing::info!("descargando la versión {}", update.version);
    let installer = update.download(|_, _| {}, || {}).await?;
    while busy(app) {
        tokio::time::sleep(RETRY_BUSY).await;
    }
    install(app, &update, &installer).await
}

/// No se interrumpe una reunión en curso ni a quien tiene abierto el dashboard.
fn busy(app: &AppHandle) -> bool {
    app.state::<ExternalState>().get().is_some() || dashboard::is_open(app)
}

/// Guarda el tramo abierto, envía lo que alcance (lo demás sigue en la cola) e instala. Si sale
/// bien no regresa: el proceso termina para que el instalador reemplace el ejecutable.
async fn install(
    app: &AppHandle,
    update: &Update,
    installer: &[u8],
) -> tauri_plugin_updater::Result<()> {
    // Se anota antes: si la instalación no llega a terminar, al reabrirse ya consta el intento.
    fs::write(failure_file(app)?, &update.version)?;
    if !app.state::<PauseState>().get() {
        fs::write(resume_file(app)?, "")?;
    }
    tracing::info!("instalando la versión {}", update.version);
    crate::save_open_work(app);
    sync::flush(app, SEND_LIMIT).await;
    if let Err(e) = update.install(installer) {
        // La captura ya se detuvo: se reinicia el agente para que siga registrando.
        tracing::error!("falló la instalación: {e}");
        app.restart();
    }
    Ok(())
}

/// Marca de que se estaba registrando al reiniciar: el agente empieza siempre en pausa, y sin ella
/// una actualización dejaría de registrar sin que el usuario se entere.
fn resume_file(app: &AppHandle) -> tauri::Result<PathBuf> {
    let dir = app.path().local_data_dir()?;
    Ok(dir.join("TimeTracker").join("resume_capture"))
}

/// Si hay que seguir registrando después de actualizarse. Vale una sola vez.
pub fn take_resume(app: &AppHandle) -> bool {
    resume_file(app).is_ok_and(|file| fs::remove_file(file).is_ok())
}

fn failure_file(app: &AppHandle) -> tauri_plugin_updater::Result<PathBuf> {
    let dir = app.path().local_data_dir()?;
    Ok(dir.join("TimeTracker").join("update_attempt"))
}

/// Si ya se intentó instalar esta versión hace menos de [`RETRY_FAILED`].
fn failed_recently(file: &Path, version: &str) -> bool {
    let recent = fs::metadata(file)
        .and_then(|m| m.modified())
        .is_ok_and(|at| at.elapsed().is_ok_and(|age| age < RETRY_FAILED));
    recent && fs::read_to_string(file).is_ok_and(|tried| tried == version)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn una_version_que_fallo_no_se_reintenta_enseguida_pero_la_siguiente_si() {
        let file = std::env::temp_dir().join(format!("update_attempt-{}", uuid::Uuid::new_v4()));
        assert!(!failed_recently(&file, "2.1.1"));
        fs::write(&file, "2.1.1").unwrap();
        assert!(failed_recently(&file, "2.1.1"));
        assert!(!failed_recently(&file, "2.1.2"));
        fs::remove_file(&file).unwrap();
    }
}
