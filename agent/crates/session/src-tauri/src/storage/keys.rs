//! Cifrado y descifrado del payload de cada evento con DPAPI de usuario (decisión 006).
//!
//! Solo el mismo usuario de Windows, en la misma máquina, puede descifrar: los demás usuarios
//! del servidor RDS no, aunque copien `agent.db`. Sin `CRYPTPROTECT_LOCAL_MACHINE`, a propósito.

use super::StorageError;

/// Cifra `data` para el usuario actual.
pub fn protect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
    imp::protect(data)
}

/// Descifra lo que cifró [`protect`] para este mismo usuario.
pub fn unprotect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
    imp::unprotect(data)
}

#[cfg(windows)]
mod imp {
    use windows::Win32::Foundation::{HLOCAL, LocalFree};
    use windows::Win32::Security::Cryptography::{
        CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
    };
    use windows::core::PCWSTR;

    use super::StorageError;

    pub fn protect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
        let input = blob(data);
        let mut output = blob(&[]);
        // SAFETY: `input` apunta a `data`, que vive durante la llamada; `output` lo llena
        // Windows y se libera en `take`.
        unsafe {
            CryptProtectData(
                &input,
                PCWSTR::null(),
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
            .map_err(crypto)?;
            Ok(take(output))
        }
    }

    pub fn unprotect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
        let input = blob(data);
        let mut output = blob(&[]);
        // SAFETY: igual que en `protect`.
        unsafe {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
            .map_err(crypto)?;
            Ok(take(output))
        }
    }

    fn crypto(e: windows::core::Error) -> StorageError {
        StorageError::Crypto(e.to_string())
    }

    fn blob(data: &[u8]) -> CRYPT_INTEGER_BLOB {
        CRYPT_INTEGER_BLOB {
            cbData: data.len() as u32,
            pbData: data.as_ptr().cast_mut(),
        }
    }

    /// Copia el resultado de DPAPI y libera su memoria.
    ///
    /// # Safety
    /// `blob` debe venir de `CryptProtectData` o `CryptUnprotectData`.
    unsafe fn take(blob: CRYPT_INTEGER_BLOB) -> Vec<u8> {
        if blob.pbData.is_null() {
            return Vec::new();
        }
        unsafe {
            let bytes = std::slice::from_raw_parts(blob.pbData, blob.cbData as usize).to_vec();
            LocalFree(Some(HLOCAL(blob.pbData.cast())));
            bytes
        }
    }
}

/// Fuera de Windows no hay DPAPI: los bytes quedan iguales. Solo sirve para desarrollar y
/// probar en Linux; el agente se instala únicamente en Windows.
#[cfg(not(windows))]
mod imp {
    use super::StorageError;

    pub fn protect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
        Ok(data.to_vec())
    }

    pub fn unprotect(data: &[u8]) -> Result<Vec<u8>, StorageError> {
        Ok(data.to_vec())
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn cifrar_y_descifrar_devuelve_lo_mismo_y_no_deja_el_texto_a_la_vista() {
        let plain = br#"{"window_title":"Prenomina_BS.xlsx - Excel"}"#;
        let secret = protect(plain).unwrap();
        assert_ne!(secret.as_slice(), plain.as_slice());
        let needle = b"Prenomina_BS";
        assert!(!secret.windows(needle.len()).any(|w| w == needle));
        assert_eq!(unprotect(&secret).unwrap(), plain);
    }
}
