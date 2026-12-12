//! Botones rápidos del panel (D2.7): Reunión, Llamada y Visita de autoridad. Al empezar se elige
//! el cliente (y el proceso), la captura se pausa y el panel muestra "En reunión con X" con un
//! cronómetro; al terminar se guarda un evento `kind: external` en la cola y se reanuda.
//!
//! La actividad en curso se guarda en `%LOCALAPPDATA%\TimeTracker\external.json` (sin títulos ni
//! rutas) y se vuelve a anotar cada minuto. Si el agente se cierra de golpe, al abrirlo otra vez
//! la retoma; si tardó más de 10 min en volver, la guarda hasta la última vez que se anotó.
//!
//! Si el usuario usa la computadora 5 min seguidos durante la actividad, Aura pregunta
//! "¿Sigues en la reunión?": "Sí, sigo" no vuelve a preguntar en 30 min; "Terminó" la guarda
//! hasta que volvió a la computadora.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use chrono::{DateTime, TimeDelta, Utc};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::event::{ActivityEvent, Assignment, EventKind, ExternalType};
use uuid::Uuid;

use crate::{activity, idle_prompt, sync, tray};

/// Cada cuánto se anota en disco que la actividad sigue en curso.
const CHECKPOINT_EVERY: TimeDelta = TimeDelta::minutes(1);
/// Si el agente vuelve a abrir antes de esto, la actividad sigue en curso; si tarda más, se
/// guarda hasta la última vez que se anotó.
const RESUME_WITHIN: TimeDelta = TimeDelta::minutes(10);
/// Usando la computadora este tiempo seguido durante la actividad, se pregunta si sigue en ella.
const ASK_AFTER: TimeDelta = TimeDelta::minutes(5);
/// Después de "Sí, sigo", cuánto tarda en volver a preguntar.
const QUIET_FOR: TimeDelta = TimeDelta::minutes(30);

/// Qué botón se usó.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum ExternalKind {
    Meeting,
    Call,
    Authority,
}

impl From<ExternalKind> for ExternalType {
    fn from(kind: ExternalKind) -> Self {
        match kind {
            ExternalKind::Meeting => Self::Meeting,
            ExternalKind::Call => Self::Call,
            ExternalKind::Authority => Self::Authority,
        }
    }
}

/// La actividad fuera de la computadora en curso, como la muestra el panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type)]
pub struct ExternalNow {
    pub kind: ExternalKind,
    pub client_name: String,
    /// Desde cuándo, en milisegundos desde 1970 (UTC).
    pub started_ms: f64,
    /// Si el usuario volvió a usar la computadora y se le pregunta si sigue en la actividad: desde
    /// cuándo la usa, en milisegundos desde 1970 (UTC).
    pub back_since_ms: Option<f64>,
}

/// Avisa a las ventanas que empezó (`running`) o terminó (`null`) una actividad externa, o que
/// se pregunta si sigue (`running.back_since_ms`).
#[derive(Serialize, Deserialize, Debug, Clone, Type, Event)]
pub struct ExternalChanged {
    pub running: Option<ExternalNow>,
}

/// La actividad en curso. Es lo que se guarda en `external.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Running {
    kind: ExternalKind,
    client_name: String,
    assignment: Assignment,
    started_at: DateTime<Utc>,
    /// La última vez que el agente la vio en curso (se anota cada minuto).
    last_seen: DateTime<Utc>,
    /// Si se estaba registrando al empezarla: al terminar se reanuda. Si no, sigue en pausa.
    #[serde(default)]
    resume: bool,
    #[serde(skip)]
    check: ReturnCheck,
}

impl Running {
    fn now(&self) -> ExternalNow {
        ExternalNow {
            kind: self.kind,
            client_name: self.client_name.clone(),
            started_ms: self.started_at.timestamp_millis() as f64,
            back_since_ms: self
                .check
                .asked_since()
                .map(|at| at.timestamp_millis() as f64),
        }
    }
}

/// Si el usuario volvió a usar la computadora durante la actividad externa.
#[derive(Debug, Clone, Default)]
struct ReturnCheck {
    /// Desde cuándo la usa sin parar.
    back_since: Option<DateTime<Utc>>,
    /// Ya se le preguntó; la pregunta sigue en pie hasta que responda.
    asked: bool,
    /// Después de "Sí, sigo", no se vuelve a preguntar hasta esta hora.
    quiet_until: Option<DateTime<Utc>>,
}

