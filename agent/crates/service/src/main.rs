//! Servicio de Windows. Corre como SYSTEM en la sesión 0 y lanza y vigila
//! un agente de sesión por cada usuario conectado por RDP.

#[cfg(windows)]
mod launcher;
#[cfg(windows)]
mod sessions;
#[cfg(windows)]
mod watchdog;

#[cfg(windows)]
fn main() {
    timetracker_common::logging::init("info");
    // TODO: registrar el servicio (windows-service) y atender SERVICE_CONTROL_SESSIONCHANGE.
}

#[cfg(not(windows))]
fn main() {
    eprintln!("timetracker-service solo corre en Windows.");
}
