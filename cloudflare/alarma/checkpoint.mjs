// The authenticated step must not be replayed if the platform stops the Worker.
const once = { retries: { limit: 0, delay: "1 second" }, timeout: "6 minutes" };

export async function checkpoint(step, name, source, read) {
  try {
    return await step.do(name, once, read);
  } catch (error) {
    const message = typeof error?.message === "string" ? error.message : "";
    const reason = /exceeded CPU time limit/i.test(message) ? "limite_cpu" : "paso_fallido";
    return { reason: source + "_" + reason };
  }
}