impl ReturnCheck {
    /// Una muestra: `at_computer` si hubo teclado o mouse en el último minuto. Devuelve `true`
    /// cuando toca preguntar.
    fn update(&mut self, at_computer: bool, now: DateTime<Utc>) -> bool {
        if self.asked {
            return false;
        }
        if !at_computer || self.quiet_until.is_some_and(|until| now < until) {
            self.back_since = None;
            return false;
        }
        let since = *self.back_since.get_or_insert(now);
        self.asked = now - since >= ASK_AFTER;
        self.asked
    }

    /// "Sí, sigo": no vuelve a preguntar hasta dentro de [`QUIET_FOR`].
    fn snooze(&mut self, now: DateTime<Utc>) {
        *self = Self {
            quiet_until: Some(now + QUIET_FOR),
            ..Self::default()
        };
    }

    /// Desde cuándo usa la computadora, si ya se le preguntó.
    fn asked_since(&self) -> Option<DateTime<Utc>> {
        self.back_since.filter(|_| self.asked)
    }
}

pub struct ExternalState {
    running: Mutex<Option<Running>>,
    /// `external.json`.
    path: PathBuf,
}

impl ExternalState {
    fn slot(&self) -> std::sync::MutexGuard<'_, Option<Running>> {
        self.running.lock().unwrap_or_else(|p| p.into_inner())
    }

    pub fn get(&self) -> Option<ExternalNow> {
        self.slot().as_ref().map(Running::now)
    }

    /// Anota en disco la actividad en curso, o borra el archivo si ya no hay.
    fn save(&self, running: Option<&Running>) {
        if let Err(e) = write_saved(&self.path, running) {
            tracing::error!("no se pudo guardar {}: {e}", self.path.display());
        }
    }
}

fn write_saved(path: &Path, running: Option<&Running>) -> io::Result<()> {
    match running {
        Some(running) => {
            if let Some(dir) = path.parent() {
                fs::create_dir_all(dir)?;
            }
            fs::write(path, serde_json::to_vec(running).map_err(io::Error::other)?)
        }
        None => match fs::remove_file(path) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            result => result,
        },
    }
}

/// La actividad que quedó en `path`, si el agente se cerró de golpe con una en curso.
fn read_saved(path: &Path) -> Option<Running> {
    let bytes = match fs::read(path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return None,
        Err(e) => {
            tracing::error!("no se pudo leer {}: {e}", path.display());
            return None;
        }
    };
    serde_json::from_slice(&bytes)
        .inspect_err(|e| tracing::error!("{} no es válido, se ignora: {e}", path.display()))
        .ok()
}

/// Qué hacer con la actividad que quedó en curso al volver a abrir el agente.
#[derive(Debug)]
enum Restore {
    /// El agente volvió pronto: sigue en curso.
    Resume(Running),
    /// Pasó mucho: se guarda hasta la última vez que se vio en curso.
    Close(ActivityEvent),
}

fn restore(saved: Running, now: DateTime<Utc>) -> Restore {
    if now - saved.last_seen <= RESUME_WITHIN {
        Restore::Resume(Running {
            last_seen: now,
            ..saved
        })
    } else {
        Restore::Close(external_event(&saved, saved.last_seen))
    }
}

/// Lee la actividad que quedó en curso si el agente se cerró de golpe: la retoma (con la captura
/// en pausa) o la guarda en la cola. Va después de `tray::create`, que maneja la pausa.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let path = app
        .path()
        .local_data_dir()?
        .join("TimeTracker")
        .join("external.json");
    let saved = read_saved(&path);
    app.manage(ExternalState {
        running: Mutex::new(None),
        path,
    });
    let Some(saved) = saved else {
        return Ok(());
    };
    let state = app.state::<ExternalState>();
    match restore(saved, Utc::now()) {
        Restore::Resume(running) => {
            tracing::info!(
                "se retoma la actividad externa en curso: {:?}",
                running.kind
            );
            let now = running.now();
            state.save(Some(&running));
            *state.slot() = Some(running);
            tray::set_paused(app, true);
            notify(app, Some(now));
        }
        Restore::Close(event) => match enqueue(app, &event) {
            Ok(()) => {
                tracing::info!("se guardó la actividad externa que quedó en curso");
                state.save(None);
            }
            // El archivo se queda: se vuelve a intentar al abrir otra vez.
            Err(e) => tracing::error!("{e}"),
        },
    }
    Ok(())
}

