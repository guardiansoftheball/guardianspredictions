// Guardians ID (Estable) auth API. The browser talks to Estable directly; the
// resulting access token is then exchanged for a predict token by the backend.
const ESTABLE_API_URL =
  (typeof window !== "undefined" && window.__ENV__ && window.__ENV__.ESTABLE_API_URL) ||
  "https://api.estable.dev";

const DEVICE_ID_KEY = "estableDeviceId";

const deviceId = () => {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
};

// Error carrying Estable's error_code (e.g. ERR_INVALID_CREDENTIALS).
export class EstableError extends Error {
  constructor(code, message, body) {
    super(message || code);
    this.code = code;
    this.body = body;
  }
}

async function post(path, body, { withDevice = false } = {}) {
  let res;
  try {
    res = await fetch(ESTABLE_API_URL + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(withDevice ? { "x-device-id": deviceId() } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new EstableError("NETWORK_ERROR");
  }

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (res.ok) return data;
  if (res.status === 429) throw new EstableError("TOO_MANY_REQUEST", null, data);
  if (data && typeof data === "object" && data.errors) throw new EstableError("VALIDATION_ERROR", null, data);
  throw new EstableError(data?.error_code || "UNKNOWN_ERROR", data?.message, data);
}

export const estableAuth = {
  // Returns { accessToken } or { twoFa: { sessionToken, expiresAt } }.
  async login(email, password) {
    const data = await post("/api/auth/login", { email, password, client_type: "Web" }, { withDevice: true });
    if (data?.["2fa"]) {
      const { session_token, expires_in } = data["2fa"];
      // Treat the step as expired at half its lifetime, like the mobile app.
      return { twoFa: { sessionToken: session_token, expiresAt: Date.now() + (expires_in * 1000) / 2 } };
    }
    return { accessToken: data?.token?.access_token };
  },

  async login2fa(email, sessionToken, code) {
    const data = await post("/api/auth/2fa-login", {
      "2fa_type": "AuthenticatorApp",
      client_type: "Web",
      email,
      "2fa_session_token": sessionToken,
      totp_code: code,
    });
    return { accessToken: data?.token?.access_token };
  },

  register: (email, password, firstName, lastName) =>
    post("/api/auth/register", { email, password, first_name: firstName, last_name: lastName }),

  confirmEmail: (email, code) => post("/api/auth/confirm-email", { email, code }),

  resendConfirmation: (email) => post("/api/auth/resend-confirmation-email", { email }),
};

// Maps an Estable error to an i18n key under auth.errors.
export const estableErrorKey = (err) => {
  const known = [
    "ERR_INVALID_CREDENTIALS",
    "ERR_INVALID_RECAPTCHA",
    "ERR_USER_TEMPORARILY_LOCKED",
    "ERR_USER_TEMPORARY_BLOCKED",
    "ERR_USER_LOCKED",
    "ERR_INVALID_ROLE",
    "ERR_EMAIL_NOT_CONFIRMED",
    "ERR_USER_CREATION_FAILED",
    "TOO_MANY_REQUEST",
    "NETWORK_ERROR",
    "VALIDATION_ERROR",
  ];
  if (err?.body?.recaptcha_required) return "auth.errors.RECAPTCHA_REQUIRED";
  return `auth.errors.${known.includes(err?.code) ? err.code : "UNKNOWN_ERROR"}`;
};

export const establePasswordReset = {
  requestCode: (email) => post("/api/auth/forgot-password", { email }),
  validateCode: (email, code) => post("/api/auth/reset-password-validation", { email, code }),
  reset: (email, code, newPassword) =>
    post("/api/auth/reset-password", { email, code, new_password: newPassword }),
};

// Estable password rules: 8–50 chars, upper, lower, number and special char.
export const isValidEstablePassword = (pw) =>
  pw.length >= 8 && pw.length <= 50 &&
  /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9\s]/.test(pw);

export const isValidEstableName = (name) => /^[\p{L} ]{3,20}$/u.test(name.trim());
