//! Configuración del agente.

use std::time::Duration;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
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
            api_base_url: "http://localhost:3000".into(),
            idle_threshold_minutes: 5,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
