//! Backend falso para las pruebas: atiende peticiones en orden y responde lo que se le pida.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::thread;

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
