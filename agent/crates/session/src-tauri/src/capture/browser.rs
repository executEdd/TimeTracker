//! URL y título de la pestaña activa del navegador (UI Automation, la misma vía que usan los
//! lectores de pantalla). Solo se guarda el dominio y la ruta: los parámetros (`?…`) y el
//! fragmento (`#…`) se descartan porque pueden llevar tokens o datos de formularios.

/// Navegadores de los que se lee la URL.
const BROWSERS: [&str; 4] = ["chrome.exe", "msedge.exe", "firefox.exe", "brave.exe"];

/// Lo que agregan los navegadores al final del título de la ventana.
const SUFFIXES: [&str; 4] = ["Chrome", "Edge", "Firefox", "Brave"];

#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn is_browser(process_name: &str) -> bool {
    BROWSERS
        .iter()
        .any(|b| b.eq_ignore_ascii_case(process_name))
}

/// Título de la pestaña: el de la ventana sin " - Google Chrome", " - Microsoft Edge" ni
/// " — Mozilla Firefox", y sin el " y 23 páginas más" que agrega Edge con varias pestañas.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn tab_title(window_title: &str) -> String {
    for sep in [" - ", " — "] {
        if let Some((tab, browser)) = window_title.rsplit_once(sep) {
            // Edge escribe "Microsoft\u{200b}Edge" con un espacio de ancho cero.
            let browser = browser.replace('\u{200b}', "");
            if SUFFIXES.iter().any(|s| browser.contains(s)) {
                return without_more_tabs(tab.trim()).to_owned();
            }
        }
    }
    window_title.trim().to_owned()
}

/// Quita " y N páginas más" (o " and N more pages") y lo que siga, como el nombre del perfil
/// de Edge ("… y 3 páginas más - Personal").
fn without_more_tabs(tab: &str) -> &str {
    for (joiner, tails) in [
        (" y ", ["páginas más", "página más"]),
        (" and ", ["more pages", "more page"]),
    ] {
        for (at, _) in tab.rmatch_indices(joiner) {
            let rest = &tab[at + joiner.len()..];
            let digits = rest.chars().take_while(char::is_ascii_digit).count();
            if digits > 0
                && let Some(after) = rest[digits..].strip_prefix(' ')
                && tails.iter().any(|t| after.starts_with(t))
            {
                return &tab[..at];
            }
        }
    }
    tab
}

/// Limpia lo que hay en la barra de direcciones. `None` si no parece una dirección (por
/// ejemplo, una búsqueda a medio escribir).
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn normalize_url(raw: &str) -> Option<String> {
    let raw = raw.trim();
    // Un archivo local (PDF, XML) puede aparecer como ruta: "C:/Users/…/Recibos BS.pdf".
    let bytes = raw.as_bytes();
    if bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'/' | b'\\')
    {
        return Some(format!(
            "file:///{}",
            raw.replace('\\', "/").replace(' ', "%20")
        ));
    }
    if raw.is_empty() || raw.contains(char::is_whitespace) {
        return None;
    }
    let without_query = raw.split(['?', '#']).next().unwrap_or(raw);
    if without_query.contains("://") {
        return Some(without_query.to_owned());
    }
    // Chrome y Edge ocultan "https://" en la barra.
    let host = without_query.split('/').next().unwrap_or_default();
    (host.contains('.') || host.starts_with("localhost"))
        .then(|| format!("https://{without_query}"))
}

#[cfg(windows)]
pub(crate) use uia::read_url;

