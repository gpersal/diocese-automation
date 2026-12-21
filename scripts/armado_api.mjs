import { createHmac } from "node:crypto";

export async function control(endpoint, fields, env = process.env) {
  const { REVISION_WRITE_KEY: key, REVISION_ORIGIN: origin, GITHUB_RUN_ID: run } = env;
  if (!["tomar", "resultado", "repaso"].includes(endpoint) ||
      !/^[a-f0-9]{64}$/.test(key) || !/^[1-9]\d+$/.test(run) ||
      origin !== "https://diocesis-revision-prueba.gabrielperdomosalazar.workers.dev" ||
      env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_RUN_ATTEMPT !== "1" ||
      env.GITHUB_REPOSITORY !== "gpersal/diocese-automation" ||
      env.GITHUB_ACTOR_ID !== env.ORDO_ACTOR_ID || !/^\d+$/.test(env.GITHUB_ACTOR_ID) ||
      env.RUNNER_ENVIRONMENT !== "github-hosted") throw Error("origen");
  const target = origin + "/api/" + endpoint;
  const body = JSON.stringify({ ...fields, run });
  const time = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", key).update(time + "\n" + target + "\n" + body).digest("hex");
  const response = await fetch(target, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json", "X-Revision-Time": time, "X-Revision-Signature": signature },
    body,
  });
  if (response.status !== 200) throw Error("orden_no_confirmada");
  return response.json();
}
