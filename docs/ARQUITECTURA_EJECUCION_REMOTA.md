# Arquitectura de ejecución remota de «Dios Hoy»

**Decisión del 14 de diciembre de 2026:** el flujo diario y sus pruebas de aceptación deben funcionar con el Mac completamente apagado. Se excluyen `launchd`, runners personales, sesiones o cookies personales, archivos en un equipo local y cargas de datos por corrida. No se cambia el video, no se instala un horario y no se inicia ninguna prueba, despliegue ni envío de correo como parte de esta evaluación.

## Video

**Verificado en el código:** el Worker de respaldo (documentado en el espacio de Planeación) revisa en ventanas escalonadas el historial de Actions y, en verificaciones posteriores, el RSS de YouTube y el video publicado. Puede pedir a GitHub una ejecución mediante `workflow_dispatch`, lo mismo que iniciar el workflow manualmente. El [workflow del video](../.github/workflows/diocesis-schedule.yml) mantiene sus propios horarios y ejecuta Python con Selenium en un runner alojado por GitHub. El Worker no entra al panel ni publica directamente. `dispatch_accepted` confirma que GitHub recibió la solicitud, no cuándo arrancó ni si publicó. La revisión confirma el diseño del repositorio, no el estado del despliegue ni su puntualidad real.

| Alternativa | Qué cambia | Recomendación |
| --- | --- | --- |
| GitHub publica; Cloudflare verifica y respalda | Conserva la ejecución actual y sus dos mecanismos de arranque. | **Mantener ahora:** ya es remoto y no obliga a tocar una publicación que funciona. Separar cualquier cambio del video de la alarma. |
| Cloudflare pasa a ser el reloj principal; Actions publica | El disparo por API deja de depender del horario de GitHub, pero la cola, el runner y la publicación siguen dependiendo de Actions. | Evaluar solo si hay evidencia de que los horarios del video fallan de manera recurrente. Medir hora prevista, disparo, inicio, fin y publicación real; evitar ejecuciones simultáneas y mantener disparo manual y plan de reversión. |
| Cloudflare también publica | Se elimina la dependencia operativa de Actions, no la necesidad de un repositorio. Python/Selenium no se mueve sin cambios a un Worker: se necesita un contenedor compatible o adaptar el flujo a un navegador administrado. | No priorizar. Exige validar acceso al panel, publicación idempotente, verificación pública, secretos y recuperación en el nuevo entorno. |

