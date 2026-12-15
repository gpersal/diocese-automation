const stages = new Set(["abrir_formulario", "esperar_formulario", "cargar_pagina", "llenar_usuario",
  "llenar_clave", "validar_formulario", "enviar_formulario", "esperar_sesion", "sesion_confirmada"]);
const signals = new Set(["desafio", "carga_tardia", "formulario_invalido", "post_no_permitido",
  "navegacion_no_permitida", "post_autorizado", "post_repetido_bloqueado", "post_incompatible",
  "post_tiempo_agotado", "post_sin_respuesta", "respuesta_entregada", "respuesta_no_entregada",
  "pagina_cerrada", "navegador_desconectado", "limite_local", "destino_autenticado",
  "redireccion_al_login", "redireccion_bloqueada"]);

// Only fixed diagnostic labels can enter Workflow history. Never log a browser error, URL or form value.
export function loginTrace() {
  const seen = new Set();
  let stage = "preparar_navegador";
  let formRequests = 0;
  function observe(event) {
    if (stages.has(event)) {
      if (event === "abrir_formulario") formRequests++;
      stage = event;
    }
    if (signals.has(event) || /^(?:formulario_|destino_)?http_[1-5]\d\d$/.test(event)) seen.add(event);
  }
  function snapshot(error) {
    const message = error?.message || "";
    let failure;
    if (error) {
      if (error.name === "TimeoutError" || /\bTimeout \d+ms exceeded/i.test(message)) failure = "tiempo_agotado";
      else if (/target .*closed|browser.*closed|session closed|connection closed|disconnected/i.test(message)) failure = "sesion_cerrada";
      else if (/cpu time|resource limit|exceeded.*limit/i.test(message)) failure = "limite_recursos";
      else if (/not (implemented|supported)|is not a function/i.test(message)) failure = "operacion_incompatible";
      else if (/ERR_(CONNECTION|TIMED_OUT|NAME_NOT_RESOLVED)|network error/i.test(message)) failure = "red";
      else if (/strict mode violation/i.test(message)) failure = "control_no_unico";
      else failure = "no_confirmado";
    }
    return { stage, formRequests, signals: [...seen], ...(failure ? { failure } : {}) };
  }
  return { observe, snapshot };
}

export function watchNavigation(page, observe) {
  page.on("response", response => {
    const req = response.request();
    if (!req.isNavigationRequest() || req.frame() !== page.mainFrame()) return;
    const url = new URL(response.url());
    if (url.origin !== "https://admin.diocesisdeneiva.org") return;
    if (/^\/(?:dashboard|espiritualidad)(?:\/|$)/.test(url.pathname)) {
      observe("destino_autenticado");
      observe("destino_http_" + response.status());
    } else if (url.pathname === "/auth/login" && req.redirectedFrom()) observe("redireccion_al_login");
  });
}
