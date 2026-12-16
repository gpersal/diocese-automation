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
  if (new URL(request.url).pathname === "/api/semana") {
    return payload.sub === "" && env.REVISION_CLIENT_ID && payload.common_name === env.REVISION_CLIENT_ID
      ? "entrega" : null;
  }
  const allowed = (env.REVISION_EDITORES || "").toLowerCase().split(",").map(s => s.trim());
  if (!payload.sub || !payload.email || !allowed.includes(payload.email.toLowerCase())) return null;
  return payload.sub;
}
