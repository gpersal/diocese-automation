# Alarma editorial: Cloudflare entrega la semana a GitHub

**Ruta B elegida el 15 de diciembre de 2026.** Implementación para validación. El despliegue
del programa no activa una consulta, no habilita el correo y no prueba el acceso al panel.
No usar a la vez la [ruta A](PILOTO_ALARMA_EDITORIAL.md) ni el piloto nativo. El respaldo del
video conserva su código, sus permisos y su horario. El Mac no participa en la rutina.

## Qué sucede en una revisión

1. Un disparo autorizado inicia `diocesis-ordo-semanal` con identificador `ordo-AAAA-MM-DD`.
   D es la fecha de Bogotá del disparo, no la primera fecha a verificar. En un disparo del
   16 de diciembre se revisan del 17 al 23. No se requiere completar archivos por semana.
2. [Worker](../../cloudflare/ordo-entrega/entrega.mjs): comprueba la autorización de la fecha,
   el receptor activo en GitHub, el historial y [los límites](../PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada).
   Saldo desconocido o inferior a 160 s, otra sesión o espera de adquisición: no abre navegador.
   Se remiten siete estados técnicos si el receptor está disponible. Un fallo de autorización,
   receptor inactivo o historial no fiable detiene el proceso antes de consultar el Ordo.
3. En caso favorable, el [lector](../../scripts/alarma_ordo_lector.mjs) usa una sola llamada
   `BROWSER.script` para la semana. Comprueba temporada y encabezados al volver al listado;
   si han cambiado, vuelve a abrirlo. Una incidencia transitoria admite un segundo intento
   por fecha dentro de la sesión, no una nueva sesión. No se insiste ante un desafío o rechazo.
   Solicita cierre explícito cuando hay identificador, también si la respuesta no se puede leer.
   El cierre no confirmado no autoriza una repetición. No confundir `x-browser-ms-used`,
   tiempo de pared, cuota estabilizada y CPU por paso.
4. El resultado del paso se conserva en el Workflow. Un solo POST de
   [workflow_dispatch](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event)
   a `main` lleva `clave` y `lote`. El formato `ordo.entrega.v1` incluye base, generación, intentos,
   métricas y siete filas públicas ordenadas (fecha, edición, vigencia, fuente, celebración,
   encabezados para semana y color, cita y variante, o `sin_verificar` y causa). Sin texto
   bíblico completo, sesión, secretos ni datos administrativos. Máximo interno de 60.000 bytes.
   No copiar el lote a comentarios del PR, registros públicos o artefactos.
5. [Receptor](../../.github/workflows/diocesis-alarma-entrega.yml): solo GitHub alojado, evento
   y repositorio previstos, `main`, actor permitido y primer intento. Valida antigüedad (una
   hora, tolerancia futura de cinco minutos), fechas exactas y unicidad del run por clave.
   Un sobre inválido detiene el acceso al panel y al correo. Una fila no acreditada no
   invalida las demás. No consulta de nuevo el Ordo ni recibe un token de Cloudflare.
6. GitHub resuelve el santo por el Ordo y usa ACI cuando corresponde, reutilizando el listado
   mensual. Si falla el Ordo, los candidatos de ACI solo son provisionales. Comparte una sesión
   de lectura del panel para catálogo, asignaciones y búsquedas dirigidas. No repite una búsqueda
   que ya hizo como control. Comprueba fecha y mes antes de reutilizar el calendario. Una ficha
   existente y un día efectivamente asignado son comprobaciones distintas. Con ambas fichas y
   datos válidos el estado puede ser `listo_para_armar`; **no crea días ni fichas**.
7. El resumen de Actions separa pendientes, ambigüedad, resultados parciales y fallos. Si
   se autoriza, un job aislado usa `alarma-correo` y Gmail solo para envío. Un aviso por
   corrida incluye las siete fechas, citas y santos esperados, estados, incidencias y enlace.
   Si la revisión falla tras validarse el lote, intenta notificar el informe parcial o un
   diagnóstico genérico. Sin pendientes también hay informe. No vuelca fichas privadas ni IDs.
8. Con el ID devuelto, Cloudflare comprueba el estado de Actions hasta ocho veces en 40 min,
   sin navegador. El éxito técnico no implica que no haya pendientes editoriales, que se haya
   autorizado correo ni que el destinatario lo haya recibido. Si no se obtiene ID, la tarea
   falla sin volver a disparar. Conciliar por clave en GitHub antes de cualquier intervención.
   Si no arranca Actions, se cancela o falla Gmail, el mismo correo no puede garantizar el aviso.
   Pendiente antes de declarar servicio vigilado: alerta independiente por ausencia de ejecución.

## Preparación por única vez