/// Empieza una actividad externa: pausa la captura mientras dura.
pub fn start(
    app: &AppHandle,
    kind: ExternalKind,
    client_id: String,
    client_name: String,
    process_id: String,
) -> Result<ExternalNow, String> {
    let assignment = Assignment {
        client_id: Some(parse_id(&client_id)?),
        process_id: Some(parse_id(&process_id)?),
    };
    let started_at = Utc::now();
    let running = Running {
        kind,
        client_name,
        assignment,
        started_at,
        last_seen: started_at,
        resume: !app.state::<tray::PauseState>().get(),
        check: ReturnCheck::default(),
    };
    let now = running.now();
    {
        let state = app.state::<ExternalState>();
        let mut slot = state.slot();
        if slot.is_some() {
            return Err("Ya hay una actividad en curso; termínala primero".into());
        }
        state.save(Some(&running));
        *slot = Some(running);
    }
    tray::set_paused(app, true);
    notify(app, Some(now.clone()));
    tracing::info!("actividad externa iniciada: {kind:?}");
    Ok(now)
}

/// Termina la actividad en curso ahora: la guarda en la cola y, si se estaba registrando, reanuda la captura.
pub fn finish(app: &AppHandle) -> Result<(), String> {
    finish_at(app, Utc::now())
}

/// Respuesta a "¿Sigues en la reunión?": con `still_there` no vuelve a preguntar en 30 min; sin
/// él, la guarda hasta que el usuario volvió a la computadora.
pub fn answer_check(app: &AppHandle, still_there: bool) -> Result<(), String> {
    let state = app.state::<ExternalState>();
    let mut slot = state.slot();
    let Some(running) = slot.as_mut() else {
        return Err("No hay ninguna actividad en curso".into());
    };
    idle_prompt::close(app);
    if still_there {
        running.check.snooze(Utc::now());
        let now = running.now();
        drop(slot);
        notify(app, Some(now));
        Ok(())
    } else {
        let ended_at = running.check.asked_since().unwrap_or_else(Utc::now);
        drop(slot);
        finish_at(app, ended_at)
    }
}

/// En cada vuelta de la captura (cada 2 s): anota cada minuto que la actividad sigue en curso y,
/// si el usuario lleva 5 min usando la computadora, pregunta si sigue en ella. `at_computer`: hubo
/// teclado o mouse en el último minuto.
pub fn tick(app: &AppHandle, at_computer: bool, now: DateTime<Utc>) {
    let state = app.state::<ExternalState>();
    let ask = {
        let mut slot = state.slot();
        let Some(running) = slot.as_mut() else {
            return;
        };
        if now - running.last_seen >= CHECKPOINT_EVERY {
            running.last_seen = now;
            state.save(Some(&*running));
        }
        running
            .check
            .update(at_computer, now)
            .then(|| running.now())
    };
    if let Some(now) = ask {
        tracing::info!("el usuario volvió a la computadora: se pregunta si sigue en la actividad");
        notify(app, Some(now));
        // Aura pregunta desde la esquina sin quitarle el foco a lo que el usuario está escribiendo;
        // con un clic se abre el panel con los botones para responder.
        idle_prompt::show(app);
    }
}

fn finish_at(app: &AppHandle, ended_at: DateTime<Utc>) -> Result<(), String> {
    let state = app.state::<ExternalState>();
    let Some(running) = state.slot().take() else {
        return Err("No hay ninguna actividad en curso".into());
    };
    let event = external_event(&running, ended_at.max(running.started_at));
    if let Err(e) = enqueue(app, &event) {
        tracing::error!("{e}");
        // Sigue en curso para que el usuario pueda reintentar.
        *state.slot() = Some(running);
        return Err("No se pudo guardar la actividad".into());
    }
    state.save(None);
    idle_prompt::close(app);
    if running.resume {
        tray::set_paused(app, false);
    }
    notify(app, None);
    sync::wake(app);
    tracing::info!("actividad externa terminada: {:?}", running.kind);
    Ok(())
}

fn enqueue(app: &AppHandle, event: &ActivityEvent) -> Result<(), String> {
    activity::open_queue(app)
        .ok_or_else(|| "no se pudo abrir la cola local".to_string())?
        .enqueue(event)
        .map_err(|e| format!("no se pudo guardar la actividad externa: {e}"))
}

fn external_event(running: &Running, ended_at: DateTime<Utc>) -> ActivityEvent {
    ActivityEvent {
        event_id: Uuid::new_v4(),
        started_at: running.started_at,
        ended_at,
        kind: EventKind::External {
            external_type: running.kind.into(),
            assignment: running.assignment.clone(),
        },
    }
}

fn parse_id(id: &str) -> Result<Uuid, String> {
    Uuid::parse_str(id).map_err(|_| "Elige el cliente y el proceso".to_string())
}

