//! Configuración del agente.

use std::time::Duration;

use serde::{Deserialize, Serialize};

/// Backend de un agente recién instalado: el script de release lo fija al compilar
/// (`TIMETRACKER_API_URL`).
const DEFAULT_API_URL: &str = match option_env!("TIMETRACKER_API_URL") {
    Some(url) => url,
    None => "http://localhost:3000",
};

/// `config.json`. Un campo que falta toma su valor por defecto, así un archivo de una versión
/// anterior sigue sirviendo.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AgentConfig {
    /// URL base del backend (NestJS).
    pub api_base_url: String,
    /// Minutos sin actividad antes de preguntar. Por defecto 5; se acepta de 3 a 10.
    pub idle_threshold_minutes: u64,
}

impl AgentConfig {
    pub fn idle_threshold(&self) -> Duration {
        Duration::from_secs(self.idle_threshold_minutes.clamp(3, 10) * 60)
    }
}

impl Default for AgentConfig {
    fn default() -> Self {
        Self {
            api_base_url: DEFAULT_API_URL.into(),
            idle_threshold_minutes: 5,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_config_json_de_una_version_anterior_conserva_lo_que_tenia() {
        let config: AgentConfig = serde_json::from_str(
            r#"{"api_base_url":"https://tt.despacho.mx/api","web_base_url":"https://tt.despacho.mx","idle_threshold_minutes":7}"#,
        )
        .unwrap();
        assert_eq!(config.api_base_url, "https://tt.despacho.mx/api");
        assert_eq!(config.idle_threshold_minutes, 7);
    }

    #[test]
    fn el_umbral_de_inactividad_queda_entre_3_y_10_minutos() {
        let mut config = AgentConfig::default();
        assert_eq!(config.idle_threshold(), Duration::from_secs(5 * 60));
        config.idle_threshold_minutes = 1;
        assert_eq!(config.idle_threshold(), Duration::from_secs(3 * 60));
        config.idle_threshold_minutes = 30;
        assert_eq!(config.idle_threshold(), Duration::from_secs(10 * 60));
    }
}