#[cfg(windows)]
mod uia {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
    };
    use windows::Win32::System::Variant::VARIANT;
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationValuePattern, TreeScope_Descendants,
        UIA_ControlTypePropertyId, UIA_EditControlTypeId, UIA_ValuePatternId,
    };

    thread_local! {
        /// Un cliente de UI Automation por hilo: crearlo cuesta, consultarlo no.
        static AUTOMATION: Option<IUIAutomation> = init();
    }

    fn init() -> Option<IUIAutomation> {
        // Si el hilo ya tenía COM en otro modo, CoInitializeEx avisa y COM sigue disponible.
        // SAFETY: sin punteros; inicia COM para este hilo.
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        // SAFETY: CLSID y contexto válidos para UI Automation.
        unsafe { CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) }.ok()
    }

    /// URL de la pestaña activa: el valor de la barra de direcciones, que es el primer campo de
    /// texto de la ventana del navegador.
    pub(crate) fn read_url(hwnd: HWND) -> Option<String> {
        AUTOMATION.with(|automation| {
            let automation = automation.as_ref()?;
            // SAFETY: `hwnd` es la ventana en primer plano; si ya se cerró, la llamada falla.
            let window = unsafe { automation.ElementFromHandle(hwnd) }.ok()?;
            let is_edit = VARIANT::from(UIA_EditControlTypeId.0);
            // SAFETY: propiedad y valor válidos para la condición.
            let condition =
                unsafe { automation.CreatePropertyCondition(UIA_ControlTypePropertyId, &is_edit) }
                    .ok()?;
            // SAFETY: búsqueda de solo lectura en el árbol de accesibilidad de la ventana.
            let address_bar =
                unsafe { window.FindFirst(TreeScope_Descendants, &condition) }.ok()?;
            // SAFETY: si el campo no tiene el patrón Value, devuelve un error.
            let value: IUIAutomationValuePattern =
                unsafe { address_bar.GetCurrentPatternAs(UIA_ValuePatternId) }.ok()?;
            // SAFETY: lectura del texto del campo.
            let text = unsafe { value.CurrentValue() }.ok()?;
            super::normalize_url(&String::from_utf16_lossy(&text))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconoce_los_navegadores_sin_importar_mayusculas() {
        assert!(is_browser("chrome.exe"));
        assert!(is_browser("MSEDGE.EXE"));
        assert!(!is_browser("EXCEL.EXE"));
        assert!(!is_browser("WhatsApp.Root.exe"));
    }

    #[test]
    fn el_titulo_de_la_pestana_no_lleva_el_nombre_del_navegador() {
        assert_eq!(
            tab_title("SAT - Declaraciones - Google Chrome"),
            "SAT - Declaraciones"
        );
        assert_eq!(
            tab_title("IDSE - Personal - Microsoft\u{200b} Edge"),
            "IDSE - Personal"
        );
        assert_eq!(tab_title("Infonavit — Mozilla Firefox"), "Infonavit");
        assert_eq!(tab_title("Sin sufijo - algo"), "Sin sufijo - algo");
    }

    #[test]
    fn quita_el_conteo_de_pestanas_de_edge() {
        assert_eq!(
            tab_title("Example Domain y 23 páginas más - Personal: Microsoft\u{200b} Edge"),
            "Example Domain"
        );
        assert_eq!(
            tab_title("SAT y 1 página más - Microsoft\u{200b} Edge"),
            "SAT"
        );
        assert_eq!(
            tab_title("IMSS and 4 more pages - Personal - Microsoft\u{200b} Edge"),
            "IMSS"
        );
        // Un título que de verdad contiene " y " no se corta.
        assert_eq!(
            tab_title("Nómina y finiquito - Google Chrome"),
            "Nómina y finiquito"
        );
    }

    #[test]
    fn agrega_https_cuando_la_barra_lo_oculta() {
        assert_eq!(
            normalize_url("www.sat.gob.mx/declaracion"),
            Some("https://www.sat.gob.mx/declaracion".into())
        );
    }

    #[test]
    fn descarta_parametros_y_fragmento() {
        assert_eq!(
            normalize_url("https://idse.imss.gob.mx/imss/?token=abc123&rfc=XAXX010101000#pagos"),
            Some("https://idse.imss.gob.mx/imss/".into())
        );
    }

    #[test]
    fn una_busqueda_a_medio_escribir_no_es_url() {
        assert_eq!(normalize_url("nomina bs ecologico"), None);
        assert_eq!(normalize_url("   "), None);
        assert_eq!(normalize_url("palabra"), None);
    }

    #[test]
    fn una_ruta_local_en_la_barra_se_vuelve_url_de_archivo() {
        assert_eq!(
            normalize_url(r"Z:\Clientes\BS_ECOLOGICO\Recibos BS.pdf"),
            Some("file:///Z:/Clientes/BS_ECOLOGICO/Recibos%20BS.pdf".into())
        );
        assert_eq!(
            normalize_url("file:///C:/Users/ana/Recibos%20BS.pdf"),
            Some("file:///C:/Users/ana/Recibos%20BS.pdf".into())
        );
    }

    #[test]
    fn acepta_localhost() {
        assert_eq!(
            normalize_url("localhost:5173/revision"),
            Some("https://localhost:5173/revision".into())
        );
    }
}
