use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use flate2::{read::ZlibDecoder, write::ZlibEncoder, Compression};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use wasm_bindgen::prelude::*;

/// Returns the Rust WebAssembly engine version banner.
#[wasm_bindgen]
pub fn engine_version() -> String {
    "ummah-sync-wasm v1.0.0 (Rust AES-256-GCM + Zlib + Urdu/Arabic Search)".to_string()
}

fn derive_room_key(room_id: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(b"ummah-sync-e2ee-v2::");
    hasher.update(room_id.as_bytes());
    let digest = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&digest[..32]);
    key
}

/// Encrypts UTF-8 plaintext with AES-256-GCM using a fresh 96-bit CSPRNG nonce.
/// Returns Base64(12-byte nonce || ciphertext+tag).
#[wasm_bindgen]
pub fn encrypt_message(room_id: &str, plaintext: &str) -> Result<String, JsValue> {
    let key = derive_room_key(room_id);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| JsValue::from_str(&format!("Cipher init failed: {e}")))?;

    let mut nonce_bytes = [0u8; 12];
    getrandom::getrandom(&mut nonce_bytes)
        .map_err(|e| JsValue::from_str(&format!("CSPRNG failed: {e}")))?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| JsValue::from_str(&format!("Encrypt failed: {e}")))?;

    let mut packed = Vec::with_capacity(12 + ciphertext.len());
    packed.extend_from_slice(&nonce_bytes);
    packed.extend_from_slice(&ciphertext);
    Ok(B64.encode(packed))
}

/// Decrypts a Base64(nonce || ciphertext+tag) payload produced by `encrypt_message`.
#[wasm_bindgen]
pub fn decrypt_message(room_id: &str, packed_b64: &str) -> Result<String, JsValue> {
    let packed = B64
        .decode(packed_b64)
        .map_err(|e| JsValue::from_str(&format!("Base64 decode failed: {e}")))?;
    if packed.len() < 13 {
        return Err(JsValue::from_str("Ciphertext payload too short"));
    }

    let (nonce_bytes, ct) = packed.split_at(12);
    let key = derive_room_key(room_id);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| JsValue::from_str(&format!("Cipher init failed: {e}")))?;

    let plaintext = cipher
        .decrypt(Nonce::from_slice(nonce_bytes), ct)
        .map_err(|_| JsValue::from_str("Decryption authentication failed"))?;

    String::from_utf8(plaintext)
        .map_err(|e| JsValue::from_str(&format!("UTF-8 decode failed: {e}")))
}

/// Generates a deterministic 60-digit Safety Number (12 groups of 5 digits).
#[wasm_bindgen]
pub fn generate_safety_number(ordered_ids: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"safety::");
    hasher.update(ordered_ids.as_bytes());
    let digest = hasher.finalize();

    let mut groups = Vec::with_capacity(12);
    for i in 0..12 {
        let a = digest[(i * 2) % digest.len()] as u32;
        let b = digest[(i * 2 + 1) % digest.len()] as u32;
        let c = digest[(i * 2 + 2) % digest.len()] as u32;
        let num = ((a << 16) | (b << 8) | c) % 100_000;
        groups.push(format!("{num:05}"));
    }
    groups.join(" ")
}

/// Hyper-fast Arabic, Urdu (Nastaliq), and Latin text normalization for full-text search.
/// Strips Arabic/Urdu tashkeel diacritics and unifies Alef/Yeh/Kaf variants.
#[wasm_bindgen]
pub fn normalize_search_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        // Skip Arabic/Urdu diacritical marks (Harakaat / Tashkeel)
        if ('\u{064B}'..='\u{065F}').contains(&ch) || ch == '\u{0670}' || ch == '\u{0640}' {
            continue;
        }
        let mapped = match ch {
            'أ' | 'إ' | 'آ' | 'ٱ' => 'ا',
            'ي' | 'ى' | 'ئ' | 'ے' => 'ی',
            'ك' => 'ک',
            'ة' | 'ۂ' => 'ہ',
            _ => ch,
        };
        for lc in mapped.to_lowercase() {
            out.push(lc);
        }
    }
    out
}

/// Compresses UTF-8 payload (e.g. backup JSON or text) with Zlib and encodes as Base64.
#[wasm_bindgen]
pub fn compress_text(input: &str) -> String {
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
    let _ = encoder.write_all(input.as_bytes());
    let compressed = encoder.finish().unwrap_or_else(|_| input.as_bytes().to_vec());
    B64.encode(compressed)
}

/// Decompresses Base64 Zlib payload back to UTF-8.
#[wasm_bindgen]
pub fn decompress_text(encoded: &str) -> Result<String, JsValue> {
    let bytes = B64
        .decode(encoded)
        .map_err(|e| JsValue::from_str(&format!("Base64 decode failed: {e}")))?;
    let mut decoder = ZlibDecoder::new(&bytes[..]);
    let mut out = String::new();
    decoder
        .read_to_string(&mut out)
        .map_err(|e| JsValue::from_str(&format!("Decompress failed: {e}")))?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_aes_256_gcm_roundtrip() {
        let room = "room_saad_ummah";
        let secret = "As-salamu alaykum! السلام علیکم — End-to-End Encrypted.";
        let encrypted = encrypt_message(room, secret).expect("encryption should succeed");
        assert_ne!(encrypted, secret);
        let decrypted = decrypt_message(room, &encrypted).expect("decryption should succeed");
        assert_eq!(decrypted, secret);
    }

    #[test]
    fn test_safety_number_60_digits() {
        let sn = generate_safety_number("alice@ummah-sync.space::bob@ummah-sync.space");
        let digits: String = sn.chars().filter(|c| c.is_ascii_digit()).collect();
        assert_eq!(digits.len(), 60);
        assert_eq!(sn.split(' ').count(), 12);
    }

    #[test]
    fn test_arabic_urdu_normalization() {
        let norm = normalize_search_text("السَّلَامُ عَلَيْكُمْ — Hello");
        assert!(norm.contains("hello"));
        assert!(!norm.contains('\u{064E}')); // Fatha stripped
    }

    #[test]
    fn test_zlib_compression_roundtrip() {
        let payload = "Ummah Sync encrypted backup payload. ".repeat(50);
        let compressed = compress_text(&payload);
        assert!(compressed.len() < payload.len());
        let restored = decompress_text(&compressed).expect("decompress should succeed");
        assert_eq!(restored, payload);
    }
}
