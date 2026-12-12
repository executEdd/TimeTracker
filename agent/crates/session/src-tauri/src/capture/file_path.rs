//! Ruta del archivo abierto, a partir del título de la ventana.
//!
//! Las aplicaciones muestran el nombre del archivo en el título (`Prenomina_BS.xlsx - Excel`),
//! pero no la carpeta. Para encontrar la ruta completa se indexan los nombres de las carpetas
//! de los clientes (solo nombres, nunca el contenido) y se busca ahí. Si el mismo nombre está
//! en varios lugares, se elige el que se abrió al último según los Recientes de Windows; si
//! tampoco ahí se sabe, no se adivina: la ruta queda vacía y el cliente lo decide otra regla.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::time::SystemTime;

/// Hasta qué profundidad se recorren las carpetas de los clientes.
const MAX_DEPTH: usize = 8;
/// Cuántas entradas se indexan como máximo (protege contra unidades de red enormes o lentas).
const MAX_ENTRIES: usize = 200_000;

/// Programas que muestran el nombre del archivo en el título. En ellos también se acepta el
/// nombre sin extensión, porque Windows puede ocultarla ("Prenomina_BS - Excel").
const DOCUMENT_APPS: [&str; 12] = [
    "excel.exe",
    "winword.exe",
    "powerpnt.exe",
    "soffice.bin",
    "acrobat.exe",
    "acrord32.exe",
    "foxitpdfreader.exe",
    "foxitreader.exe",
    "sumatrapdf.exe",
    "notepad.exe",
    "notepad++.exe",
    "xmlnotepad.exe",
];

/// Marcas que algunas aplicaciones agregan al nombre del archivo en el título.
const MARKERS: [&str; 8] = [
    "modo de compatibilidad",
    "compatibility mode",
    "solo lectura",
    "read-only",
    "vista protegida",
    "protected view",
    "guardado",
    "saved",
];

/// Índice de nombres de archivos y carpetas dentro de las carpetas de los clientes.
/// Las llaves van en minúsculas: en Windows los nombres no distinguen mayúsculas.
#[derive(Debug, Default)]
pub struct FolderIndex {
    files: HashMap<String, Vec<PathBuf>>,
    stems: HashMap<String, Vec<PathBuf>>,
    dirs: HashMap<String, Vec<PathBuf>>,
    entries: usize,
}

impl FolderIndex {
    /// Recorre las carpetas raíz (por ejemplo `Z:\Clientes\BS_ECOLOGICO`). Las que no existen o
    /// no se pueden leer se omiten.
    pub fn build(roots: &[PathBuf]) -> Self {
        let mut index = Self::default();
        let mut pending: Vec<(PathBuf, usize)> = roots.iter().map(|r| (r.clone(), 0)).collect();

        while let Some((dir, depth)) = pending.pop() {
            let Ok(entries) = fs::read_dir(&dir) else {
                continue;
            };
            for entry in entries.flatten() {
                if index.entries >= MAX_ENTRIES {
                    return index;
                }
                let Ok(kind) = entry.file_type() else {
                    continue;
                };
                let path = entry.path();
                let name = entry.file_name().to_string_lossy().to_lowercase();
                index.entries += 1;
                if kind.is_dir() {
                    index.dirs.entry(name).or_default().push(path.clone());
                    if depth + 1 < MAX_DEPTH {
                        pending.push((path, depth + 1));
                    }
                } else if kind.is_file() {
                    if let Some(stem) = path.file_stem() {
                        let stem = stem.to_string_lossy().to_lowercase();
                        index.stems.entry(stem).or_default().push(path.clone());
                    }
                    index.files.entry(name).or_default().push(path);
                }
            }
        }
        index
    }

    /// Cuántos archivos y carpetas se indexaron.
    pub fn len(&self) -> usize {
        self.entries
    }

    pub fn is_empty(&self) -> bool {
        self.entries == 0
    }

    /// Ruta del archivo (o carpeta, en el Explorador) que muestra el título de la ventana. Si el
    /// nombre se repite en varias carpetas, la del que se abrió al último según los Recientes de
    /// Windows.
    pub fn resolve(&self, process_name: &str, title: &str) -> Option<PathBuf> {
        self.resolve_with(process_name, title, recent::last_opened)
    }

