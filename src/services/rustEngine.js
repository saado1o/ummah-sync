/**
 * Rust WebAssembly Engine Bridge (crates/ummah-sync-wasm)
 * Dynamically loads compiled Rust WASM from /wasm/ummah_sync_wasm.js when built,
 * with seamless WebCrypto/JS fallback.
 */

import { registerRustWasm } from './crypto';

let wasmInstance = null;

export async function initRustWasm() {
  if (wasmInstance) return true;
  try {
    const manifestRes = await fetch(`${window.location.origin}/wasm/manifest.json`);
    if (!manifestRes.ok) throw new Error('WASM manifest missing');
    const manifest = await manifestRes.json();
    if (!manifest.built) throw new Error('WASM not compiled yet');

    const wasmModuleUrl = `${window.location.origin}/wasm/ummah_sync_wasm.js`;
    const mod = await import(/* @vite-ignore */ wasmModuleUrl);
    if (typeof mod.default === 'function') {
      await mod.default(`${window.location.origin}/wasm/ummah_sync_wasm_bg.wasm`);
    }
    wasmInstance = mod;
    registerRustWasm(mod);
    if (typeof window !== 'undefined') {
      window.__UMMAH_RUST_WASM__ = {
        active: true,
        version: typeof mod.engine_version === 'function' ? mod.engine_version() : '1.0.0',
      };
    }
    return true;
  } catch {
    if (typeof window !== 'undefined') {
      window.__UMMAH_RUST_WASM__ = { active: false, fallback: 'webcrypto-js' };
    }
    return false;
  }
}

export function searchMessagesFast(messages, query) {
  const q = (query || '').trim();
  if (!q) return messages;
  if (wasmInstance?.normalize_search_text) {
    const normQ = wasmInstance.normalize_search_text(q);
    return messages.filter((m) =>
      wasmInstance.normalize_search_text(`${m.text || ''} ${m.senderEmail || ''}`).includes(normQ)
    );
  }
  const lower = q.toLowerCase();
  return messages.filter((m) =>
    `${m.text || ''} ${m.senderEmail || ''}`.toLowerCase().includes(lower)
  );
}

export function compressPayloadFast(text) {
  if (wasmInstance?.compress_text) {
    return wasmInstance.compress_text(text);
  }
  return btoa(unescape(encodeURIComponent(text)));
}

export function decompressPayloadFast(encoded) {
  if (wasmInstance?.decompress_text) {
    return wasmInstance.decompress_text(encoded);
  }
  return decodeURIComponent(escape(atob(encoded)));
}
