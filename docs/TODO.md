# TODO (Dinámico) – Diocese Automation

Este archivo se actualiza a medida que avanzamos. Mantiene el estado real del trabajo.

## 2026-12-15: alarma en Cloudflare, sin dependencia de Actions ni del Mac

- [x] Decisión: GitHub guarda la rama `codex/alarma-cloudflare`. El [piloto](runbook/ALARMA_CLOUDFLARE.md) usa el Worker `diocesis-alarma` y el Workflow privado `diocesis-alarma-lectura`. Se conserva intacto el video. Sustituye el encargo anterior de dar a Actions un token para Browser Run.
- [x] Inicio manual sin insumos. Ante un error interno de arranque, se comprobó que no existía instancia antes de reintentar el mismo ID. Dos ejecuciones con el lector anterior obtuvieron el Ordo y recibieron 403 de ACI desde el navegador. La segunda aún usó la versión anterior; no atribuirle resultados de la nueva.
- [x] Versión con HTML de ACI, instancia `piloto-20261215-aci-html`, 11:23:26 a 11:23:58 de Bogotá. Ordo 2027: 7/7 citas, celebración, semana y color. ACI: 11 candidatos en 7/7 fechas. Tiempo de la etapa Ordo: 31,082 s; ACI: 0,124 s. No confundir con la medición de facturación ni con el presupuesto de la corrida completa.
- [x] Estado del informe: `incompleto`, motivo `panel_sin_credenciales`, 0/7 días del panel leídos. **Ninguna ficha fue declarada faltante.** Sin cron, URL pública, correos ni escrituras. 12 pruebas de la nueva ruta y 18 de los lectores compartidos pasaron.

| Diciembre de 2026 | Evangelio | Adviento, color morado | Candidatos ACI | Panel |
| --- | --- | --- | ---: | --- |
| 16 | Lc 7,19-23 | III, feria | 2 | Sin verificar |
| 17 | Mt 1,1-17 | III, feria privilegiada | 2 | Sin verificar |
| 18 | Mt 1,18-24 | III, feria privilegiada | 3 | Sin verificar |
| 19 | Lc 1,5-25 | III, feria privilegiada | 1 | Sin verificar |
| 20 | Lc 1,26-38 | IV, domingo | 1 | Sin verificar |
| 21 | Lc 1,39-45 | IV, feria privilegiada | 1 | Sin verificar |
| 22 | Lc 1,46-56 | IV, feria privilegiada | 1 | Sin verificar |

El 16 prevaleció la sección del Evangelio sobre el resumen `Lc 7,18b-23`. El 16 y el 20 la semana consta en el encabezado; las demás se derivan de los encabezados consecutivos desde el domingo del mismo Ordo.