    /// Como [`resolve`](Self::resolve), con `last_opened(nombre)` en lugar de los Recientes de
    /// Windows: a dónde apunta el último archivo o carpeta abierto con ese nombre, y cuándo.
    fn resolve_with(
        &self,
        process_name: &str,
        title: &str,
        last_opened: impl Fn(&str) -> Option<(PathBuf, SystemTime)>,
    ) -> Option<PathBuf> {
        let process = process_name.to_lowercase();
        let is_document_app = DOCUMENT_APPS.contains(&process.as_str());
        let is_explorer = process == "explorer.exe";

        // Con "Mostrar la ruta completa en la barra de título", el Explorador ya la trae.
        if is_explorer && looks_like_path(title) {
            return Some(PathBuf::from(title.trim()));
        }

        // Del candidato más largo al más corto: así un nombre con " - " no se corta de más.
        for candidate in candidates(title) {
            let key = candidate.to_lowercase();
            let found = self.files.get(&key).or_else(|| {
                if is_document_app {
                    self.stems.get(&key)
                } else if is_explorer {
                    self.dirs.get(&key)
                } else {
                    None
                }
            });
            if let Some(paths) = found {
                return match paths.as_slice() {
                    [only] => Some(only.clone()),
                    // Varios con el mismo nombre (p. ej. "Prenomina.xlsx" en cada cliente).
                    many => most_recent(many, &last_opened),
                };
            }
        }
        None
    }
}

/// Entre varios archivos con el mismo nombre, el que se abrió al último. Si los Recientes no
/// apuntan a ninguno de ellos, no se adivina.
fn most_recent(
    paths: &[PathBuf],
    last_opened: impl Fn(&str) -> Option<(PathBuf, SystemTime)>,
) -> Option<PathBuf> {
    // Sin extensión ("Prenomina - Excel") pueden ser varios nombres: Prenomina.xlsx, Prenomina.xls…
    let mut names: Vec<String> = Vec::new();
    for name in paths.iter().filter_map(|p| p.file_name()) {
        let name = name.to_string_lossy().into_owned();
        if !names.contains(&name) {
            names.push(name);
        }
    }
    names
        .iter()
        .filter_map(|name| last_opened(name))
        .filter_map(|(target, when)| matching(paths, &target).map(|path| (when, path)))
        .max_by_key(|(when, _)| *when)
        .map(|(_, path)| path.clone())
}

/// La ruta de `paths` que es `target`. Se compara sin la unidad ni el servidor, porque el mismo
/// archivo se ve como `Z:\Clientes\…` o como `\\TT-SERVER\Despacho\Clientes\…`.
fn matching<'a>(paths: &'a [PathBuf], target: &Path) -> Option<&'a PathBuf> {
    let target = normalized(target);
    paths
        .iter()
        .filter_map(|path| {
            let path_text = normalized(path);
            let rest = without_root(&path_text);
            (!rest.is_empty() && target.ends_with(rest)).then_some((rest.len(), path))
        })
        .max_by_key(|(len, _)| *len)
        .map(|(_, path)| path)
}

fn normalized(path: &Path) -> String {
    path.to_string_lossy().replace('/', "\\").to_lowercase()
}

/// `z:\clientes\x.xlsx` → `\clientes\x.xlsx`; `\\servidor\recurso\clientes\x.xlsx` → `\clientes\x.xlsx`.
fn without_root(path: &str) -> &str {
    if let Some(unc) = path.strip_prefix(r"\\") {
        // Salta el servidor y el recurso compartido.
        let after_server = unc.find('\\').map_or("", |at| &unc[at + 1..]);
        return after_server.find('\\').map_or("", |at| &after_server[at..]);
    }
    match path.as_bytes() {
        [_, b':', ..] => &path[2..],
        _ => path,
    }
}

/// Los Recientes de Windows: al abrir un archivo o una carpeta, Windows crea (o reemplaza)
/// `%APPDATA%\Microsoft\Windows\Recent\<nombre>.lnk`, que apunta al último abierto con ese nombre.
/// Solo se lee a dónde apunta el acceso directo, nunca el archivo.
mod recent {
    use std::path::PathBuf;
    use std::time::SystemTime;

