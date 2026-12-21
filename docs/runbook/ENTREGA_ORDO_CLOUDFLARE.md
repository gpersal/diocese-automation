# Alarma editorial: Cloudflare entrega la semana a GitHub

**Ruta B activa desde el 16 de diciembre de 2026.** El Worker programa los tres turnos
de la alarma; GitHub lee el panel y envía el correo. Desplegar no ejecuta una prueba manual.
No usar a la vez la [ruta A](PILOTO_ALARMA_EDITORIAL.md) ni el piloto nativo. El respaldo del
video conserva su código, sus permisos y su horario. El Mac no participa en la rutina.

## Comprobar una orden

1. Identificar la fecha y la ejecución de «Crear fechas confirmadas», no la
   alarma ni el correo. No relanzar el trabajo ni reutilizar el ticket.
2. Comparar la hora de Bogotá con las métricas de ambos Workers. Éxito de
   ejecución no significa éxito HTTP ni alta. No publicar secretos, tickets,
   capturas de sesión ni datos de las fichas en logs.
3. Distinguir no_verificado (la orden no envió el alta), existente (sin
   modificación), guardado_no_confirmado (pudo enviarse) y creado_verificado
   (acuse y relectura). Si falta acuse o estado, tratar como incierto.
4. Leer de nuevo la fecha en el calendario y sus dos asociaciones. Comparar
   la cita literal, incluido espaciado y variante, y el nombre del santo o
   plantilla con lo aprobado. No deducir quién creó un registro por su presencia.
   Si existe, no crear de nuevo. Si difiere, revisión humana. Si falta, exigir
   nueva propuesta vigente y aprobación explícita, nunca reenvío automático.

## Qué sucede en una revisión

1. Un disparo autorizado inicia `diocesis-ordo-semanal` con identificador `ordo-AAAA-MM-DD`
   en el piloto manual o con sufijo de [turno](#turnos-y-entrega) en operación diaria.
   D es la fecha de Bogotá del disparo, no la primera fecha a verificar. En un disparo del
   16 de diciembre se revisan del 17 al 23. No se requiere completar archivos por semana.
2. [Worker](../../cloudflare/ordo-entrega/entrega.mjs): comprueba la autorización de la fecha,
   el receptor activo en GitHub, el historial y [los límites](../PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada).
   Saldo desconocido o inferior a 160 s: no abre navegador. Si hay una sesión activa
   (`browser_run_sesion_activa`), una espera de apertura (`browser_run_espera_apertura`)
   o ninguna apertura disponible (`browser_run_sin_aperturas`), volver a consultar solo
   `limits()` después de 5 s y, si persiste, 15 s más. Cada paso deja la causa sin IDs.
   No cerrar sesiones ajenas ni repetir una lectura. Si sigue bloqueado, no abrir navegador.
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
   hora para el sobre, tolerancia futura de cinco minutos), fechas exactas y unicidad del run por clave.
   Solo en respaldos diarios, las capturas expresamente reutilizadas pueden tener hasta tres
   horas de antigüedad y deben ser del mismo día de Bogotá. Se conserva su fecha de extracción.
   Un sobre inválido detiene el acceso al panel y al correo. Una fila no acreditada no
   invalida las demás. No consulta de nuevo el Ordo ni recibe un token de Cloudflare.
6. GitHub comprueba el acceso con un GET sin credenciales. Solo ante un fallo transitorio
   sin respuesta HTTP puede terminar ese trabajo y continuar en un segundo runner del mismo
   run. Se valida otra vez el mismo lote, no se repite el Ordo ni la preconsulta. No hay
   relevo ante un rechazo, desafío, respuesta HTTP o una vez iniciada la autenticación.
   Un único trabajo consulta ACI para todas las fechas reutilizando la descarga mensual
   y da prioridad al santo inequívoco del Ordo para el cotejo. Comparte una sesión
   de lectura del panel para catálogo, asignaciones y búsquedas dirigidas. No repite una búsqueda
   que ya hizo como control. Comprueba fecha y mes antes de reutilizar el calendario. Una ficha
   existente y un día efectivamente asignado son comprobaciones distintas. Con ambas fichas y
   datos válidos el estado puede ser `listo_para_armar`; **no crea días ni fichas**.
7. El resumen de Actions separa pendientes, ambigüedad, resultados parciales y fallos. Si
   se autoriza, un job aislado usa `alarma-correo` y Gmail solo para envío. Un aviso por
   corrida incluye las siete fechas, citas y santos esperados, estados, incidencias y enlace.
   Si falla la verificación de D+1, D+2 o D+3, el diagnóstico queda solo en GitHub.
   Sin pendientes también hay informe si se verificaron esas tres fechas.
   No vuelca fichas privadas ni IDs.
   Primero «Santo (Ordo)» si corresponde; después «Santo» con los otros nombres de ACI,
   sin duplicados conocidos. Un nombre sin cotejo no lleva un estado del panel inventado.
   Si el Ordo falla, los nombres públicos de ACI siguen visibles sin cambiar la selección.
   Si el acceso falla para toda la ventana, explicarlo una vez. El resultado de Gmail indica
   aceptación del mensaje, no éxito de la lectura ni entrega garantizada en la bandeja.
