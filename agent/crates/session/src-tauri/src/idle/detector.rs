//! Detecta inactividad: 5 min sin mouse ni teclado (configurable de 3 a 10), o la sesión
//! bloqueada o desconectada. En Escritorio Remoto, todo esto ya es por sesión.

use std::time::Duration;

use chrono::{DateTime, TimeDelta, Utc};

/// Estado de inactividad. `since` es el momento de la última entrada del usuario.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IdleState {
    Active,
    Idle {
        since: DateTime<Utc>,
    },
    /// Sesión bloqueada (Win+L) o desconectada (se cerró la ventana de Escritorio Remoto).
    Locked {
        since: DateTime<Utc>,
    },
}

/// Estado de la sesión de Windows del usuario.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionState {
    Active,
    Locked,
    Disconnected,
}

/// Estado actual con el umbral dado (usa `AgentConfig::idle_threshold()`).
pub fn current(threshold: Duration) -> IdleState {
    classify(sys::idle_for(), sys::session_state(), threshold, Utc::now())
}

/// Regla, sin llamadas a Windows: el bloqueo o la desconexión ganan; si no, hay inactividad
/// cuando el tiempo sin entrada alcanza el umbral.
pub fn classify(
    idle_for: Duration,
    session: SessionState,
    threshold: Duration,
    now: DateTime<Utc>,
) -> IdleState {
    let since = now - TimeDelta::from_std(idle_for).unwrap_or(TimeDelta::zero());
    match session {
        SessionState::Locked | SessionState::Disconnected => IdleState::Locked { since },
        SessionState::Active if idle_for >= threshold => IdleState::Idle { since },
        SessionState::Active => IdleState::Active,
    }
}

#[cfg(windows)]
mod sys {
    use std::time::Duration;

    use windows::Win32::System::RemoteDesktop::{
        WTS_CONNECTSTATE_CLASS, WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTS_INFO_CLASS,
        WTS_SESSIONSTATE_LOCK, WTSActive, WTSConnectState, WTSFreeMemory, WTSINFOEXW,
        WTSQuerySessionInformationW, WTSSessionInfoEx,
    };
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows::core::PWSTR;

    use super::SessionState;

    /// Tiempo desde la última vez que el usuario movió el mouse o tecleó en esta sesión.
    pub fn idle_for() -> Duration {
        let mut info = LASTINPUTINFO {
            cbSize: size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        // SAFETY: `info` vive durante la llamada y `cbSize` es correcto.
        if !unsafe { GetLastInputInfo(&mut info) }.as_bool() {
            return Duration::ZERO;
        }
        // SAFETY: sin argumentos.
        let now = unsafe { GetTickCount() };
        // Los dos contadores dan la vuelta cada 49.7 días; la resta con vuelta lo resuelve.
        Duration::from_millis(u64::from(now.wrapping_sub(info.dwTime)))
    }

    pub fn session_state() -> SessionState {
        if let Some(state) = query::<WTS_CONNECTSTATE_CLASS>(WTSConnectState)
            && state != WTSActive
        {
            return SessionState::Disconnected;
        }
        if let Some(info) = query::<WTSINFOEXW>(WTSSessionInfoEx)
            && info.Level == 1
        {
            // SAFETY: con Level == 1, la variante válida de la unión es WTSInfoExLevel1.
            let flags = unsafe { info.Data.WTSInfoExLevel1.SessionFlags };
            if flags == WTS_SESSIONSTATE_LOCK as i32 {
                return SessionState::Locked;
            }
        }
        SessionState::Active
    }

    /// Consulta un dato de la sesión actual y lo copia antes de liberar la memoria de Windows.
    fn query<T: Copy>(class: WTS_INFO_CLASS) -> Option<T> {
        let mut buf = PWSTR::null();
        let mut bytes = 0u32;
        // SAFETY: `buf` y `bytes` viven durante la llamada; si tiene éxito, Windows reserva el búfer.
        unsafe {
            WTSQuerySessionInformationW(
                Some(WTS_CURRENT_SERVER_HANDLE),
                WTS_CURRENT_SESSION,
                class,
                &mut buf,
                &mut bytes,
            )
        }
        .ok()?;
        // SAFETY: se lee solo si el búfer tiene el tamaño de `T`, sin suponer alineación.
        let value = (bytes as usize >= size_of::<T>())
            .then(|| unsafe { buf.0.cast::<T>().read_unaligned() });
        // SAFETY: el búfer lo reservó WTSQuerySessionInformationW y no se vuelve a usar.
        unsafe { WTSFreeMemory(buf.0.cast()) };
        value
    }
}

// Las pruebas de la CI corren en Linux: ahí no hay sesión de Windows que consultar.
#[cfg(not(windows))]
mod sys {
    use std::time::Duration;

    use super::SessionState;

    pub fn idle_for() -> Duration {
        Duration::ZERO
    }

    pub fn session_state() -> SessionState {
        SessionState::Active
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const UMBRAL: Duration = Duration::from_secs(5 * 60);

    fn now() -> DateTime<Utc> {
        "2026-12-03T15:00:00Z".parse().unwrap()
    }

    #[test]
    fn con_actividad_reciente_esta_activo() {
        let state = classify(Duration::from_secs(30), SessionState::Active, UMBRAL, now());
        assert_eq!(state, IdleState::Active);
    }

    #[test]
    fn al_llegar_al_umbral_esta_inactivo_desde_la_ultima_entrada() {
        let state = classify(UMBRAL, SessionState::Active, UMBRAL, now());
        assert_eq!(
            state,
            IdleState::Idle {
                since: now() - TimeDelta::minutes(5)
            }
        );
    }

    #[test]
    fn bloqueada_cuenta_aunque_no_se_llegue_al_umbral() {
        let state = classify(Duration::from_secs(10), SessionState::Locked, UMBRAL, now());
        assert_eq!(
            state,
            IdleState::Locked {
                since: now() - TimeDelta::seconds(10)
            }
        );
    }

    #[test]
    fn desconectada_cuenta_como_bloqueada() {
        let state = classify(Duration::ZERO, SessionState::Disconnected, UMBRAL, now());
        assert_eq!(state, IdleState::Locked { since: now() });
    }

    #[cfg(not(windows))]
    #[test]
    fn fuera_de_windows_siempre_esta_activo() {
        assert_eq!(current(UMBRAL), IdleState::Active);
    }
}
