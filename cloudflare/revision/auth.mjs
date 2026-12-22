import { base64url, jwtVerify, SignJWT } from "jose";

const encoder = new TextEncoder();
const bytes = value => encoder.encode(value);
const session = "__Host-revision";
const challenge = "__Host-github";
const loginTTL = 300, sessionTTL = 1800;
const random = () => base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
const cookie = (name, value, age) =>
  name + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + age;

function read(request, name) {
  const found = (request.headers.get("cookie") || "").split(";")
    .map(v => v.trim()).filter(v => v.startsWith(name + "="));
  return found.length === 1 ? found[0].slice(name.length + 1) : "";
}

export function editor(env) {
  const id = env.REVISION_GITHUB_ID;
  const email = env.REVISION_EDITOR?.trim().toLowerCase();
  if (!/^[1-9]\d{0,19}$/.test(id) || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email || "")) return null;
  return { id: "github:" + id, email };
}

function signingKey(env) {
  if (!/^[a-f0-9]{64}$/.test(env.REVISION_SESSION_KEY) ||
      env.REVISION_SESSION_KEY === env.REVISION_DELIVERY_KEY) throw Error("Clave no configurada");
  return bytes(env.REVISION_SESSION_KEY);
}

function sign(env, audience, payload, ttl) {
  return new SignJWT(payload).setProtectedHeader({alg:"HS256"}).setIssuer(env.REVISION_ORIGIN)
    .setAudience(audience).setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000) + ttl)
    .sign(signingKey(env));
}

async function verify(request, env, name) {
  const token = read(request, name);
  if (!token || token.length > 2048) return null;
  const {payload} = await jwtVerify(token, signingKey(env), {
    algorithms:["HS256"], issuer:env.REVISION_ORIGIN, audience:name, requiredClaims:["iat","exp"],
  });
  return payload;
}

export async function currentEditor(request, env) {
  const profile = editor(env);
  const claims = await verify(request, env, session);
  if (!profile || claims?.sub !== profile.id) return null;
  return claims.binding === await recipientKey(profile.id, profile.email) ? profile : null;
}

export function logout(response) {
  for (const name of [challenge, session]) response.headers.append("Set-Cookie", cookie(name, "", 0));
  return response;
}

// Ignore paste padding, but never repair an identifier with spaces inside it.
function credential(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return /\s/.test(trimmed) ? "" : trimmed;
}

export function configured(env) {
  return Boolean(editor(env) && credential(env.GITHUB_CLIENT_ID) && credential(env.GITHUB_CLIENT_SECRET) &&
    /^[a-f0-9]{64}$/.test(env.REVISION_SESSION_KEY) && env.REVISION_SESSION_KEY !== env.REVISION_DELIVERY_KEY);
}

export async function startLogin(env, run, response) {
  const state = random(), verifier = random();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: credential(env.GITHUB_CLIENT_ID), redirect_uri:env.REVISION_ORIGIN + "/auth/callback",
    state, code_challenge_method:"S256",
    code_challenge:base64url.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(verifier)))),
  });
  const flow = await sign(env, challenge, { state, verifier, run }, loginTTL);
  response.headers.set("Location", url.href);
  response.headers.append("Set-Cookie", cookie(challenge, flow, loginTTL));
  return response;
}

async function github(url, options) {
  const result = await fetch(url, {
    ...options, redirect:"manual", signal:AbortSignal.timeout(8000),
    headers:{"User-Agent":"DiosHoy-Revision/1.0", Accept:"application/json", ...options.headers},
  });
  if (!result.ok) throw Error("GitHub no disponible");
  return result.json();
}

export async function finishLogin(request, env, response, diagnostic = {}) {
  const params = new URL(request.url).searchParams;
  diagnostic.stage = "inicio";
  const flow = await verify(request, env, challenge);
  if (flow) diagnostic.run = flow.run;
  const code = params.get("code");
  if (params.has("error")) diagnostic.stage = "cancelado";
  if (!flow || params.has("error") || params.getAll("state").length !== 1 ||
      params.get("state") !== flow.state || params.getAll("code").length !== 1 ||
      !code || code.length > 512) return null;

  diagnostic.stage = "github";
  const grant = await github("https://github.com/login/oauth/access_token", {
    method:"POST", body:new URLSearchParams({
      client_id:credential(env.GITHUB_CLIENT_ID), client_secret:credential(env.GITHUB_CLIENT_SECRET),
      code, code_verifier:flow.verifier, redirect_uri:env.REVISION_ORIGIN + "/auth/callback",
    }),
  });
  // A dedicated OAuth App needs no repository, email or organization permissions.
  if (!grant.access_token || grant.scope) {
    diagnostic.stage = grant.error === "bad_verification_code" ? "codigo" : "aplicacion";
    return null;
  }
  const user = await github("https://api.github.com/user", {
    headers:{Authorization:"Bearer " + grant.access_token},
  });
  const profile = editor(env);
  if (!Number.isSafeInteger(user.id) || "github:" + user.id !== profile.id) {
    diagnostic.stage = "cuenta";
    return null;
  }
  diagnostic.stage = "sesion";
  const token = await sign(env, session, {
    sub:profile.id, binding:await recipientKey(profile.id, profile.email),
  }, sessionTTL);
  response.headers.append("Set-Cookie", cookie(challenge, "", 0));
  response.headers.append("Set-Cookie", cookie(session, token, sessionTTL));
  response.headers.set("Location", "/?revision=" + flow.run);
  return response;
}

// The delivery key cannot open a session. Sign the destination, time and exact bytes.
export async function validDelivery(request, env, body) {
  const { pathname, search } = new URL(request.url);
  const stamp = request.headers.get("X-Revision-Time");
  const signature = request.headers.get("X-Revision-Signature");
  if (search || !/^\d{10}$/.test(stamp) || Math.abs(Date.now()/1000 - Number(stamp)) > 120 ||
      !/^[a-f0-9]{64}$/.test(signature) || !/^[a-f0-9]{64}$/.test(env.REVISION_DELIVERY_KEY) ||
      env.REVISION_DELIVERY_KEY === env.REVISION_SESSION_KEY) return false;
  const key = await crypto.subtle.importKey("raw", bytes(env.REVISION_DELIVERY_KEY),
    { name:"HMAC", hash:"SHA-256" }, false, ["verify"]);
  const prefix = bytes(stamp + "\n" + env.REVISION_ORIGIN + pathname + "\n");
  const input = new Uint8Array(prefix.length + body.byteLength);
  input.set(prefix);
  input.set(new Uint8Array(body), prefix.length);
  const mac = Uint8Array.from(signature.match(/../g), v => parseInt(v, 16));
  return crypto.subtle.verify("HMAC", key, mac, input);
}

export async function recipientKey(run, email) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(run + ":" + email)));
  return Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
}