    /// A dónde apunta el acceso directo de `name` en los Recientes y cuándo se actualizó.
    pub(super) fn last_opened(name: &str) -> Option<(PathBuf, SystemTime)> {
        #[cfg(windows)]
        {
            use std::cell::RefCell;
            use std::collections::HashMap;

            type Cache = HashMap<PathBuf, (SystemTime, Option<PathBuf>)>;
            thread_local! {
                /// Se consulta en cada muestra (cada 2 s): el acceso directo solo se vuelve a leer
                /// si cambió.
                static CACHE: RefCell<Cache> = RefCell::new(HashMap::new());
            }

            let lnk = PathBuf::from(std::env::var_os("APPDATA")?)
                .join(r"Microsoft\Windows\Recent")
                .join(format!("{name}.lnk"));
            let modified = std::fs::metadata(&lnk).ok()?.modified().ok()?;
            let target = CACHE.with_borrow_mut(|cache| match cache.get(&lnk) {
                Some((at, target)) if *at == modified => target.clone(),
                _ => {
                    let target = shell::link_target(&lnk);
                    cache.insert(lnk, (modified, target.clone()));
                    target
                }
            })?;
            Some((target, modified))
        }

        #[cfg(not(windows))]
        {
            let _ = name;
            None
        }
    }

    #[cfg(windows)]
    pub(super) mod shell {
        use std::os::windows::ffi::OsStrExt;
        use std::path::{Path, PathBuf};

        use windows::Win32::System::Com::{
            CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
            IPersistFile, STGM_READ,
        };
        use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
        use windows::core::{Interface, PCWSTR};

        pub(crate) fn wide(path: &Path) -> Vec<u16> {
            path.as_os_str().encode_wide().chain(Some(0)).collect()
        }

        /// A dónde apunta el acceso directo `lnk`. No abre ni comprueba el destino.
        pub(crate) fn link_target(lnk: &Path) -> Option<PathBuf> {
            // Si el hilo ya tenía COM (UI Automation en la captura), CoInitializeEx avisa y sigue.
            // SAFETY: sin punteros; inicia COM para este hilo.
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            // SAFETY: CLSID y contexto válidos para los accesos directos del Shell.
            let link: IShellLinkW =
                unsafe { CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER) }.ok()?;
            let file: IPersistFile = link.cast().ok()?;
            let name = wide(lnk);
            // SAFETY: `name` termina en nulo y vive durante la llamada.
            unsafe { file.Load(PCWSTR(name.as_ptr()), STGM_READ) }.ok()?;
            let mut buf = vec![0u16; 32_768];
            // SAFETY: el búfer vive durante la llamada; sin datos de búsqueda (puntero nulo).
            unsafe { link.GetPath(&mut buf, std::ptr::null_mut(), 0) }.ok()?;
            let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            (len > 0).then(|| PathBuf::from(String::from_utf16_lossy(&buf[..len])))
        }
    }
}

/// Posibles nombres de archivo dentro del título, del más largo al más corto:
/// "Nómina - Enero.xlsx - Excel" → ["Nómina - Enero.xlsx - Excel", "Nómina - Enero.xlsx", "Nómina"].
fn candidates(title: &str) -> Vec<String> {
    let title = title.trim().trim_start_matches(['*', '•']).trim();
    // El Bloc de notas de Windows 11 usa ": " ("Notas.txt: Bloc de notas"). Un nombre de archivo
    // no puede llevar ":", así que todo lo que sigue a ": " no es parte del nombre.
    let title = title.split(": ").next().unwrap_or(title);
    let parts: Vec<&str> = title.split(" - ").collect();
    (1..=parts.len())
        .rev()
        .map(|n| without_markers(&parts[..n].join(" - ")))
        .filter(|c| !c.is_empty())
        .collect()
}

/// Quita del final "[Solo lectura]", "(Modo de compatibilidad)" y similares.
fn without_markers(text: &str) -> String {
    let mut text = text.trim();
    loop {
        let before = text;
        for (open, close) in [('[', ']'), ('(', ')')] {
            if let Some(rest) = text.strip_suffix(close)
                && let Some(at) = rest.rfind(open)
            {
                let inside = rest[at + 1..].trim().to_lowercase();
                // Los corchetes siempre son marca; los paréntesis solo si son una marca conocida,
                // para no cortar nombres como "Prenomina (1).xlsx".
                if open == '[' || MARKERS.contains(&inside.as_str()) {
                    text = rest[..at].trim();
                }
            }
        }
        if text == before {
            return text.to_owned();
        }
    }
}

fn looks_like_path(text: &str) -> bool {
    let text = text.trim();
    let bytes = text.as_bytes();
    text.starts_with(r"\\") || (bytes.len() >= 3 && bytes[1] == b':' && bytes[2] == b'\\')
}