**Compatibilidad de Cloudflare.** Con fecha de compatibilidad anterior al 22 de diciembre
de 2026, conservar [`fetch_redirect_error`](https://developers.cloudflare.com/workers/configuration/compatibility-flags/).
Sin esa opción, `redirect: "error"` puede fallar antes de salir la solicitud a GitHub, aun
cuando Node y el empaquetado local pasen. No cambiar a seguimiento automático de redirecciones.
El 15 de diciembre se comprobó que solo falló el paso previo y que había cero entregas y
cero aperturas antes de reiniciar la misma instancia. No reiniciar una instancia que ya
pudo consultar el Ordo, disparar Actions o enviar correo sin conciliar antes los resultados.

1. Revisar y autorizar la incorporación del [PR 1](https://github.com/gpersal/diocese-automation/pull/1)
   a `main`. Verificar que el [receptor figure en Actions](https://github.com/gpersal/diocese-automation/actions/workflows/diocesis-alarma-entrega.yml).
   [GitHub exige que exista en la rama predeterminada](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch).
   No habilitar la ruta antigua para suplirlo.
2. En [GitHub, tokens de acceso limitado](https://github.com/settings/personal-access-tokens/new),
   elegir duración y responsable de renovación. Solo `gpersal/diocese-automation`, **Actions:
   Read and write**, más lectura de metadatos implícita. El alcance no se limita a un workflow;
   no usar el token personal de la CLI, el del video ni permisos de edición de contenido.
3. En [Cloudflare](https://dash.cloudflare.com/) → Workers & Pages → `diocesis-ordo-entrega` →
   Settings → Variables and Secrets, agregar **Secret** `GITHUB_DISPATCH_TOKEN`. El valor
   se introduce directamente allí, nunca en chats, variables de build ni en GitHub. No hace
   falta vincular Builds ni cambiar la raíz del Worker experimental.
4. En [GitHub, variables de Actions](https://github.com/gpersal/diocese-automation/settings/variables/actions),
   crear `ORDO_ACTOR_ID` con el ID numérico del dueño del token (`257298351` si lo expide
   `gpersal`). El control verifica la cuenta, no distingue el token de otros medios de esa
   misma cuenta. Conservar `DIOCESIS_USERNAME` y `DIOCESIS_PASSWORD` en GitHub; comprobar
   `DIOCESIS_AUTHOR_NAME` para las propuestas de armado, sin adivinarlo.
5. Para el envío se reutiliza el entorno protegido `alarma-correo` (solo `main`), con variable
   `ALARMA_GMAIL_CLIENT_ID` y secretos `ALARMA_GMAIL_CLIENT_SECRET`, `ALARMA_GMAIL_REFRESH_TOKEN`,
   `ALARMA_EMAIL_FROM` y `ALARMA_EMAIL_TO`. No moverlos a Cloudflare. No mostrar valores.

## Prueba única, únicamente con autorización

1. Confirmar la fecha civil D de Bogotá, el destinatario piloto y si se permite **un** envío.
   Para no enviar, dejar ausente `ORDO_CORREO`; para un envío autorizado, asignar en las
   **variables del repositorio** `ORDO_CORREO=AAAA-MM-DD` (D, no D+1). No es un secreto.
2. Tras autorizar Browser Run y comprobar cuota, en el nuevo Worker añadir la variable de
   ejecución `ORDO_HABILITADO=AAAA-MM-DD` para D, sin cron. Una fecha caducada no habilita mañana.
   No iniciar una prueba sin el receptor activo, los permisos y el control de actor.
3. Ejecutar una sola vez, desde la raíz del repositorio, sustituyendo la fecha de la instancia:

```sh
npx wrangler workflows trigger diocesis-ordo-semanal --id ordo-AAAA-MM-DD --config cloudflare/ordo-entrega/wrangler.jsonc
```

4. Revisar la instancia en Cloudflare y el run de igual clave en Actions. Anotar hora, número
   de sesiones, tiempo, cierre y saldo estabilizado, citas/7, semana, celebración, color,
   cobertura del panel, pendientes por fecha y aceptación/recepción del correo si fue autorizado.
   No publicar capturas del panel ni valores de secretos. Quitar ambas variables de prueba.
   No usar «Re-run jobs» ni repetir el envío si no se conoce el desenlace.
5. **Solo tras aceptación y autorización específica** fijar una hora de Bogotá, convertir a UTC
   (+5 h, cuidando el cambio de día) y configurar un solo cron en
   [wrangler.jsonc](../../cloudflare/ordo-entrega/wrangler.jsonc). Para el modo diario,
   `ORDO_HABILITADO=diario` en Cloudflare y, por separado, `ORDO_CORREO=diario` en GitHub.
   Guardar las variables de ejecución en la configuración de despliegue o preservarlas al
   publicar. Volver a verificar permisos. No añadir cron en Actions.
6. Para pausar: desactivar el cron, retirar ambas autorizaciones, revisar instancias pendientes
   y revocar el token dedicado si ya no se usará. No desconectar el video ni eliminar el
   prototipo nativo. Una instancia ya disparada no se cancela retirando el cron.

## Evidencia sin gasto de navegador remoto

El 15 de diciembre se reprodujo sin red la muestra pública del 16 al 22 de diciembre:
5.668 bytes en el lote, siete citas, semanas III y IV de Adviento, morado y once candidatos.
Se simuló el panel no disponible y un único transporte de correo: ningún faltante inventado.
No es una nueva lectura en vivo ni un ensayo de extremo a extremo. La suite cubre además
recepción parcial, identidad del emisor, repetición, cambio de año, cierre fallido, caducidad,
cuota, cuerpo inválido, navegación de solo lectura y bloqueo de correo.

```sh
python3 -m unittest discover -s tests
node --test tests/*.test.mjs
npx wrangler deploy --dry-run --config cloudflare/ordo-entrega/wrangler.jsonc
```
