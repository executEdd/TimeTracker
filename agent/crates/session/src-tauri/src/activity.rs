//! Ciclo de captura: cada 2 s lee la ventana activa, arma los tramos, guarda los cerrados en
//! la cola local cifrada y le avisa al panel qué se está registrando ahora. El envío al
//! backend (D2.5) lee de esa cola.

use std::sync::{Mutex, mpsc};
use std::thread;
use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::{AppHandle, Manager};
use tauri_specta::Event;
use timetracker_common::event::{ActivityEvent, WindowInfo};
use timetracker_session_core::capture;
use timetracker_session_core::idle::prompt::{AwayTracker, MIN_AWAY};
use timetracker_session_core::idle::{self, IdleState};
use timetracker_session_core::spans::{self, SpanBuilder};
use timetracker_session_core::storage::Queue;

use crate::auth::Auth;
use crate::privacy::Privacy;
use crate::tray::PauseState;
use crate::{external, idle_prompt};

/// Cada cuánto se toma una muestra.
const EVERY: Duration = Duration::from_secs(2);
/// Durante una reunión o llamada, el usuario "está en la computadora" si usó el teclado o el
/// mouse en este último tiempo.
const AT_COMPUTER: Duration = Duration::from_secs(60);

#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq, Type)]
#[serde(rename_all = "snake_case")]
pub enum ActivityState {
    Active,
    Idle,
    Locked,
    Paused,
    /// Fuera del horario de captura del despacho: no se lee ninguna ventana.
    OffHours,
    /// El usuario no ha aceptado el aviso de privacidad vigente: tampoco.
    NoticePending,
}

/// Lo que el agente está registrando ahora: el "Ahora" del panel.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Type, Event)]
pub struct ActivityNow {
    pub state: ActivityState,
    pub process_name: Option<String>,
    pub window_title: Option<String>,
    pub tab_title: Option<String>,
    pub url: Option<String>,
    /// Ruta del archivo abierto, para que el backend detecte la carpeta del cliente (D2.8).
    pub file_path: Option<String>,
    /// Desde cuándo está en esta misma ventana, en milisegundos desde 1970 (UTC).
    pub since_ms: f64,
}

/// La última actividad publicada, para el panel que se abre después de que cambió.
#[derive(Default)]
pub struct CurrentActivity(Mutex<Option<ActivityNow>>);

impl CurrentActivity {
    pub fn get(&self) -> Option<ActivityNow> {
        self.0
            .lock()
            .map_or_else(|p| p.into_inner().clone(), |g| g.clone())
    }
}

/// El hilo de captura y el canal para pedirle que se detenga.
struct CaptureThread(Mutex<Option<(mpsc::Sender<()>, thread::JoinHandle<()>)>>);

/// Arranca el ciclo en su propio hilo. Las carpetas de los clientes para la captura de rutas
/// las carga `panel::start_folder_refresh`.
pub fn start(app: &AppHandle) -> std::io::Result<()> {
    app.manage(CurrentActivity::default());
    let (stop_tx, stop_rx) = mpsc::channel();
    let handle = app.clone();
    let join = thread::Builder::new()
        .name("captura".into())
        .spawn(move || run(&handle, &stop_rx))?;
    app.manage(CaptureThread(Mutex::new(Some((stop_tx, join)))));
    Ok(())
}

/// Detiene el ciclo y espera a que guarde el tramo abierto. Se llama al salir del agente,
/// para no perder lo que se estaba registrando.
pub fn stop(app: &AppHandle) {
    let Some(capture) = app.try_state::<CaptureThread>() else {
        return;
    };
    let taken = capture.0.lock().unwrap_or_else(|p| p.into_inner()).take();
    let Some((stop_tx, join)) = taken else {
        return;
    };
    let _ = stop_tx.send(());
    if join.join().is_err() {
        tracing::error!("el hilo de captura terminó con un pánico");
    }
}

