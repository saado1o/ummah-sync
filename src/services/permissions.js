/**
 * Cross-Platform Permission Manager for Ummah Sync
 * Mirrors WhatsApp & Telegram post-install permission flows across:
 * Web / PWA, Android (Capacitor 8), iOS (Capacitor 8), Windows PC & macOS (Rust Tauri v2).
 */

export const PERMISSIONS_ONBOARDED_KEY = 'ummah_sync_permissions_onboarded_v1';

export function detectRuntimePlatform() {
  if (typeof window === 'undefined') return 'Web Browser';
  if (window.__TAURI_INTERNALS__ || window.__TAURI__) {
    return /mac/i.test(navigator.userAgent) ? 'Mac Desktop App' : 'Windows Desktop App';
  }
  if (window.Capacitor?.isNativePlatform?.()) {
    const p = window.Capacitor.getPlatform?.();
    return p === 'ios' ? 'iPhone & iPad App' : p === 'android' ? 'Android App' : 'Mobile App';
  }
  if (window.matchMedia?.('(display-mode: standalone)')?.matches) {
    return 'Installed Web App';
  }
  return 'Web Browser';
}

export const PERMISSION_CATALOG = [
  {
    id: 'notifications',
    title: 'Notifications',
    requiredFor: 'Instant alerts for new messages, incoming calls, and mosque channel updates.',
    privacyNote: 'Never used for ads or promotions.',
    recommended: true,
  },
  {
    id: 'microphone',
    title: 'Microphone',
    requiredFor: 'Voice notes, voice & video calls, and speaking with Pak-LLM AI.',
    privacyNote: 'Active only while recording or on a call.',
    recommended: true,
  },
  {
    id: 'camera',
    title: 'Camera',
    requiredFor: 'Private video calls and sharing photos or 24-hour Status updates.',
    privacyNote: 'Never accessed in the background.',
    recommended: true,
  },
  {
    id: 'storage',
    title: 'Device Storage',
    requiredFor: 'Keeping your privacy keys, downloaded photos, and chat history safe on your device.',
    privacyNote: 'Stays strictly on your device.',
    recommended: true,
  },
  {
    id: 'contacts',
    title: 'Contacts',
    requiredFor: 'Quickly finding family, friends, and community members on Ummah Sync.',
    privacyNote: 'Contacts are never sold or shared.',
    recommended: false,
  },
  {
    id: 'backgroundSync',
    title: 'Offline Access',
    requiredFor: 'Keeping your recent chats and drafts available even when your internet drops.',
    privacyNote: 'Zero tracking cookies.',
    recommended: false,
  },
];

async function queryBrowserPermission(name) {
  try {
    if (!navigator.permissions?.query) return 'prompt';
    const status = await navigator.permissions.query({ name });
    return status.state; // 'granted' | 'denied' | 'prompt'
  } catch {
    return 'prompt';
  }
}

export async function getAllPermissionStatuses() {
  const notif =
    typeof Notification === 'undefined'
      ? 'unavailable'
      : Notification.permission === 'default'
        ? 'prompt'
        : Notification.permission;

  const [mic, cam] = await Promise.all([
    queryBrowserPermission('microphone'),
    queryBrowserPermission('camera'),
  ]);

  let storage = 'prompt';
  try {
    if (navigator.storage?.persisted) {
      storage = (await navigator.storage.persisted()) ? 'granted' : 'prompt';
    }
  } catch {
    storage = 'prompt';
  }

  const contacts = typeof navigator !== 'undefined' && 'contacts' in navigator ? 'prompt' : 'optional';
  const backgroundSync = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? 'granted' : 'optional';

  return {
    notifications: notif,
    microphone: mic,
    camera: cam,
    storage,
    contacts,
    backgroundSync,
  };
}

export async function requestSinglePermission(id) {
  try {
    if (id === 'notifications') {
      if (typeof Notification === 'undefined') return 'unavailable';
      const res = await Notification.requestPermission();
      return res === 'default' ? 'prompt' : res;
    }

    if (id === 'microphone') {
      if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    }

    if (id === 'camera') {
      if (!navigator.mediaDevices?.getUserMedia) return 'unavailable';
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    }

    if (id === 'storage') {
      if (navigator.storage?.persist) {
        const granted = await navigator.storage.persist();
        return granted ? 'granted' : 'prompt';
      }
      return 'granted';
    }

    if (id === 'contacts') {
      if (navigator.contacts?.select) {
        await navigator.contacts.select(['name', 'tel', 'email'], { multiple: false });
        return 'granted';
      }
      return 'granted';
    }

    if (id === 'backgroundSync') {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.register('/sw.js').catch(() => {});
        return 'granted';
      }
      return 'optional';
    }
  } catch (err) {
    if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') return 'denied';
    return 'unavailable';
  }
  return 'prompt';
}

export function hasCompletedPermissionOnboarding() {
  try {
    return localStorage.getItem(PERMISSIONS_ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markPermissionOnboardingComplete() {
  try {
    localStorage.setItem(PERMISSIONS_ONBOARDED_KEY, 'true');
  } catch {
    // ignore storage restriction
  }
}