8. Con el ID devuelto, Cloudflare comprueba el estado de Actions hasta ocho veces en 40 min,
   sin navegador. El éxito técnico no implica que no haya pendientes editoriales, que se haya
   autorizado correo ni que el destinatario lo haya recibido. Si no se obtiene ID, la tarea
   falla sin volver a disparar. Conciliar por clave en GitHub antes de cualquier intervención.
   Si no arranca Actions, se cancela o falla Gmail, el mismo correo no puede garantizar el aviso.
   Los dos canales acordados son Gmail y GitHub. Si ni siquiera arranca Actions, comprobar
   la instancia en Cloudflare. No existe un tercer canal que detecte la caída de ambos.

## Turnos y entrega

El [cron de Cloudflare](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
usa UTC. Una sola expresión `30 11,12,13 * * *` cubre los tres turnos en Bogotá.
El disparo no garantiza la hora exacta de llegada: GitHub puede tener cola.

| Hora Colombia | Clave del día D | Acción |
| --- | --- | --- |
| 06:30 | `ordo-D-0630` | Revisar D+1 a D+7. Enviar si se verificaron D+1, D+2 y D+3, aun con pendientes editoriales. |
| 07:30 | `ordo-D-0730` | Si el primer turno no arrancó o falló de forma recuperable, completar la revisión y avisar. |
| 08:30 | `ordo-D-0830` | Última oportunidad si no hubo envío. Sin las tres fechas inmediatas no se envía correo; queda diagnóstico en GitHub. |

**Prioridad por cercanía, no por cantidad.** En todos los turnos y en el piloto manual,
debe constar la lectura de la cita del Ordo, del santoral aplicable y del panel
(catálogos y calendario) para D+1, D+2 y D+3. Un día revisado y aún sin crear o una
ficha ausente confirmada son resultados válidos. Una identidad dudosa no se da por
confirmada, pero tampoco equivale a no haber podido consultar la fuente. Si solo faltan
D+4 a D+7, se envía el informe en el primer turno válido y no se reintenta para
completar esas fechas. Si faltan datos técnicos de D+2, ni siquiera 6/7 habilitan el envío.
Se comprueba la cobertura en el lector y otra vez antes de Gmail. Nunca sustituir
evidencia ausente por un correo genérico ni repetir tras una aceptación o respuesta incierta.

- **Sin repeticiones por dudas editoriales.** Una fecha sin registro o una ficha por
  identificar se comunica en el primer correo. No es un fallo de transporte.
- **Antes de abrir Browser Run:** revisar los trabajos de la fecha. Una instancia en curso
  detiene el respaldo. La clave de turno y una reserva de diez minutos en un Durable Object
  evitan que dos disparos solapados inicien la lectura. Un historial incompleto o una
  entrega sin ID conciliable detiene el proceso. No repetir a ciegas.
- **Reutilización:** Cloudflare guarda solo filas públicas del Ordo, fecha y referencias
  de entrega por día en almacenamiento SQLite con borrado al llegar la medianoche de Bogotá.
  El historial del Workflow es independiente. Las siete fechas sanas no vuelven a abrir
  Browser Run, aun si falló el panel o el envío. Si falta una, se consulta solo esa.
  Se comprueba la cuota antes de abrir otra sesión. Un respaldo que sí necesita un nuevo
  informe vuelve a cotejar ACI y el panel en GitHub; no reutiliza credenciales de sesión.
- **Comprobante:** revisar los [pasos del trabajo de correo](https://docs.github.com/en/rest/actions/workflow-jobs),
  no solo el resultado general del run. Un envío aceptado por Gmail detiene los respaldos.
  No significa que alguien haya abierto el correo. Con un trabajo omitido o rechazo explícito
  se permite el siguiente turno. Si se perdió la respuesta de Gmail, comprobar la bandeja
  manualmente. No pedir permiso de lectura ni reenviar a ciegas. Mantener sincronizados los
  nombres de los pasos de correo y los controles de Cloudflare y Python al renombrarlos.
- **Canal principal:** Gmail lleva texto plano y una alternativa HTML sin scripts,
  formularios ni fotos privadas. Incluye recuentos, los siete días, celebración y color
  disponibles, fichas, asignaciones, fallos y enlace técnico. No hay aprobación por correo.
  Si falla Gmail, queda el resumen de GitHub. Si la plantilla excede el límite interno
  o no se puede generar, se conserva la alternativa de texto.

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

Este procedimiento es para pilotos **con el servicio diario en pausa**. No combinar
ambos modos en la misma fecha de Bogotá. La configuración versionada es de producción:
para el piloto quitar primero el horario y la habilitación diaria según el apartado siguiente.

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

## Activación y pausa

1. **Activación autorizada:** [wrangler.jsonc](../../cloudflare/ordo-entrega/wrangler.jsonc)
   contiene `ORDO_HABILITADO=diario` y un único cron `30 11,12,13 * * *`. Confirmar
   el token y el entorno de Gmail, retirar `ORDO_REVALIDAR` y configurar la variable
   del repositorio `ORDO_CORREO=diario`. Desplegar solo `diocesis-ordo-entrega`. Verificar
   el horario y ambas variables en los proveedores. No añadir cron en Actions.
2. **Pausa:** retirar `ORDO_CORREO` de GitHub, quitar `ORDO_HABILITADO` y dejar
   `"crons": []` en la configuración del Worker antes de desplegar la pausa. Confirmar
   que no hay horarios en Cloudflare. Un despliegue desde la configuración diaria volvería
   a programarlos. Revisar las instancias pendientes: retirar el cron no cancela una
   ejecución en curso. No cambiar el vídeo ni el prototipo nativo.

## Revalidación única el mismo día

Para probar expresamente un formato nuevo tras un piloto manual **exitoso** se admite
una única clave `ordo-AAAA-MM-DD-ensayo-ID`, donde ID corresponde al único run manual
original de ese día. Solo con autorización específica, receptor en main y sin cron:
usar esa misma clave como ID de instancia, `ORDO_HABILITADO` del Worker, `ORDO_REVALIDAR`
y `ORDO_CORREO` del repositorio. Asunto marcado [PRUEBA]. Retirar las tres habilitaciones
al finalizar, incluso si falla. No sirve para repetir un turno diario, ni se activa
automáticamente. La modalidad `-verificar-` siguiente sigue exigiendo fallo previo.

**Sustitución excepcional de un ensayo que no envió nada.** Solo si se autorizó de nuevo:
el original tuvo éxito y su único ensayo terminó en fallo con el trabajo `correo` omitido
(`skipped`). Usar la clave de ensayo con el ID del **ensayo fallido** en vez del original.
Cloudflare y GitHub comprueban el historial y el estado de ese trabajo independientemente.
Una respuesta incierta, otro intento, un tercer antecedente, un horario diario o una clave
no coincidente impiden esa sustitución. No hay encadenamiento ni repetición automática.

Esta sección es exclusiva del piloto manual con permiso fechado. No es el procedimiento
automático de recuperación diaria. No combinar ambas modalidades en la misma fecha.

Esta protección es del proyecto, no una cuota de GitHub o Cloudflare. Se incorporó en
[`268be88`](https://github.com/gpersal/diocese-automation/commit/268be88) y se acotó la
excepción en [`20f3bae`](https://github.com/gpersal/diocese-automation/commit/20f3bae).
Evita duplicar navegador, lectura y correo ante la repetición accidental de un encargo.
El Worker consulta el historial antes de abrir Browser Run y el receptor lo vuelve a
validar antes de leer el panel. No limita las pruebas locales ni volver a abrir una
[revisión privada](REVISION_PRIVADA.md). Un resultado editorial incompleto con trabajo
técnico exitoso no es un fallo habilitante.

Solo para una segunda prueba **expresamente autorizada** y tras conciliar el primer correo.
No es un reintento automático. Si cambió el día de Bogotá, no reutilizar la fecha anterior:
aplica el procedimiento ordinario para la nueva semana. Nunca modificar la protección del correo.

1. Confirmar el único run original de la fecha, terminado con conclusión `failure`, y la
   ausencia de otra revisión en curso. Comprobar que la corrección está en `main` y en el
   Worker, sin cron, con saldo suficiente. No usar «Re-run jobs».
2. Para D y el ID del run original, la clave exacta es `ordo-AAAA-MM-DD-verificar-ID`.
   Usarla como `ORDO_HABILITADO` en Cloudflare y `ORDO_REVALIDAR` en Actions. Si se autorizó
   el correo, fijar también `ORDO_CORREO` a esa misma clave. Ni la fecha sola ni `diario`
   autorizan el segundo mensaje. Disparar una única instancia con esa clave como ID.
3. Worker y receptor verifican historial y clave. Una revalidación existente, un primer run
   exitoso, historial incompleto, ID diferente, intento repetido o cambio de fecha impiden
   usar esa autorización. No sustituir una ejecución incierta por otra. Conciliar el resultado,
   retirar las tres variables temporales y anotar por separado correo y cotejo.

## Prueba aislada del panel

En «Dios Hoy - Panel dry-run (solo lectura)» usar `alarma_remota=false` y
`probe_real_panel=true`. `sample_date` es la primera de siete fechas (mañana por defecto).
El manifiesto se valida con el formulario ficticio; la sesión privada consulta únicamente
catálogos y asignaciones con el lector real. No se contrastan fuentes ni se preparan correos.
La ausencia de registro en el calendario no demuestra ausencia de fichas.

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