[GitHub documenta que su evento `schedule` puede atrasarse e incluso perder trabajos bajo carga](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) permite iniciar el Worker con horario, no garantizar que la publicación en un servicio externo termine a una hora exacta. [Cloudflare Containers](https://developers.cloudflare.com/containers/) y [Browser Run](https://developers.cloudflare.com/browser-run/limits/) son alternativas distintas del Worker liviano actual.

## Alarma Editorial

El [estudio de caso](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md) compara las rutas. En el híbrido A
(alternativa en reserva) GitHub pide las citas. En el híbrido B (implementado para prueba) Cloudflare
las entrega con el disparo de Actions. B modifica el sentido del permiso, no el responsable del
cotejo. No ejecutar ambas rutas para la misma revisión.

**Decisión vigente del 15 de diciembre:** [entrega B](runbook/ENTREGA_ORDO_CLOUDFLARE.md).
Cloudflare consulta D+1 a D+7 y entrega el lote en el mismo disparo de Actions. El santoral de
respaldo, el navegador del panel, las búsquedas, el cotejo, el resumen y el correo opcional se
ejecutan en GitHub. Conservar en reserva la rama `codex/alarma-cloudflare`, sin migrar el video ni habilitar
el flujo nativo. No combinar ambos flujos ni dispararse mutuamente. El historial de pruebas y la
propuesta sobre tiempos están en el [ToDo](TODO.md).

El [piloto integrado](https://github.com/gpersal/diocese-automation/actions/runs/49311923591) obtuvo las siete fechas con un productor en el Mac y validó el cotejo de catálogo y asignaciones en Actions. Esto permite reutilizar el cotejo, pero no cumple la regla operativa. Un cron distinto no arregla la adquisición: el acceso directo en el runner probado devolvió el desafío del Ordo antes de la primera fecha. Ser cliente de Cloudflare no concede acceso al sitio de un tercero ni implica que Browser Run pueda leerlo.

| Opción para las citas | Ventaja | Condición y límite |
| --- | --- | --- |
| Canal oficial del Ordo accesible para máquinas | Menor mantenimiento; GitHub consume la edición oficial sin navegador ni intervención rutinaria. | Verificar si existe un canal oficial consumible y permitido. No se ha acreditado. No contactar a la CEC u Ordo sin autorización. |
| Navegador o contenedor alojado | Reutiliza el productor o su lógica. Un trabajo remoto toma citas del Ordo, entrega el lote validado y Actions hace el cotejo. | Considerar Browser Run o un job administrado como Cloud Run, según compatibilidad y cuota. Validar acceso normal permitido, cobertura y coste. Si aparece un desafío o rechazo, detener la lectura: no intentar eludirlo ni rotar proveedores para sortearlo. |
| Calendario privado derivado del Ordo vigente | El cotejo diario no depende del estado de la web. El mismo archivo puede cubrir más de siete días y seguir disponible cuando falle una actualización. | Acreditar procedencia, permisos de uso, cobertura y vigencia. Un canal oficial puede actualizarlo automáticamente. Si solo existe una edición legítima disponible como documento, una incorporación inicial o anual excepcional requiere acuerdo explícito y proceso remoto de validación; no es autonomía plena para cambiar de edición y nunca equivale a una carga diaria. No publicar el libro ni el archivo en el repositorio público. |

**Secuencia recomendada:** conservar Actions para el cotejo e integrar la lectura directa ya probada en Browser Run. Actions calcula las fechas y envía una solicitud a Cloudflare; el navegador obtiene solo las referencias y metadatos necesarios del Ordo y devuelve los resultados estructurados al mismo job. No transferir las credenciales del panel al navegador del Ordo. No depender de una tabla persistente ni de un paso de descarga o carga. El [anuncio oficial de la CEC](https://www.cec.org.co/sistema-informativo/actualidad/episcopado-presenta-nueva-version-del-aplicativo-ordo-colombiano) documenta la aplicación, no una API pública para el calendario: no se encontró una interfaz oficial documentada para terceros. No se probó otro proveedor después de obtener las siete citas efectivas en Browser Run.

## Prueba Remota del Ordo

**14 de diciembre de 2026, Bogotá.** Dos comprobaciones mediante [scripts remotos de Browser Run](https://developers.cloudflare.com/browser-run/script/), sin desplegar un Worker. El navegador remoto obtuvo HTTP 200 y verificó el selector «Hoy» de la portada. Una segunda llamada ejecutó la lógica del extractor del piloto (revisión `879c9ef`) sobre el [calendario oficial](https://web-ordo-colombiano.cec.org.co/liturgico): **7/7 citas de Ordo 2027**, todas al primer intento, en aproximadamente 35 segundos de navegador. Las citas volvieron en la respuesta de la llamada, sin crear ni cargar un archivo intermedio de citas. El comando de diagnóstico se inició desde esta máquina, pero la navegación y extracción ocurrieron en Cloudflare. Esta prueba no valida todavía una llamada desde Actions, una corrida con el Mac apagado ni un horario.

| Fecha (diciembre de 2026) | Cita |
| --- | --- |
| 15 | `Mt 21,28-32` |
| 16 | `Lc 7,19-23` |
| 17 | `Mt 1,1-17` |
| 18 | `Mt 1,18-24` |
| 19 | `Lc 1,5-25` |
| 20 | `Lc 1,26-38` |
| 21 | `Lc 1,39-45` |

El 16 se recuperó `Lc 7,19-23` en «Lecturas del día»; `Lc 7,18b-23` queda registrado como discrepancia del resumen. No se enviaron los resultados al panel ni se activó correo. El éxito observado no garantiza la disponibilidad futura: si hay un nuevo rechazo, informar la etapa y las fechas afectadas sin declararlas faltantes ni eludir el bloqueo.

### Prueba de metadatos para el armado

Una nueva corrida remota del 14 de diciembre obtuvo los encabezados de cada fecha junto con sus citas (7/7 al primer intento; unos 27 segundos de navegador). El color y la celebración se observaron para las siete fechas. El listado de Adviento y el encabezado del detalle coincidieron. La semana es **explícita en tres fechas y derivable del calendario del mismo Ordo en las otras cuatro**:

| Diciembre de 2026 | Celebración observada | Semana de Adviento y evidencia | Color | Cita |
| --- | --- | --- | --- | --- |
| 15 | Feria | III, explícita | Morado | `Mt 21,28-32` |
| 16 | Feria | III, explícita | Morado | `Lc 7,19-23` |
| 17 | Feria privilegiada | III, por el domingo 13 | Morado | `Mt 1,1-17` |
| 18 | Feria privilegiada | III, por el domingo 13 | Morado | `Mt 1,18-24` |
| 19 | Feria privilegiada | III, por el domingo 13 | Morado | `Lc 1,5-25` |
| 20 | IV Domingo de Adviento | IV, explícita | Morado | `Lc 1,26-38` |
| 21 | Feria privilegiada | IV, por el domingo 20 | Morado | `Lc 1,39-45` |

Los encabezados de las ferias privilegiadas no traen número. Una consulta complementaria al listado oficial confirmó los domingos 13 y 20 como inicio de las semanas III y IV; el 13 también mostró `Morado o Rosado`, fuera de la ventana, como ejemplo real de alternativas. Conservar los colores de ese domingo como opciones y no heredarlos a las ferias. Para cada semana derivada, conservar la fecha y el encabezado del domingo usado como ancla y comprobar continuidad del tiempo y la edición. Si falta el ancla o hay conflicto, no inventar la semana: el cotejo de la cita puede seguir, pero no armar un título que dependa de ella. Esta evidencia cubre Adviento; no valida por sí sola las transiciones, las solemnidades ni la política de selección de colores alternativos. No se leyó ni escribió en el panel y no se envió correo en estas dos consultas.

**Prueba de aceptación:** disparar una corrida remota de Actions en `solo_resumen`, sin correo ni escritura en el panel, con el Mac apagado. Demostrar siete citas del Ordo para D+1 a D+7 en Bogotá, recibidas en la misma corrida con procedencia y edición por fecha, y cotejar el catálogo y las asignaciones reales. Si falla el canal directo, conservar los resultados parciales y marcar `sin_verificar`; solo evaluar un almacén alterno si hay justificación posterior. En otra prueba separada, verificar el horario y registrar hora prevista, real y resultado. El armado con fichas existentes es el [segundo hito de la fase 2](fases/FASE_2_ALARMA_EDITORIAL.md#hito-b-armado-con-fichas-existentes), no parte de este diagnóstico.
