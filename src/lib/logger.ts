const REDACTED_KEYS = [
  "password",
  "secret",
  "token",
  "jwt",
  "authorization",
  "cookie",
  "privatekey",
  "service_role",
  "apikey",
  "cgpa",
  "studentname",
];

function sanitizeValue(key: string, val: unknown): unknown {
  const lower = key.toLowerCase();
  if (REDACTED_KEYS.some((k) => lower.includes(k))) {
    return "[REDACTED]";
  }
  if (val instanceof Error) {
    return { name: val.name, message: val.message };
  }
  if (Array.isArray(val)) {
    return val.slice(0, 20).map((item) => sanitizeValue(key, item));
  }
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = sanitizeValue(k, v);
    }
    return out;
  }
  return val;
}

function emit(
  level: "info" | "warn" | "error",
  event: string,
  meta: Record<string, unknown> = {}
) {
  const sanitized = sanitizeValue("root", meta) as Record<string, unknown>;
  const entry = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: "fileok",
    event,
    ...sanitized,
  });

  if (level === "error") {
    console.error(entry);
  } else if (level === "warn") {
    console.warn(entry);
  } else {
    console.info(entry);
  }
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) =>
    emit("info", event, meta),
  warn: (event: string, meta?: Record<string, unknown>) =>
    emit("warn", event, meta),
  error: (event: string, meta?: Record<string, unknown>) =>
    emit("error", event, meta),
};