fn notify(app: &AppHandle, running: Option<ExternalNow>) {
    if let Err(e) = (ExternalChanged { running }).emit(app) {
        tracing::warn!("no se pudo avisar la actividad externa a la UI: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(minute: i64) -> DateTime<Utc> {
        "2026-12-02T16:00:00Z".parse::<DateTime<Utc>>().unwrap() + TimeDelta::minutes(minute)
    }

    fn meeting(client: Uuid, process: Uuid) -> Running {
        Running {
            kind: ExternalKind::Meeting,
            client_name: "BS Ecológico".into(),
            assignment: Assignment {
                client_id: Some(client),
                process_id: Some(process),
            },
            started_at: at(0),
            last_seen: at(0),
            resume: true,
            check: ReturnCheck::default(),
        }
    }

    #[test]
    fn el_evento_lleva_tipo_cliente_y_proceso() {
        let client = Uuid::new_v4();
        let process = Uuid::new_v4();
        let event = external_event(&meeting(client, process), at(2));
        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["kind"], "external");
        assert_eq!(json["external_type"], "meeting");
        assert_eq!(json["client_id"], client.to_string());
        assert_eq!(json["process_id"], process.to_string());
        assert_eq!(json["started_at"], "2026-12-02T16:00:00Z");
        assert_eq!(json["ended_at"], "2026-12-02T16:02:00Z");
    }

    #[test]
    fn sin_cliente_valido_no_empieza() {
        assert!(parse_id("").is_err());
        assert!(parse_id("c1").is_err());
    }

    #[test]
    fn la_actividad_en_curso_se_guarda_y_se_vuelve_a_leer() {
        let dir = std::env::temp_dir().join(format!("tt-externa-{}", std::process::id()));
        let path = dir.join("external.json");
        let running = meeting(Uuid::new_v4(), Uuid::new_v4());

        write_saved(&path, Some(&running)).unwrap();
        let read = read_saved(&path).unwrap();
        assert_eq!(read.kind, running.kind);
        assert_eq!(read.assignment, running.assignment);
        assert_eq!(read.started_at, running.started_at);

        // Al terminarla se borra; borrarla otra vez no es un error.
        write_saved(&path, None).unwrap();
        write_saved(&path, None).unwrap();
        assert!(read_saved(&path).is_none());

        fs::write(&path, b"{no es json").unwrap();
        assert!(read_saved(&path).is_none());
    }

    #[test]
    fn si_el_agente_vuelve_pronto_la_actividad_sigue_en_curso() {
        let mut saved = meeting(Uuid::new_v4(), Uuid::new_v4());
        saved.last_seen = at(40);
        match restore(saved, at(45)) {
            Restore::Resume(running) => {
                assert_eq!(running.started_at, at(0));
                assert_eq!(running.last_seen, at(45));
            }
            other => panic!("se esperaba retomarla, llegó {other:?}"),
        }
    }

    #[test]
    fn si_tarda_en_volver_se_guarda_hasta_la_ultima_vez_que_se_vio() {
        let mut saved = meeting(Uuid::new_v4(), Uuid::new_v4());
        saved.last_seen = at(40);
        match restore(saved, at(24 * 60)) {
            Restore::Close(event) => {
                assert_eq!(event.started_at, at(0));
                assert_eq!(event.ended_at, at(40));
            }
            other => panic!("se esperaba guardarla, llegó {other:?}"),
        }
    }

    #[test]
    fn pregunta_tras_5_minutos_seguidos_en_la_computadora() {
        let mut check = ReturnCheck::default();
        // Lejos de la computadora no pregunta.
        assert!(!check.update(false, at(1)));
        // Vuelve a las 16:10; un rato sin teclado ni mouse reinicia la cuenta.
        assert!(!check.update(true, at(10)));
        assert!(!check.update(false, at(12)));
        assert!(!check.update(true, at(13)));
        assert!(!check.update(true, at(17)));
        assert!(check.update(true, at(18)));
        assert_eq!(check.asked_since(), Some(at(13)));
        // La pregunta queda en pie aunque se aleje, y no se repite.
        assert!(!check.update(false, at(19)));
        assert!(!check.update(true, at(30)));
        assert_eq!(check.asked_since(), Some(at(13)));
    }

    #[test]
    fn despues_de_si_sigo_no_vuelve_a_preguntar_en_30_minutos() {
        let mut check = ReturnCheck::default();
        check.update(true, at(0));
        assert!(check.update(true, at(5)));
        check.snooze(at(6));
        assert_eq!(check.asked_since(), None);
        for minute in 6..36 {
            assert!(
                !check.update(true, at(minute)),
                "preguntó a los {minute} min"
            );
        }
        assert!(!check.update(true, at(36)));
        assert!(check.update(true, at(41)));
    }
}
