import { createRemoteJWKSet, jwtVerify } from "jose";

const keys = new Map();

export async function authorize(request, env, localKeys) {
  const issuer = env.ACCESS_ISSUER;
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!jwt || !env.ACCESS_AUD || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return null;
  if (!keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer)));
  const { payload } = await jwtVerify(jwt, localKeys || keys.get(issuer), {
    issuer, audience: env.ACCESS_AUD, algorithms: ["RS256"], requiredClaims: ["exp", "sub"],
  });
  if (["/api/semana", "/api/destinatario"].includes(new URL(request.url).pathname)) {
    return payload.sub === "" && env.REVISION_CLIENT_ID && payload.common_name === env.REVISION_CLIENT_ID
      ? "entrega" : null;
  }
  if (!payload.sub || !payload.email) return null;
  const email = payload.email.toLowerCase();
  return editors(env).includes(email) ? { id: payload.sub, email } : null;
}

export function editors(env) {
  return (env.REVISION_EDITORES || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
}

export async function recipientKey(run, email) {
  const data = new TextEncoder().encode(run + ":" + email);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}