/// Ruta de un archivo abierto en el navegador (`file:///Z:/Clientes/Recibos%20BS.pdf`).
pub fn from_file_url(url: &str) -> Option<String> {
    let rest = url.strip_prefix("file:///").or_else(|| {
        // file://servidor/recurso/... es una ruta de red.
        url.strip_prefix("file://")
            .map(|r| r.trim_start_matches('/'))
    })?;
    let decoded = percent_decode(rest)?;
    let path = if url.starts_with("file:///") {
        decoded.replace('/', "\\")
    } else {
        format!(r"\\{}", decoded.replace('/', "\\"))
    };
    Some(path)
}

fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Índice compartido por el ciclo de captura. Se reemplaza entero al actualizar el catálogo.
static INDEX: RwLock<Option<Arc<FolderIndex>>> = RwLock::new(None);

/// Indexa las carpetas de los clientes y reemplaza el índice anterior. Puede tardar en una unidad
/// de red: llámalo desde un hilo aparte (al iniciar y cada 10 min). Devuelve cuántas entradas indexó.
pub fn set_client_folders(roots: &[PathBuf]) -> usize {
    let index = Arc::new(FolderIndex::build(roots));
    let entries = index.len();
    if let Ok(mut slot) = INDEX.write() {
        *slot = Some(index);
    }
    entries
}

/// Ruta del archivo de la ventana con el índice actual. `None` si todavía no hay índice.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn resolve(process_name: &str, title: &str) -> Option<String> {
    let index = INDEX.read().ok()?.clone()?;
    index
        .resolve(process_name, title)
        .map(|p| p.to_string_lossy().into_owned())
}

