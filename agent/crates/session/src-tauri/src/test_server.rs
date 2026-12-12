//! Backend falso para las pruebas: atiende peticiones en orden y responde lo que se le pida.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;

use uuid::Uuid;

/// Servidor de una sola petición: devuelve la petición recibida y responde `status` y `body`.
pub fn fake_backend(
    status: &'static str,
    body: &'static str,
) -> (String, thread::JoinHandle<String>) {
    let (url, handle) = fake_backend_seq(vec![(status, body)]);
    (url, thread::spawn(move || handle.join().unwrap().remove(0)))
}

/// Servidor que atiende una petición por cada respuesta de `responses`, en orden, y devuelve
/// las peticiones recibidas. Cierra la conexión tras cada respuesta.
pub fn fake_backend_seq(
    responses: Vec<(&'static str, &'static str)>,
) -> (String, thread::JoinHandle<Vec<String>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    let handle = thread::spawn(move || {
        responses
            .into_iter()
            .map(|(status, body)| {
                let (mut stream, _) = listener.accept().unwrap();
                let request = read_request(&mut stream);
                write!(
                    stream,
                    "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                )
                .unwrap();
                request
            })
            .collect()
    });
    (url, handle)
}

/// Qué pasa con cada lote que recibe [`flaky_backend`].
pub enum Reply {
    /// Lo guarda y contesta.
    Ok,
    /// Lo guarda, pero la conexión se corta antes de contestar.
    LostResponse,
    /// No llega al backend: contesta 200 la página de acceso de un wifi público.
    Portal,
    /// 503, sin guardar nada.
    Unavailable,
}

/// `POST /ingest/events` con una red inestable: atiende una petición por cada `reply` y, como el
/// backend de verdad, guarda cada `event_id` una sola vez. Devuelve los guardados, en orden. No hay
/// que esperar al hilo: si el agente deja de enviar antes de tiempo, la prueba falla sin colgarse.
pub fn flaky_backend(replies: Vec<Reply>) -> (String, Arc<Mutex<Vec<Uuid>>>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    let store = Arc::new(Mutex::new(Vec::new()));
    let shared = store.clone();
    thread::spawn(move || {
        for reply in replies {
            let (mut stream, _) = listener.accept().unwrap();
            let request = read_request(&mut stream);
            let body: serde_json::Value =
                serde_json::from_str(&request[request.find("\r\n\r\n").unwrap() + 4..]).unwrap();
            let ids: Vec<Uuid> = body["events"]
                .as_array()
                .unwrap()
                .iter()
                .map(|e| e["event_id"].as_str().unwrap().parse().unwrap())
                .collect();

            let mut stored = shared.lock().unwrap();
            let before = stored.len();
            if matches!(reply, Reply::Ok | Reply::LostResponse) {
                for id in &ids {
                    if !stored.contains(id) {
                        stored.push(*id);
                    }
                }
            }
            let accepted = stored.len() - before;
            drop(stored);
            let (status, body) = match reply {
                Reply::LostResponse => continue,
                Reply::Ok => (
                    "200 OK",
                    format!(
                        r#"{{"accepted":{accepted},"duplicates":{}}}"#,
                        ids.len() - accepted
                    ),
                ),
                Reply::Portal => ("200 OK", "<html>Acepta los términos</html>".to_string()),
                Reply::Unavailable => ("503 Service Unavailable", "{}".to_string()),
            };
            write!(
                stream,
                "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            )
            .unwrap();
        }
    });
    (url, store)
}

/// Encabezados y luego el cuerpo según Content-Length.
fn read_request(stream: &mut TcpStream) -> String {
    let mut request = Vec::new();
    let mut buf = [0u8; 1024];
    loop {
        let n = stream.read(&mut buf).unwrap();
        request.extend_from_slice(&buf[..n]);
        let text = String::from_utf8_lossy(&request);
        if let Some(end) = text.find("\r\n\r\n") {
            let length = text
                .lines()
                .find_map(|l| {
                    l.to_ascii_lowercase()
                        .strip_prefix("content-length:")
                        .map(|v| v.trim().parse::<usize>().unwrap())
                })
                .unwrap_or(0);
            if request.len() >= end + 4 + length {
                break;
            }
        }
    }
    String::from_utf8(request).unwrap()
}
