// Google 登入閘門。只接受 config 裡允許的帳號。用戶端密鑰不能放進這個網站。
import { ALLOWED_EMAILS, GOOGLE_CLIENT_ID } from './config.js';

const SESSION_KEY = 'zhulian_google_credential';
const CERTS_KEY = 'zhulian_google_certs';
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

let gisPromise = null;

function readSession(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // 無痕模式可能擋下 sessionStorage。這次登入仍然有效。
  }
}

function bytesToJson(bytes) {
  return JSON.parse(new TextDecoder().decode(bytes));
}

function base64UrlToBytes(value) {
  const text = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = text + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function claimsProblem(payload, { clientId, allowedEmails, now = Date.now() } = {}) {
  if (!clientId) return '還沒有設定 Google Client ID';
  if (!payload || typeof payload !== 'object') return '登入資料無效';
  const issuer = payload.iss;
  if (issuer !== 'https://accounts.google.com' && issuer !== 'accounts.google.com') return '登入來源不正確';
  const audience = payload.aud;
  const audienceOk = audience === clientId || (Array.isArray(audience) && audience.includes(clientId));
  if (!audienceOk) return '登入對象不正確';
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return '登入已過期，請再登入一次';
  if (payload.email_verified !== true) return '這個 Google 帳號尚未驗證信箱';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const allowed = (allowedEmails || []).map((item) => String(item).trim().toLowerCase()).filter(Boolean);
  if (!email || !allowed.includes(email)) return '這個 Google 帳號不能進入';
  return '';
}

async function googleCerts(force) {
  if (!force) {
    const cached = readSession(CERTS_KEY);
    if (cached) {
      try {
        const keys = JSON.parse(cached).keys;
        if (Array.isArray(keys) && keys.length) return keys;
      } catch {
        // 快取壞了就重抓。
      }
    }
  }
  const response = await fetch(CERTS_URL);
  if (!response.ok) throw new Error('certs');
  const body = await response.json();
  writeSession(CERTS_KEY, JSON.stringify(body));
  return body.keys || [];
}

async function verifySignature(headerPart, payloadPart, signaturePart, kid) {
  const data = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const signature = base64UrlToBytes(signaturePart);
  for (const force of [false, true]) {
    const keys = await googleCerts(force);
    const jwk = keys.find((key) => key.kid === kid && key.kty === 'RSA');
    if (!jwk) continue;
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256' },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    return crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, signature, data);
  }
  return false;
}

export async function verifyGoogleCredential(jwt) {
  const parts = String(jwt || '').split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return { ok: false, message: '登入資料無效' };
  }
  let header;
  let payload;
  try {
    header = bytesToJson(base64UrlToBytes(parts[0]));
    payload = bytesToJson(base64UrlToBytes(parts[1]));
  } catch {
    return { ok: false, message: '登入資料無效' };
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) {
    return { ok: false, message: '登入資料無效' };
  }
  let signed = false;
  try {
    signed = await verifySignature(parts[0], parts[1], parts[2], header.kid);
  } catch {
    return { ok: false, message: '無法確認 Google 登入，請稍後再試。' };
  }
  if (!signed) return { ok: false, message: '登入資料無效' };
  const problem = claimsProblem(payload, {
    clientId: GOOGLE_CLIENT_ID,
    allowedEmails: ALLOWED_EMAILS,
  });
  if (problem) return { ok: false, message: problem };
  return { ok: true, email: String(payload.email).trim().toLowerCase() };
}

function loadGis() {
  if (globalThis.google?.accounts?.id) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisPromise = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(script);
  });
  return gisPromise;
}

export async function mountGoogleSignIn({ parent, onSuccess, onError }) {
  if (!parent) return;
  if (!GOOGLE_CLIENT_ID) {
    onError('還沒有設定 Google Client ID。請在 js/config.js 填上後重新整理。');
    return;
  }

  let finished = false;
  const accept = async (jwt, quiet) => {
    if (finished) return true;
    const result = await verifyGoogleCredential(jwt);
    if (!result.ok) {
      writeSession(SESSION_KEY, null);
      if (!quiet) onError(result.message);
      return false;
    }
    finished = true;
    writeSession(SESSION_KEY, jwt);
    onSuccess(result.email);
    return true;
  };

  const saved = readSession(SESSION_KEY);
  if (saved && await accept(saved, true)) return;

  try {
    await loadGis();
  } catch {
    onError('Google 登入沒有載入。請連上網路後重新整理。');
    return;
  }

  const googleId = globalThis.google.accounts.id;
  googleId.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: (response) => {
      accept(response?.credential, false);
    },
    auto_select: true,
    cancel_on_tap_outside: false,
    itp_support: true,
  });
  const width = Math.max(240, Math.min(320, parent.clientWidth || 280));
  googleId.renderButton(parent, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    text: 'signin_with',
    shape: 'rectangular',
    width,
    locale: 'zh-TW',
  });
  googleId.prompt();
}