fn run(app: &AppHandle, stop: &mpsc::Receiver<()>) {
    let queue = open_queue(app);
    let mut spans = SpanBuilder::new();
    let mut window: Option<WindowInfo> = None;
    let mut since = Utc::now();
    let mut last_state = ActivityState::Active;
    let mut last_tick = since;
    let mut away = AwayTracker::default();

    loop {
        let now = Utc::now();
        // En cada vuelta: si el administrador cambia los Ajustes, aplican sin reiniciar.
        let threshold = app.state::<Auth>().idle_threshold();
        let schedule = app.state::<Auth>().schedule();

        // Entre dos vueltas pasan 2 s. Si pasó mucho más, el equipo estuvo suspendido, y la tecla
        // que lo despierta haría parecer que el usuario nunca se fue: la ausencia empieza en la
        // última vuelta. En una reunión no, porque ese tiempo ya se está contando.
        if last_state == ActivityState::Active && now - last_tick >= MIN_AWAY {
            away.update(Some(last_tick), last_tick, &schedule);
        }
        last_tick = now;

        let idle_state = idle::current(threshold);
        let state = if app.state::<PauseState>().get() {
            ActivityState::Paused
        } else if !app.state::<Privacy>().accepted() {
            ActivityState::NoticePending
        } else if !schedule.contains(now) {
            ActivityState::OffHours
        } else {
            match idle_state {
                IdleState::Active => ActivityState::Active,
                IdleState::Idle { .. } => ActivityState::Idle,
                IdleState::Locked { .. } => ActivityState::Locked,
            }
        };

        // Al quedar inactivo aparece el aviso "¿Sigues ahí?"; al volver (o al bloquear la
        // sesión, donde nadie lo vería) se cierra.
        if state != last_state {
            if state == ActivityState::Idle {
                idle_prompt::show(app);
            } else if last_state == ActivityState::Idle {
                idle_prompt::close(app);
            }
            last_state = state;
        }

        // Durante una reunión o llamada (la captura está en pausa) se anota cada minuto que sigue,
        // y si el usuario vuelve a usar la computadora se le pregunta si sigue en ella.
        if state == ActivityState::Paused {
            let at_computer = matches!(idle::current(AT_COMPUTER), IdleState::Active);
            external::tick(app, at_computer, now);
        }

        // Al volver de una ausencia, el panel pregunta qué hacer con ese tiempo (D2.6).
        let away_since = match (state, idle_state) {
            (ActivityState::Idle | ActivityState::Locked, IdleState::Idle { since })
            | (ActivityState::Idle | ActivityState::Locked, IdleState::Locked { since }) => {
                Some(since)
            }
            _ => None,
        };
        if let Some(period) = away.update(away_since, now, &schedule) {
            idle_prompt::ask(app, period);
        }

        let sample = match state {
            // Con el panel del agente o la interfaz de Windows al frente (iconos ocultos, barra de
            // tareas, Alt+Tab) se sigue contando lo que se estaba haciendo.
            ActivityState::Active if capture::focus_is_transient() => window.clone(),
            ActivityState::Active => capture::sample(),
            _ => None,
        };
        // El cronómetro del panel solo vuelve a cero si cambió la actividad, no por un indicador
        // animado o un contador en el título.
        if !spans::same_sample(sample.as_ref(), window.as_ref()) {
            since = now;
        }

        // Al detectar inactividad, el tramo termina en la última entrada del usuario, no ahora.
        let closed = match (state, idle_state) {
            (ActivityState::Idle | ActivityState::Locked, IdleState::Idle { since: last })
            | (ActivityState::Idle | ActivityState::Locked, IdleState::Locked { since: last }) => {
                spans.flush(last)
            }
            _ => spans.push(sample.clone(), now),
        };
        if let Some(event) = closed {
            save(queue.as_ref(), &event);
        }

        window = sample;
        publish(app, now_of(state, window.as_ref(), since));
        // Espera la siguiente muestra, o la orden de detenerse al salir.
        if let Err(mpsc::RecvTimeoutError::Timeout) = stop.recv_timeout(EVERY) {
            continue;
        }
        if let Some(event) = spans.flush(Utc::now()) {
            save(queue.as_ref(), &event);
        }
        tracing::info!("captura detenida");
        return;
    }
}

fn save(queue: Option<&Queue>, event: &ActivityEvent) {
    match queue.map(|q| q.enqueue(event)) {
        Some(Ok(())) => tracing::debug!("tramo guardado: {}", event.event_id),
        Some(Err(e)) => tracing::error!("no se pudo guardar el tramo {}: {e}", event.event_id),
        None => tracing::error!("sin cola local, se pierde el tramo {}", event.event_id),
    }
}

/// `%LOCALAPPDATA%\TimeTracker\agent.db` (en Linux, `~/.local/share/TimeTracker/agent.db`).
/// Si no se puede abrir, el agente sigue capturando y lo avisa en el log.
pub(crate) fn open_queue(app: &AppHandle) -> Option<Queue> {
    let path = match app.path().local_data_dir() {
        Ok(dir) => dir.join("TimeTracker").join("agent.db"),
        Err(e) => {
            tracing::error!("no se encontró la carpeta de datos del usuario: {e}");
            return None;
        }
    };
    match Queue::open(&path) {
        Ok(queue) => {
            tracing::info!("cola local en {}", path.display());
            Some(queue)
        }
        Err(e) => {
            tracing::error!("no se pudo abrir la cola local en {}: {e}", path.display());
            None
        }
    }
}

fn now_of(state: ActivityState, window: Option<&WindowInfo>, since: DateTime<Utc>) -> ActivityNow {
    ActivityNow {
        state,
        process_name: window.map(|w| w.process_name.clone()),
        window_title: window.and_then(|w| w.window_title.clone()),
        tab_title: window.and_then(|w| w.tab_title.clone()),
        url: window.and_then(|w| w.url.clone()),
        file_path: window.and_then(|w| w.file_path.clone()),
        since_ms: since.timestamp_millis() as f64,
    }
}

/// Guarda la actividad y avisa a las ventanas, solo si cambió.
fn publish(app: &AppHandle, current: ActivityNow) {
    let state = app.state::<CurrentActivity>();
    {
        let mut slot = state.0.lock().unwrap_or_else(|p| p.into_inner());
        if slot.as_ref() == Some(&current) {
            return;
        }
        *slot = Some(current.clone());
    }
    if let Err(e) = current.emit(app) {
        tracing::warn!("no se pudo avisar la actividad a la UI: {e}");
    }
}