- [x] Los dos secretos de ejecución del panel están configurados en el Worker. Workers Builds no es requisito del piloto.
- [x] La primera instancia con secretos (`piloto-20261215-panel-lectura`) obtuvo las siete citas y el santoral; se detuvo en `panel_login` a los 25,61 s de la etapa. No conservaba indicios suficientes para concluir que hubieran fallado las credenciales. Ningún día del panel fue verificado.
- [x] Prueba sin credenciales de la misma dirección pública en Browser Run: navegación normal 200, usuario, contraseña y botón visibles; en esa sesión, GET directo y GET con `route.fetch` devolvieron 404. Es evidencia sobre los GET, no una medición del POST anterior. Se separó el diagnóstico por pasos, se amplió la inactividad del navegador de 15 a 60 s, se conservó el envío dentro del navegador y se limitó a un POST de acceso. 22 pruebas de lectores y protección y 14 del Worker pasaron.
- [x] Única repetición autorizada con secretos: `piloto-20261215-diagnostico-acceso`, 11:49:29 a 11:51:15 (Bogotá). Las tres etapas tuvieron un intento. Ordo: 7/7, 38,383 s; ACI: 7/7, 11 candidatos y 0,105 s. El paso del panel empezó a las 11:50:08 y Cloudflare lo interrumpió tras 62,426 s de reloj con `Worker exceeded CPU time limit.`. No es una medición de segundos de CPU. La instancia produjo el informe incompleto con 0/7 fechas del panel acreditadas y ningún faltante deducido del fallo.
- [x] El paso no devolvió salida: no se puede afirmar si envió credenciales, si inició sesión o si alcanzó el inventario. Tampoco se puede atribuir retroactivamente este límite al primer fallo de login. El informe original usó `panel_paso_fallido`; se añadió clasificación segura de la excepción de CPU para corridas futuras. 22 pruebas de los lectores y 15 del Worker pasaron, incluida una reproducción simulada de la excepción; no se repitió el acceso real.
- [x] **Acceso aislado confirmado** con autorización específica. Instancia `piloto-20261215-solo-acceso`, 12:01:10 a 12:01:14 de Bogotá. Un paso, un intento: formulario 200, un envío autorizado y respuesta 200. La navegación intermedia registró un 404; no se usó ese destino como evidencia de acceso. La comprobación independiente de Dios Hoy en la sesión autenticada obtuvo 200, URL exacta y calendario visible sin formulario de acceso. La misma URL en una sesión anónima nueva redirigió al inicio de sesión y no mostró el calendario. Los secretos vigentes funcionaron. No se consultaron Ordo, santoral, catálogos, fichas ni asignaciones en este modo. 22 pruebas de lectores y 18 del Worker pasaron.
- [x] **Alternativa sin dividir la ejecución**, del 16 al 22 de diciembre de 2026, [modo manual por buscadores](runbook/ALARMA_CLOUDFLARE.md#semana-por-buscadores-sin-dividir-la-ejecución). Sin recorrer el inventario: un paso, con Ordo, santoral, acceso limitado a un envío, filtros por candidatos y lectura del calendario. Se diferencia una variante confirmada de una coincidencia posible, incluso si cambia el orden, título o apellido. Una consulta vacía no demuestra ausencia. Pruebas aisladas: 23 de lectores y 23 del Worker, todas correctas; incluidas búsqueda sensible a mayúsculas, alias, homónimos, duplicados y límites de cuota.
- [x] **Prueba real ejecutada; no supera la aceptación.** Instancia `piloto-20261215-buscadores`, Worker `f7b9dc2c-956b-4006-847c-a6b73be0307f`. El paso único «Semana por buscadores» duró de 12:21:37,121 a 12:23:00,406 de Bogotá (83,285 s de reloj). Un intento, sin reenvío. Cloudflare lo interrumpió: `Worker exceeded CPU time limit.`. El Workflow finalizó a las 12:23:05 con `incompleto / semana_limite_cpu`. No fue un diagnóstico de contraseña ni un rechazo por minutos de navegador. El paso no devolvió resultados intermedios: **0/7 fechas acreditadas en esta corrida**. No consta qué filtros llegaron a ejecutarse ni se confirma ninguna ausencia. No usar los datos del 14 como resultado del 15.
- [x] **Medición separada de Browser Run.** Las instancias de `cuota` solo leen contadores; no repiten la lectura semanal. Tras la propagación del despliegue, `piloto-20261215-cuota-verificada`: 416,449 s, sin sesiones activas. Al terminar el paso se vieron 450,025 s y una sesión activa. Tras el cierre y la actualización del contador, `piloto-20261215-cuota-verificacion`: 563,893 de 600 s, 0 sesiones activas. Diferencia de cuenta: 147,444 s, incluida la espera de cierre; quedan 36,107 s. No es una medición de CPU ni un coste de una semana completa exitosa. No repetir hoy. Sin cambios en el panel, correo, horario ni video.
- [ ] Antes de otra corrida, decidir cómo reducir el trabajo de Playwright en el Worker o preservar resultados parciales dentro de una sola instancia con pasos acotados. No se implementó la división. Validar continuidad de sesión sin exponer cookies o claves, medir consumo y verificar cobertura de ambos buscadores y las siete asignaciones. Mantener desactivados los horarios y el correo.
- [ ] Probar el arranque diario y su puntualidad solo con autorización de horario. El armado, la relectura, la notificación con campos verificados y la activación del correo tienen controles separados. No iniciar la generación de fichas (fase 3).

## 2026-12-14: antecedente de fase 2 en Actions y armado simulado

- [x] Recibido el nuevo encargo de Planeación: consulta del Ordo en Cloudflare Browser Run iniciada por Actions, sin Mac, tablas precargadas ni sesiones personales. El armado con fichas existentes se prueba solo en memoria. Ni la recepción ni el piloto anterior acreditan esta entrega.
- [x] Integrar en la rama del [PR #1](https://github.com/gpersal/diocese-automation/pull/1) la consulta directa desde Actions a Browser Run y el informe en el mismo job. Se usa una sola fecha base en Bogotá, incluso si durante la lectura cambia el día. El archivo temporal no lo aporta el operador. No hay Worker nuevo, fuente secundaria de citas ni cron.
- [x] Probar en memoria títulos, rango, colores alternativos, semanas explícitas y ancladas en domingo con continuidad de tiempo y edición, autor y reflexión. Revalidar antes de armar, conservar días existentes y comprobar concurrencia, reintento y lectura independiente de las asociaciones. El aviso simulado separa cada alta confirmada de un guardado incierto, un fallo técnico o un caso editorial. Se probaron también la revisión sin pendientes y los fallos parciales y totales.
- [ ] **Aceptación técnica remota pendiente.** [Corrida del 14 de diciembre en Actions](https://github.com/gpersal/diocese-automation/actions/runs/49388762373) sobre `0a18b38`, `solo_resumen`: `browser_run_no_configurado`, cero llamadas a la API y 0/7 citas. No fue un rechazo del Ordo. Faltan los dos secretos de Cloudflare del [procedimiento remoto](runbook/PILOTO_ALARMA_EDITORIAL.md). La variable de autor solo es necesaria para declarar un día listo. Repetir con los insumos automáticos en el mismo job; la prueba aislada de Planeación no completa este informe.

**Resultado real por fecha.** GET del panel HTTP 200 (707 ms), ambos secretos del panel presentes. Las siete lecturas del día se confirmaron al primer intento. Catálogo: 453 evangelios, dos sin cita (cobertura acreditada solo para Marcos y Mateo), y 400 santos. Sin referencias oficiales no se ejecutaron filtros dirigidos. No se acreditan ausencias de fichas, discrepancias oficiales ni días listos. No se guardó, publicó ni envió nada.

| Diciembre 2026 | [Ordo](https://web-ordo-colombiano.cec.org.co/liturgico) vía Browser Run | [ACI](https://www.aciprensa.com/santos/mes/12) de respaldo | «Dios Hoy» en el panel |
| --- | --- | --- | --- |
| 15 | Sin verificar | Santo coincide provisionalmente | Existe; un evangelio y un santo. Cotejo oficial pendiente. |
| 16 | Sin verificar | Santo coincide provisionalmente | Existe; un evangelio y un santo. Sin cotejo con «Lecturas del día». |
| 17 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 18 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 19 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 20 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 21 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |

**Pruebas.** La [CI del primer cambio](https://github.com/gpersal/diocese-automation/actions/runs/49388768985) pasó 155 pruebas Python y 18 Node. La corrida real terminó en verde con un informe `incomplete`. Se agregó después una prueba de regresión y un control al final del job: publicar primero las siete filas en el resumen de Actions y terminar con error si la adquisición remota no se acredita. Los pendientes editoriales por sí solos no son fallos de acceso.

## 2026-12-14: piloto anterior con productor en el Mac (no acredita autonomía remota)

- [x] **Aceptación técnica del piloto de fase 2 en `solo_resumen`.** [Corrida real del 14 a las 09:41 en Bogotá](https://github.com/gpersal/diocese-automation/actions/runs/49311923591) en `3c008f0`: 7/7 citas oficiales con metadatos de captura, 11 candidatos de ACI en siete fechas, GET del panel HTTP 200 en 420 ms, una sesión de lectura y siete estados del día comprobados al primer intento. Se observaron 453 evangelios y 400 santos. Se confirmaron 10 filtros de evangelios y 9 de santos, con controles positivos y sin errores de búsqueda. [CI del mismo código](https://github.com/gpersal/diocese-automation/actions/runs/49311830216): 120 pruebas de Python y 14 de Node, sin fallos ni omisiones. [PR #1 para revisar](https://github.com/gpersal/diocese-automation/pull/1).
- [ ] **Verificación editorial incompleta.** Dos fichas sin cita legible impiden acreditar unicidad para Lucas y Juan. Verificar la identidad relacionada con San Modesto y las varias coincidencias de Lc 1,26-38. Las opciones faltantes se listan aunque ya exista un santo válido. Ninguna de las cuatro asignaciones existentes difiere. El estado `incomplete` preserva estos límites; no equivale a siete días validados para publicación.
- [ ] **Producción no activada.** La prueba no habilita el horario, el correo, la escritura, la publicación ni la fusión a `main`. Acordar por separado equipo de ejecución, disparador tras la integración, responsable y permisos para avisos. No se modificó el video.

| Diciembre de 2026 | [Ordo 2027](https://web-ordo-colombiano.cec.org.co/liturgico) | [Candidatos de ACI](https://www.aciprensa.com/santos/mes/12) y catálogo | Resultado del día |
| --- | --- | --- | --- |
| 15 | Mt 21,28-32 | Santa María de la Rosa. Las dos fichas son únicas. | Ya asignado; ambos coinciden. |
| 16 | [Lc 7,19-23](https://web-ordo-colombiano.cec.org.co/lectura-dia), no el resumen Lc 7,18b-23 | Santa Adelaida presente. Falta la alternativa San Josep Manyanet y Vives. Evangelio presente sin unicidad acreditada. | Ya asignado; ambos coinciden. |
| 17 | Mt 1,1-17 | Evangelio y San Lázaro disponibles. Falta la alternativa Beata Matilde del Sagrado Corazón Téllez Robles. | Sin registro; listo para armar. |
| 18 | Mt 1,18-24 | Evangelio y Santa María de la O disponibles. San Modesto por cotejar. Falta Beata Julia Nemesia Valle. | Sin registro; pendiente editorial. |
| 19 | Lc 1,5-25 | Beato Urbano V disponible. Evangelio presente sin unicidad acreditada. | Sin registro; sin verificar la selección. |
| 20 | Lc 1,26-38 | Santo Domingo de Silos disponible. Varias fichas del evangelio. | Sin registro; pendiente editorial. |
| 21 | Lc 1,39-45 | San Pedro Canisio disponible. Evangelio presente sin unicidad acreditada. | Sin registro; sin verificar la selección. |

### Evidencia y diagnóstico del 14

- [x] El encargo de Planeación se recibió el 11; su recepción es independiente de la aceptación. [Procedimiento del piloto](runbook/PILOTO_ALARMA_EDITORIAL.md): el operador inicia `python3 scripts/alarma_lanzar.py --solo-resumen`; la consulta del Ordo, el envío y la revisión son automáticos. La ventana pasó del 14–20 al 15–21 por el cambio de día en Bogotá. No hay insumo manual, tabla privada, API interna, sustitución de evangelios ni resolución de desafíos. El acceso directo desde el runner sigue sin acreditarse.
- [x] [Primera corrida del 14](https://github.com/gpersal/diocese-automation/actions/runs/49302699518): 7/7 citas, 7/7 días leídos por separado, 453 evangelios, 400 santos y 19 consultas con control. Dos fichas sin cita legible impidieron certificar unicidad por libro para Lucas y Juan. No se infirieron citas a partir del título, cuerpo o texto histórico. El 17 se informó listo con un solo santo disponible, manteniendo la otra opción en el aviso.
- [x] [Incidencia de preparación](https://github.com/gpersal/diocese-automation/actions/runs/49304116704): se agotaron 4 minutos al instalar dependencias de Ubuntu antes de iniciar sesión. Se conservaron las siete citas y se reportó el panel sin verificar, no vacío. Se retiró la instalación de paquetes del sistema, se comprueba el arranque de Chromium y solo entonces se entregan los secretos al paso de lectura.
- [x] [Incidencia de acceso](https://github.com/gpersal/diocese-automation/actions/runs/49305252278): el navegador ya arrancó, pero se agotó la espera al abrir el formulario antes de enviar credenciales. Las dos etapas iniciaban sesión por separado. En `98b3abf` se comparte una sesión efímera, se separa la respuesta inicial del GET de la espera de los controles y se registran etapa e intentos reales. Máximo tres GET ante fallos transitorios y ningún reenvío de credenciales por parte de la alarma.
- [x] [Repetición con sesión única](https://github.com/gpersal/diocese-automation/actions/runs/49307116984): las siete citas y los once candidatos de ACI llegaron, pero se agotaron los tres GET. La alarma marcó el panel sin verificar para las siete fechas; la finalización del job no acredita acceso. El mismo formulario respondió HTTP 200 en el equipo del operador. En `3c008f0` se distingue el último paso alcanzado (DNS, conexión, TLS, espera de respuesta o HTTP) con un GET sin credenciales dentro del límite de tres. No se registran cabeceras, direcciones de red, contenido de la respuesta ni credenciales.
- [x] Pruebas con transporte simulado, incluso sin pendientes y con fallo total. La CI incluye cambio de mes y edición, datos incompletos, desafío en mitad de la lectura, paginación desconocida, aviso sin datos privados, duplicados, fichas alternativas, caída parcial de la sesión y asignaciones simuladas con HTML local.

## 2026-12-13: productor web y contraste en Actions

- [x] [Primera entrega automática](https://github.com/gpersal/diocese-automation/actions/runs/49165603966) del Ordo público desde el equipo del operador. El lector inicia el flujo y no admite citas ni fechas manuales. No requiere tabla anual ni transmite sesiones. El acceso directo del runner al Ordo no se considera habilitado.
- [x] El [listado de ACI](https://www.aciprensa.com/santos/mes/12?page=2) sí incluye a San Juan de la Cruz y San Nimattullah Kassab Al-Hardini el 14. El Ordo identifica a San Juan de la Cruz como memoria obligatoria. Se reconocen los títulos «doctor de la Iglesia», «presbítero y doctor de la Iglesia», «Fundadora» y «Viuda» sin eliminar calificativos arbitrarios. ACI es respaldo cuando la celebración verificada no indica santo y provisional si falta evidencia del Ordo.
- [x] [Segunda corrida](https://github.com/gpersal/diocese-automation/actions/runs/49166684040): 7/7 citas oficiales, 7/7 fechas del panel, 453 evangelios y 400 santos. Se corrigieron los falsos positivos del 14, 15 y 16. El filtro se valida con control positivo y respuesta para la consulta; ni una pantalla vacía ni una búsqueda aislada acreditan ausencia. [CI: 115 pruebas de Python y 9 de Node](https://github.com/gpersal/diocese-automation/actions/runs/49166624848).

| Diciembre | Ordo 2027 | Estado del panel al consultar |
| --- | --- | --- |
| 14 | Mt 21,23-27 | Ambas asignaciones coinciden. Santo del Ordo. |
| 15 | Mt 21,28-32 | Ambas coinciden. Santa María de la Rosa (ACI). |
| 16 | Lc 7,19-23 | Ambas coinciden. Santa Adelaida (ACI). Lecturas del día prevalece sobre el resumen Lc 7,18b-23. Unicidad de la ficha de Lucas no certificada. |
| 17 | Mt 1,1-17 | Sin día. Evangelio y un santo encontrados; faltaba otra opción de ACI. |
| 18 | Mt 1,18-24 | Sin día. Una identidad relacionada por resolver y una opción faltante. |
| 19 | Lc 1,5-25 | Sin día. Presencia sin unicidad del evangelio. |
| 20 | Lc 1,26-38 | Sin día. Varias coincidencias para el evangelio. |

## 2026-12-13: Ordo y cotejo de asignaciones en solo lectura

- [x] Extracción automática local del Ordo oficial: siete citas del 14 al 20. Para el 16, `Lc 7,19-23` en «Lecturas del día → Evangelio»; `Lc 7,18b-23` se conserva como referencia del resumen de la Misa. No se enviaron las citas locales al runner.
- [x] [Corrida real en Actions](https://github.com/gpersal/diocese-automation/actions/runs/49132278497): leyó el panel para las siete fechas. El día 14 tenía un evangelio y un santo; el santo no coincide con los dos candidatos de ACI y el evangelio no se pudo cotejar. Del 15 al 20 no existía el registro del día; eso no implica que falten las fichas.
- [x] ACI verificó las siete fechas. El catálogo mostró 453 evangelios (identidades no reconciliadas en parte del inventario) y 400 santos (cobertura verificada); varias búsquedas quedaron sin acreditar. [CI sin credenciales](https://github.com/gpersal/diocese-automation/actions/runs/49132268162) pasó. Sin correo, escrituras en el panel, publicación de contenido ni cambios a `main`.
- En esta prueba inicial Cloudflare detuvo el acceso del runner al Ordo antes de la primera fecha (0/7). No se ejecutó el respaldo secundario ni se sustituyeron citas. La entrega automática se acreditó después con el productor web.

### 2026-12-12: consulta pública sin canal directo

- [x] Automatizar el [respaldo público de Recemos hoy](fuentes/ORDO_TABLA_ANUAL.md#alternativas-públicas-automáticas). En [Actions](https://github.com/gpersal/diocese-automation/actions/runs/48995116378) se recibieron seis citas atribuidas al Ordo sin ingresar datos a mano. El 16 se dejó sin verificar por discrepancia: Lc 7,18b-23 en las indicaciones atribuidas al Ordo y Lc 7,19-23 en la lectura. El Ordo directo sigue bloqueado desde el runner. No sustituir por calendarios de otros países, un RSS sin cobertura anticipada ni citas históricas.
- [x] Registrar los fallos del panel por etapa y preservar evidencia parcial sin mover estados editoriales. ACI mantuvo siete fechas y doce candidatos. El 14 se leyeron ambas asignaciones; para el 15–19 el calendario indicó que el día no existía.
- [x] Diagnosticar [timeout del panel](https://github.com/gpersal/diocese-automation/actions/runs/48995357548) antes de abrir el formulario de acceso. Se añadió reintento acotado del GET inicial (no del envío de credenciales) y pruebas de 503 recuperable y 403 sin reintento.
- [x] En la [corrida posterior](https://github.com/gpersal/diocese-automation/actions/runs/48995915677) se verificó el estado de asignaciones de las siete fechas: un evangelio y un santo leídos para el 13 y el 14; ausencia del registro del día para el 15–19. Leer una asociación no prueba que su identidad coincida con las fuentes. El informe conserva las discrepancias y no escribe en el panel.
- En esta prueba seguía pendiente la discrepancia del 16, resuelta después con la vista del Evangelio del Ordo. El respaldo secundario no se presenta como acceso oficial ni activa publicaciones.

## 2026-12-12: entrega del Ordo y asignaciones

- [x] El exportador local del Ordo produjo y validó 7/7 citas del 13 al 19. El [piloto en Actions](https://github.com/gpersal/diocese-automation/actions/runs/48989789760) produjo las siete filas, pero Cloudflare bloqueó 7/7 antes de escoger fecha. No se intentó eludirlo ni se subieron las citas.
- [x] ACI verificó las siete fechas y devolvió 12 candidatos en el listado mensual original. La migración de marca a EWTN no impidió esta consulta, pero no valida su nuevo santoral ni las biografías.
- [x] Se corrigió el alcance del selector de asignaciones, la conservación de evidencia parcial y la duplicación de fechas tras fallos. El [diagnóstico aislado](https://github.com/gpersal/diocese-automation/actions/runs/48991324362) confirmó el 13: evangelio observado y santo asignado por el control de quitar, identidad no acreditada; el 14: una cita y un santo observados. En el piloto, del 15 al 19 no existía el día. Esto no prueba ausencia de fichas.
- [Canal de entrega del Ordo](fuentes/ORDO_TABLA_ANUAL.md#canal-de-entrega-para-actions): entonces se consideró configurar `ORDO_REFERENCIAS_URL`. El productor web posterior no requiere esa variable. No se escribió en el panel ni se enviaron correos.

## 2026-12-11: fase 2 operativa, alarma editorial

- [x] Recibir el encargo de Planeación. El PR #1 implementa la alarma, no el video ni la creación de fichas o días.
- [x] Sustituir el piloto de tres días e input manual por siete fechas móviles en Bogotá, adquisición directa del Ordo y catálogo y asignaciones separados. La corrida no envía correos, no escribe ni tiene horario.
- [x] Verificar el lector automático en local para el 12 al 18 de diciembre: el Ordo aportó siete citas (incluida la regla de Guadalupe) y ACI aportó 12 candidatos. Esta prueba no acredita el acceso desde GitHub.
- [x] La [CI inicial en Linux](https://github.com/gpersal/diocese-automation/actions/runs/48903853199) pasó 100 pruebas de Python y 6 de Node. El aviso se probó con transporte simulado, incluso sin pendientes y con fallos parciales.
- [x] Aceptación técnica acreditada el 14 de diciembre: siete citas automáticas y lectura real de catálogo y asignaciones en GitHub Actions, en modo solo resumen. Ver la entrada del 14.
- [x] Ejecutar el [piloto real en GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/48903876228) en `solo_resumen`, calculando el 12–18 de diciembre en Bogotá. El informe preservó las siete fechas. ACI verificó las siete (12 candidatos); el Ordo quedó 0/7 por desafío de Cloudflare antes de abrir las fechas, en un intento y sin eludirlo. Ambos secrets permitieron la lectura del panel: 453 evangelios observados con identidades no reconciliadas y 400 santos con cobertura de inventario verificada. No se declararon fichas faltantes ni días listos.

| Fecha (diciembre de 2026) | Ordo en Actions | Candidatos ACI | Día y asignaciones en el panel |
| --- | --- | --- | --- |
| 12 | Sin verificar | 1 | Sin verificar |
| 13 | Sin verificar | 1 | Sin verificar |
| 14 | Sin verificar | 2 | Sin verificar |
| 15 | Sin verificar | 1 | Registro del día ausente |
| 16 | Sin verificar | 2 | Registro del día ausente |
| 17 | Sin verificar | 2 | Registro del día ausente |
| 18 | Sin verificar | 3 | Registro del día ausente |

La ausencia del día no equivale a una ficha faltante. Para completar la prueba, hace falta un canal autorizado del Ordo para el runner (o un productor autorizado que entregue citas automáticamente) y acreditar las asignaciones y las búsquedas no concluyentes. La entrada temporal del piloto se retira de la rama del PR; no se cambia `main`. No se guardó ni publicó nada en el panel y no se envió correo.

## Now (en progreso)

- [ ] Implementar PoC Playwright para Ordo UI (para reemplazar/robustecer Selenium cuando sea posible).

## Next (siguiente)

- [ ] Integrar el scraper de CEC como fallback en la implementación real de Fase 2 (cuando exista la Fase 2 real).
- [ ] Definir e incorporar `assets/branding/escudo-diocesis-neiva.png` (insumo bloqueante para generación de imágenes).
- [ ] Definir estrategia final de imágenes (plantillas vs IA vs reutilización de CEC) y criterios de aprobación editorial/legal.

## Blocked (bloqueado)

- [ ] Confirmar de dónde proviene el escudo/logo oficial en formato usable (PNG con transparencia) y si puede versionarse en el repo.

## Done (completado)

- [x] Documentar Ordo UI como fuente para texto completo (con limitación ±3 días).
- [x] Confirmar `node/npm/npx` instalados para habilitar Playwright.
- [x] Documentar CEC como segunda fuente de verdad y Vatican News como respaldo.
- [x] Implementar scraper CEC “Evangelio diario” (RSS -> artículo -> extracción de cita + texto): `scripts/cec_evangelio_scraper.py`