/// Ruta como texto, para comparar en las pruebas sin importar el separador.
#[cfg(test)]
fn shown(path: &std::path::Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Carpeta temporal con la estructura de clientes de la demo.
    fn fixture(name: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("tt-indice-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        for (dir, files) in [
            (
                "BS_ECOLOGICO/2026/12_Diciembre",
                &[
                    "Prenomina_BS.xlsx",
                    "Nomina - Enero.xlsx",
                    "Recibos_BS.pdf",
                    "Prenomina (1).xlsx",
                    "Notas_BS.txt",
                ][..],
            ),
            ("PLANETA/2026/12_Diciembre", &["Prenomina.xlsx"][..]),
            ("RENACIDO/2026/12_Diciembre", &["Prenomina.xlsx"][..]),
            ("PLANETA/Papeles_Planeta", &[][..]),
        ] {
            let dir = root.join(dir);
            fs::create_dir_all(&dir).unwrap();
            for file in files {
                fs::write(dir.join(file), b"").unwrap();
            }
        }
        root
    }

    /// Sin Recientes: las pruebas no dependen de lo que se abrió en esta máquina.
    fn resolved(index: &FolderIndex, process: &str, title: &str) -> Option<String> {
        index
            .resolve_with(process, title, |_| None)
            .map(|p| shown(&p))
    }

    /// Con unos Recientes de prueba: `(nombre, a dónde apunta, segundos desde 1970)`.
    fn resolved_with_recent(
        index: &FolderIndex,
        process: &str,
        title: &str,
        recent: &[(&str, PathBuf, u64)],
    ) -> Option<String> {
        index
            .resolve_with(process, title, |name| {
                recent
                    .iter()
                    .find(|(n, ..)| *n == name)
                    .map(|(_, target, secs)| {
                        (
                            target.clone(),
                            SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(*secs),
                        )
                    })
            })
            .map(|p| shown(&p))
    }

    #[test]
    fn encuentra_el_archivo_de_excel_por_su_titulo() {
        let root = fixture("excel");
        let index = FolderIndex::build(std::slice::from_ref(&root));
        let path = resolved(&index, "EXCEL.EXE", "Prenomina_BS.xlsx - Excel").unwrap();
        assert!(
            path.ends_with("BS_ECOLOGICO/2026/12_Diciembre/Prenomina_BS.xlsx"),
            "{path}"
        );
        assert!(index.len() >= 10);
    }

    #[test]
    fn ignora_las_marcas_de_compatibilidad_y_solo_lectura() {
        let index = FolderIndex::build(&[fixture("marcas")]);
        for title in [
            "Prenomina_BS.xlsx  -  Modo de compatibilidad - Excel",
            "Prenomina_BS.xlsx [Solo lectura] - Excel",
            "Prenomina_BS.xlsx (Modo de compatibilidad) - Excel",
            "*Prenomina_BS.xlsx - Excel",
        ] {
            assert!(
                resolved(&index, "EXCEL.EXE", title).is_some(),
                "no resolvió: {title}"
            );
        }
    }

    #[test]
    fn entiende_el_titulo_del_bloc_de_notas_de_windows_11() {
        let index = FolderIndex::build(&[fixture("bloc")]);
        for title in ["Notas_BS.txt: Bloc de notas", "*Notas_BS.txt: Notepad"] {
            let path = resolved(&index, "Notepad.exe", title).unwrap();
            assert!(path.ends_with("Notas_BS.txt"), "{title} → {path}");
        }
    }

    #[test]
    fn un_nombre_con_guion_no_se_corta() {
        let index = FolderIndex::build(&[fixture("guion")]);
        let path = resolved(&index, "EXCEL.EXE", "Nomina - Enero.xlsx - Excel").unwrap();
        assert!(path.ends_with("Nomina - Enero.xlsx"), "{path}");
    }

    #[test]
    fn no_corta_parentesis_que_son_parte_del_nombre() {
        let index = FolderIndex::build(&[fixture("parentesis")]);
        let path = resolved(&index, "EXCEL.EXE", "Prenomina (1).xlsx - Excel").unwrap();
        assert!(path.ends_with("Prenomina (1).xlsx"), "{path}");
    }

    #[test]
    fn acepta_el_nombre_sin_extension_en_programas_de_documentos() {
        let index = FolderIndex::build(&[fixture("sin-extension")]);
        assert!(resolved(&index, "EXCEL.EXE", "Prenomina_BS - Excel").is_some());
        // En otros programas no, para no confundir títulos cualquiera con archivos.
        assert!(resolved(&index, "WhatsApp.Root.exe", "Prenomina_BS").is_none());
    }

    #[test]
    fn si_el_nombre_se_repite_en_varios_clientes_no_adivina() {
        let index = FolderIndex::build(&[fixture("repetido")]);
        assert_eq!(
            resolved(&index, "EXCEL.EXE", "Prenomina.xlsx - Excel"),
            None
        );
    }

    #[test]
    fn si_el_nombre_se_repite_elige_el_ultimo_abierto_segun_los_recientes() {
        let root = fixture("recientes");
        let index = FolderIndex::build(std::slice::from_ref(&root));
        let renacido = root.join("RENACIDO/2026/12_Diciembre/Prenomina.xlsx");
        let path = resolved_with_recent(
            &index,
            "EXCEL.EXE",
            "Prenomina.xlsx - Excel",
            &[("Prenomina.xlsx", renacido, 100)],
        )
        .unwrap();
        assert!(
            path.ends_with("RENACIDO/2026/12_Diciembre/Prenomina.xlsx"),
            "{path}"
        );

        // También con la extensión oculta y en el Explorador (carpetas repetidas).
        let planeta = root.join("PLANETA/2026/12_Diciembre/Prenomina.xlsx");
        let path = resolved_with_recent(
            &index,
            "EXCEL.EXE",
            "Prenomina - Excel",
            &[("Prenomina.xlsx", planeta, 100)],
        )
        .unwrap();
        assert!(
            path.ends_with("PLANETA/2026/12_Diciembre/Prenomina.xlsx"),
            "{path}"
        );
        let path = resolved_with_recent(
            &index,
            "explorer.exe",
            "12_Diciembre",
            &[("12_Diciembre", root.join("PLANETA/2026/12_Diciembre"), 100)],
        )
        .unwrap();
        assert!(path.ends_with("PLANETA/2026/12_Diciembre"), "{path}");
    }

    #[test]
    fn si_los_recientes_apuntan_a_otra_carpeta_no_adivina() {
        let index = FolderIndex::build(&[fixture("recientes-otro")]);
        assert_eq!(
            resolved_with_recent(
                &index,
                "EXCEL.EXE",
                "Prenomina.xlsx - Excel",
                &[(
                    "Prenomina.xlsx",
                    PathBuf::from(r"C:\Users\ana\Descargas\Prenomina.xlsx"),
                    100
                )],
            ),
            None
        );
    }

    #[test]
    fn el_mismo_archivo_por_la_unidad_o_por_la_ruta_de_red_coincide() {
        let paths = [
            PathBuf::from(r"Z:\Clientes\PLANETA\Prenomina.xlsx"),
            PathBuf::from(r"Z:\Clientes\RENACIDO\Prenomina.xlsx"),
        ];
        let by_network = PathBuf::from(r"\\TT-SERVER\Despacho\Clientes\RENACIDO\Prenomina.xlsx");
        assert_eq!(matching(&paths, &by_network), Some(&paths[1]));
        let by_drive = PathBuf::from(r"z:\clientes\planeta\PRENOMINA.xlsx");
        assert_eq!(matching(&paths, &by_drive), Some(&paths[0]));
        assert_eq!(
            matching(&paths, Path::new(r"C:\Clientes\BS\Prenomina.xlsx")),
            None
        );
    }

    #[test]
    fn sin_extension_gana_el_que_se_abrio_al_ultimo() {
        // Con "/": en Linux "\" no separa carpetas y `file_name()` devolvería la ruta entera.
        let paths = [
            PathBuf::from("Z:/Clientes/PLANETA/Prenomina.xlsx"),
            PathBuf::from("Z:/Clientes/RENACIDO/Prenomina.xls"),
        ];
        let recent = |name: &str| {
            let (target, secs) = match name {
                "Prenomina.xlsx" => (&paths[0], 100),
                "Prenomina.xls" => (&paths[1], 200),
                _ => return None,
            };
            Some((
                target.clone(),
                SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(secs),
            ))
        };
        assert_eq!(most_recent(&paths, recent), Some(paths[1].clone()));
    }

    /// Un acceso directo real, como los que crea Windows en los Recientes.
    #[cfg(windows)]
    #[test]
    fn lee_a_donde_apunta_un_acceso_directo() {
        use windows::Win32::System::Com::{
            CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
            IPersistFile,
        };
        use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
        use windows::core::{Interface, PCWSTR};

        use super::recent::shell::{link_target, wide};

        let dir = std::env::temp_dir().join(format!("tt-recientes-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let target = dir.join("Prenomina.xlsx");
        fs::write(&target, b"").unwrap();
        let lnk = dir.join("Prenomina.xlsx.lnk");
        // SAFETY: COM para este hilo; rutas terminadas en nulo que viven durante cada llamada.
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let link: IShellLinkW =
                CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).unwrap();
            link.SetPath(PCWSTR(wide(&target).as_ptr())).unwrap();
            let file: IPersistFile = link.cast().unwrap();
            file.Save(PCWSTR(wide(&lnk).as_ptr()), true).unwrap();
        }
        assert_eq!(link_target(&lnk), Some(target));
        assert_eq!(link_target(&dir.join("no-existe.lnk")), None);
    }

    #[test]
    fn un_libro_sin_guardar_no_tiene_ruta() {
        let index = FolderIndex::build(&[fixture("sin-guardar")]);
        assert_eq!(resolved(&index, "EXCEL.EXE", "Libro1 - Excel"), None);
    }

    #[test]
    fn en_el_explorador_resuelve_carpetas_unicas_y_rutas_completas() {
        let index = FolderIndex::build(&[fixture("explorador")]);
        let path = resolved(&index, "explorer.exe", "Papeles_Planeta").unwrap();
        assert!(path.ends_with("PLANETA/Papeles_Planeta"), "{path}");
        // "12_Diciembre" existe en cada cliente: no se adivina.
        assert_eq!(resolved(&index, "explorer.exe", "12_Diciembre"), None);
        assert_eq!(
            resolved(&index, "explorer.exe", r"Z:\Clientes\BS_ECOLOGICO"),
            Some("Z:/Clientes/BS_ECOLOGICO".into())
        );
    }

    #[test]
    fn sin_carpetas_no_hay_rutas() {
        let index = FolderIndex::build(&[PathBuf::from("no/existe/esta/carpeta")]);
        assert!(index.is_empty());
        assert_eq!(
            resolved(&index, "EXCEL.EXE", "Prenomina_BS.xlsx - Excel"),
            None
        );
    }

    #[test]
    fn convierte_urls_de_archivo_en_rutas() {
        assert_eq!(
            from_file_url("file:///Z:/Clientes/BS_ECOLOGICO/Recibos%20BS.pdf"),
            Some(r"Z:\Clientes\BS_ECOLOGICO\Recibos BS.pdf".into())
        );
        assert_eq!(
            from_file_url("file://TT-SERVER/Despacho/Clientes/x.pdf"),
            Some(r"\\TT-SERVER\Despacho\Clientes\x.pdf".into())
        );
        assert_eq!(
            from_file_url("file:///C:/N%C3%B3mina.pdf"),
            Some(r"C:\Nómina.pdf".into())
        );
        assert_eq!(from_file_url("https://www.sat.gob.mx/"), None);
    }
}
