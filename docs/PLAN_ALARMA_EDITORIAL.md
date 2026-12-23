# Plan de construcción de la alarma editorial

**Para explicar o retomar el proyecto:** [caso de estudio y lecciones aprendidas](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md).
**Antes de retomar un fallo:** [registro de incidencias y prevención](#registro-de-incidencias-y-prevención).
**Estado vigente:** la alarma diaria sigue en lectura. La creación es una orden
independiente del editor. Ver [cómo verificar una orden](runbook/ENTREGA_ORDO_CLOUDFLARE.md#comprobar-una-orden).
El correo confirma entrega de la propuesta, no publicación. Una fecha que ya
existe se protege aunque la imagen o el catálogo hayan cambiado.

## Antecedentes de la activación

El [primer ensayo real](https://github.com/gpersal/diocese-automation/actions/runs/49688210427)
confirmó el disparo desde Cloudflare y la aceptación del aviso por Gmail, pero solo seis citas
y ninguna lectura del panel. Se retiraron las habilitaciones temporales. Sin horario activo.
La [prueba aislada posterior](https://github.com/gpersal/diocese-automation/actions/runs/49705605559)
leyó las siete fechas del panel con relevo antes del inicio de sesión. Tras la
[fusión de la corrección](https://github.com/gpersal/diocese-automation/pull/3), el
[ensayo del 16 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/49821172272)
leyó las siete citas y las siete fechas del panel. El responsable confirmó la recepción del
aviso de las 09:37. Quedaron [pendientes editoriales](TODO.md); los avisos aún no estaban activos.
Tras fusionar el PR #4 se actualizó el Worker sin cron. En el
[ensayo de las 11:50](https://github.com/gpersal/diocese-automation/actions/runs/49851234847)
el control previo impidió abrir Browser Run. Se leyeron las siete fechas del panel, pero
ninguna cita del Ordo. El correo se omitió por falta de cobertura en los tres días cercanos.
Con el PR #5, la [prueba de las 12:17](https://github.com/gpersal/diocese-automation/actions/runs/49857121359)
verificó las siete fechas en una sola sesión de Browser Run. El 20 quedó listo para confirmar
con la plantilla del IV Domingo de Adviento, no con Santo Domingo de Silos. Gmail aceptó
un mensaje HTML con texto alternativo a las 12:20. El responsable confirmó la recepción
y aprobó el formato. Tras retirar los permisos temporales, autorizó el servicio diario.

## Ejecución vigente: semana del Ordo en línea

**Decisión del 16 de diciembre.** Gmail es el canal principal y el resumen de GitHub el
respaldo técnico. Configuración activa desde el 16 de diciembre a las 14:07: 06:30 en Bogotá, 07:30 y 08:30
solo para recuperación. Máximo un envío diario aceptado por Gmail. Solo enviar si se
verificaron técnicamente **mañana, pasado mañana y el tercer día** (D+1 a D+3).
Los cuatro días lejanos pueden quedar sin verificar; seis fechas cualesquiera no bastan.
Una incidencia editorial no provoca otro intento. Consultar la
[matriz de turnos y entrega](runbook/ENTREGA_ORDO_CLOUDFLARE.md#turnos-y-entrega)
para evaluar incidencias. La revisión privada está habilitada desde el 18/12 por la
noche. El guardado en el panel sigue desactivado.
Los domingos se contrasta la [plantilla del tiempo litúrgico](specs/revision_anticipada_dios_hoy.spec.md#entradas-y-reglas)
en vez de asignar una persona. En Adviento se distingue el número de domingo. Se informa
aparte la existencia del santo de esa fecha para otros años; nunca sustituye al diseño.

| PR | Qué aporta | Estado al 18 de diciembre |
| --- | --- | --- |
| [#1](https://github.com/gpersal/diocese-automation/pull/1) | Lectura de siete días, entrega del Ordo desde Cloudflare a GitHub, cotejo con ACI y panel, informe y armado simulado | Fusionado |
| [#2](https://github.com/gpersal/diocese-automation/pull/2) | Prueba manual aislada del correo con Gmail OAuth; no consulta fuentes ni programa el envío | Fusionado |
| [#3](https://github.com/gpersal/diocese-automation/pull/3) | Tarjeta y fecha correctas en el Ordo, relevo de máquina antes del acceso y nombres de ACI junto al santo del Ordo | Fusionado |
| [#4](https://github.com/gpersal/diocese-automation/pull/4) | Variantes por tiempo, aprobación privada sin publicar, correo visual, turnos de recuperación y caché diaria | Fusionado; base de la revisión |
| [#5](https://github.com/gpersal/diocese-automation/pull/5) | Disponibilidad del navegador, plantillas dominicales y santoral para otros años | Fusionado; alarma activa en solo lectura |
| [#6](https://github.com/gpersal/diocese-automation/pull/6) | Celebraciones de Navidad e identificadores literales de fichas | Fusionado; cotejo diario pendiente de comprobar el 19 |
| [#7](https://github.com/gpersal/diocese-automation/pull/7) | Enlace privado, destinatario, selección múltiple, miniaturas y acceso a fichas | Fusionado; conexión diaria habilitada, sin escritor |

Decisión del 15 de diciembre: Cloudflare controla el inicio, comprueba cuota y lee el Ordo;
GitHub recibe la semana al arrancar, consulta ACI, coteja el panel en solo lectura y prepara
un único informe. Gmail se habilita por separado. No se inicia otra alternativa en paralelo.
Mantener los tiempos y reintentos actuales; el posible tope de 15 minutos se reevaluará con datos.

El [piloto A](runbook/PILOTO_ALARMA_EDITORIAL.md) se conserva en reserva; solo A pide un token
de Browser Run en GitHub. No se depende de un ordenador personal ni de una tabla preparada.
La [fase 2](fases/FASE_2_ALARMA_EDITORIAL.md) incluye el armado con fichas existentes
por orden del editor. La fase 3 crea fichas faltantes. En ambas fases, mostrar el estado
existente y la propuesta antes de crear el día. Exigir [confirmación humana por fecha](specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes).
El permiso para el ensayo con un aviso piloto ya se utilizó; no habilita envío diario, escritura ni programación.

**Selección de fichas.** El identificador único de un Evangelio es su cita literal,
incluidos espacios y sufijo; el de un santo, su nombre literal en el panel. Las claves
normalizadas sirven para buscar, no sustituyen esos identificadores. Buscar por pasaje
no basta para escoger entre [variantes de ilustración](specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales).

**Nombres y plantillas.** Buscar primero por el nombre anterior a la coma.
Para comparar, ignorar mayúsculas, tildes y sufijos de cargos reconocidos,
incluso compuestos. Conservar apellidos, lugares y calificativos desconocidos.
No añadir excepciones por fecha para diferencias de cargo. En Navidad separar
el rango litúrgico de la celebración. Si dos identificadores del panel coinciden
con la misma clave, no elegir el primero: pedir revisión.

La [vista privada](runbook/REVISION_PRIVADA.md) reutiliza las imágenes actuales y registra
la decisión por fecha. Solo «Confirmar y crear» solicita el alta. El sufijo de la
cita identifica la edición del tiempo litúrgico cuando existe. La [revisión del
logo](branding/IMAGENES_GENERACION.md#auditoría-futura-del-logo) es visual.

### Fase 2.0: armado desde el correo

**Revisión diaria habilitada el 18 de diciembre; armado separado desde el 21.** El enlace del
correo se probó en el emulador; la cuenta autorizada entró al piloto con GitHub.
La [bandeja diaria](runbook/REVISION_PRIVADA.md#producción) usa ese mismo acceso,
sin heredar datos ni decisiones de los ensayos. El primer envío ordinario con el
botón se comprobó el 19. La entrega y la vinculación al destinatario se firman
por separado. Si cualquiera falla, se mantiene el aviso normal sin enlace.
Mostrar las miniaturas y permitir dejar una fecha fuera del grupo. No automatizar
la detección del escudo. Una variante sin resolver sí requiere selección.

El destinatario autenticado abre la revisión desde el correo y confirma de una vez
las fechas que elija. Cada una conserva su [aprobación y validación propias](specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes).
Solicitar el guardado al confirmar, no en el cron siguiente. Distinguir «En cola»,
«En proceso» y el resultado comprobado. No prometer creación instantánea ni exigir
que la persona mantenga abierta la página. Probar primero un día y después un grupo.

## Registro de incidencias y prevención

Mantener aquí el síntoma, la causa comprobada o pendiente, la corrección y su prueba.
En el [ToDo](TODO.md) registrar la fecha, evidencia y estado del despliegue. No dar por
resuelto en producción lo que solo pasó en local. Al corregir, reproducir antes el caso
y añadir una prueba de regresión cuando sea posible.

El 18 de diciembre se publicó el [PR #6](https://github.com/gpersal/diocese-automation/pull/6)
en GitHub y Cloudflare, después del turno diario. El [ToDo](TODO.md#2026-12-18-correcciones-publicadas-para-la-alarma-del-19)
distingue los resultados previos del cotejo pendiente del 19.

| Incidente (diciembre de 2026) | Causa y decisión | Verificación y estado |
| --- | --- | --- |
| La semana del 19 al 25 llegó con 0/8 miniaturas de Evangelio | El listado no mostraba fotos de las fichas; el detalle sí. Reutilizar lo visible o abrir solo fichas seleccionadas en la misma sesión. Nunca tomar logos de la cabecera. | [20 filas](https://github.com/gpersal/diocese-automation/actions/runs/50411122247), [dos detalles](https://github.com/gpersal/diocese-automation/actions/runs/50411297053) y [regresión](../tests/panel_miniaturas.test.mjs). Tras un fallo de conexión anterior a HTTP, [dos JPEG reales decodificados](https://github.com/gpersal/diocese-automation/actions/runs/50416311412). Verificar los totales de la semana en la próxima alarma. |
| Riesgo al reutilizar el hostname del piloto | El identificador ficticio supera al real; comparar versiones en una sola bandeja podría rechazar el lote diario. Separar el almacenamiento, no desactivar el control de versiones. | [Prueba de cambio a la bandeja diaria](../cloudflare/revision/revision.test.mjs): los dos ensayos dejan de ser accesibles, no se heredan decisiones y se rechaza una entrega duplicada. |
| Dos opciones de Juan 1, 1-18 | El editor confirmó el espaciado diferente. Agrupar por pasaje sin fusionar las fichas. Contrastar ilustración y texto desde los enlaces de detalle. | No elegir por espacio ni confundir el Evangelio de Navidad con la plantilla de Santos. |
| El 16 no figuraba entre las próximas fechas | En UTC ya podía ser «hoy»; el selector repetía tarjetas. Leer solo la activa y comprobar su encabezado. | [Prueba de tarjeta activa](../tests/alarma_lectores.test.mjs). [Ensayo posterior de siete fechas](https://github.com/gpersal/diocese-automation/actions/runs/49821172272). |
| El 17 se advertía falta de unicidad en Lucas | La alarma extendía el problema de una referencia ilegible a todas las fichas del libro. Con inventario reconciliado, una ficha distinta no invalida una coincidencia. Igual criterio para los nombres de santos. | [Citas con y sin filas ilegibles](../tests/test_alarma_revision.py) y [nombres, ausencias y propuesta](../tests/test_alarma_operativa.py). Corrección publicada sin depender de limpieza manual. |
| Variantes del 20, Anunciación | Un mismo pasaje admite citas literales distintas. Comparar el sufijo con el tiempo del Ordo, no con una lista cerrada de pasajes. Si quedan dos opciones compatibles, pedir elección. | [Pruebas de variantes](../tests/test_alarma_revision.py). Adviento ya comprobado en el piloto; generalización publicada. |
| El 24 devolvía `ordo_fecha_duplicada` | Feria y vigilia comparten fecha. Verificar la feria de Adviento y su cita en el detalle; no tomar la primera tarjeta. | [Orden invertido y casos de rechazo](../tests/alarma_lectores.test.mjs). Lector y receptor publicados; falta cotejar la ficha del día. |
| El 25 no se verificó el 18 | Se leyeron la aurora y el día y dos formas de Juan. «EN EL DÍA DE LA SOLEMNIDAD» no identifica a una persona. Verificar fecha, tiempo, encabezado y misa del día; usar la forma larga y buscar la plantilla de Navidad o Natividad del Señor. | [Regla editorial](specs/revision_anticipada_dios_hoy.spec.md#misa-del-día-y-cambio-de-tiempo) y [pruebas](../tests/test_alarma_revision.py). Publicado; comprobar las fichas reales en la alarma diaria. |
| El 26 devuelve `liturgia_titulo_sin_regla` en la prueba local del 18 | «San Esteban, protomártir» identifica la celebración, pero no es un título de la Octava que el generador admita. | Se leen `Mt 10,17-22` y el santo. No confundir título pendiente con falta de Evangelio. No se probó la asignación. |
| Gmail rechazó la renovación el 17 | Cliente activo no equivale a autorización vigente. Renovar el permiso de envío y comprobar el token antes de cambiar el secreto. No consta el motivo exacto de `invalid_grant`. | [Envío automático del 18](https://github.com/gpersal/diocese-automation/actions/runs/50286264169/job/155106068779) aceptado. Ambos respaldos se detuvieron sin otra lectura. |

**Prevención para Semana Santa y Pascua.** [Caso y evidencia del 18 de diciembre](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md#lecciones-que-evitaron-diagnósticos-equivocados).
Al revisar una edición del Ordo, comprobar los límites de cada tiempo y las entradas
repetidas en una misma lista. Distinguir fecha, celebración, rito, misa y forma
antes de comparar la cita con el catálogo. No extrapolar la excepción del 24 ni
deduplicar por fecha o por tiempo. Una vigilia puede anunciar el día siguiente.
Si no hay decisión para la celebración, conservar las otras fechas verificadas,
dejar esta sin verificar y registrar las alternativas antes de que llegue a D+3.
La prueba del Triduo protege la detección de multiplicidad, no elige liturgia.

Regresión local: `python3 -m unittest discover -s tests` y `node --test tests/*.test.mjs`.
Las pruebas del catálogo usan datos de ensayo; no requieren escribir en el panel.

## Límites de Cloudflare y criterio de parada

**Plan gratuito, confirmado el 15 de diciembre de 2026.** Referencia previa a cualquier prueba,
incluidas las que usen datos ficticios. Actualizar esta sección si cambia el plan o la documentación.

| Recurso | Límite de plataforma | Aplicación |
| --- | --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) y [Workflows](https://developers.cloudflare.com/workflows/reference/limits/) | 10 ms de CPU por invocación del Worker o por paso del Workflow. | La espera de red no equivale a CPU. Sí cuenta procesar respuestas. El límite no se traslada al runner de GitHub. No asumir que el script aislado recibe esa misma CPU ni que es ilimitada. |
| [Browser Run](https://developers.cloudflare.com/browser-run/limits/) | 600 s de navegador por cuenta y día UTC; renueva a las 19:00 de Bogotá. Hasta 3 navegadores simultáneos, 1 nueva instancia cada 20 s. | Cuenta toda la vida de cada sesión, incluso desconectada. El saldo puede actualizarse con retraso. No son 24 horas desde el último uso. |
| [Scripts](https://developers.cloudflare.com/browser-run/script/) | 60 s por defecto, hasta 120 s por llamada. Inactividad predeterminada de 60 s. | El híbrido pide 60 s de script, 10 s de inactividad y cierre explícito. El piloto nativo pide 90 s de script para el Ordo. No confundirlo con la duración del navegador. |

**Antes de iniciar:** solo con autorización, verificar el contador de la cuenta sin abrir navegador.
Si no hay lectura reciente, hay sesiones activas, falta margen o existe otra corrida, no iniciar.
Para el ensayo híbrido reservar como mínimo 160 s (dos posibles intentos de 60 s, 10 s de
inactividad por intento y 20 s de margen); es una precaución del proyecto, no otra cuota ni una
garantía. La alternativa nativa por pasos exige 450 s disponibles, no el mínimo del híbrido.
**B aplica automáticamente el mínimo conservador de 160 s y solo abre una sesión.**
Si no hay saldo fiable, hay actividad o se debe esperar, envía el diagnóstico sin abrirla.
En A el control sigue siendo de procedimiento: su retardo de 3 s no garantiza esos 20 s.

**Al terminar:** confirmar cierre y volver a medir el saldo estabilizado. Sin cierre confirmado,
no repetir a ciegas. Separar CPU, duración del paso y variación del contador. Ante falta de cuota,
desafío, rechazo o corte de CPU, detener la operación afectada, conservar evidencia válida y marcar
lo demás como `sin_verificar`, no como faltante. No intentar eludir el desafío.

### Mediciones y decisión técnica

El 15 de diciembre, [el piloto nativo](https://github.com/gpersal/diocese-automation/blob/7de79d08add7757c1462feebdcab7f9fb8abddbc/docs/TODO.md)
confirmó el acceso aislado al calendario, pero el paso semanal conjunto excedió CPU tras 83,285 s
de reloj. El consumo de la cuenta pasó de 416,449 a 563,893 s tras el cierre. Los 36,107 s
restantes en esa observación **no son un saldo actual**. No atribuir el fallo a la contraseña.

Diagnóstico local del mismo día, no dependencia operativa. Chromium nuevo y Ordo real del 16 al
22 de diciembre de 2026: 7/7 al primer intento en ambas lecturas. El lector inicial tardó 25,246 s
y el experimental, reutilizando el listado verificado, 13,661 s. Las dos lecturas previas en
Cloudflare tardaron 31,082 y 38,383 s. No extrapolar la mejora local a la nube. ACI real devolvió
11 candidatos. Validar la semana en Node consumió 2,056 ms de CPU del hilo en la primera pasada.
En 4 de 26 reconexiones locales de Playwright, solo preparar y soltar una pestaña en blanco
superó 10 ms. No fue una medición del panel ni de CPU facturada por Cloudflare.

**Mantener la vía híbrida.** Si se retoma la alternativa nativa, evaluar [pasos con resultados
persistentes](https://developers.cloudflare.com/workflows/build/rules-of-workflows/) y
[scripts secuenciales sobre la misma sesión](https://developers.cloudflare.com/browser-run/script/):
un acceso, búsquedas agrupadas con control de lectura, verificación de asignaciones por fecha y
cierre. No insertar claves en el código de los scripts ni conservar sesiones en registros. Validar
las restricciones de solo lectura y la continuidad de la sesión antes de usar el panel real.
La [simulación local](https://developers.cloudflare.com/browser-run/faq/) no certifica la CPU de
Cloudflare, la persistencia remota ni el consumo de cuenta. La aceptación exige los siete días en
una corrida real autorizada, sin correos, escrituras ni dependencia del Mac.

## Antecedentes: Ordo como única fuente de evangelios anticipados

**10 de diciembre de 2026.** El RSS y el listado de «Evangelio diario» de la CEC no son respaldo para la ventana futura de la alarma. El RSS devolvió la entrada del día 10, pero ninguna para el 11, 12 o 13 (Bogotá). Las entradas se identifican por fecha civil, no por una clave de semana, ciclo y celebración litúrgica. No se extrapola desde años anteriores ni desde otro calendario. Los apartados sobre la CEC que siguen registran pruebas anteriores a esta decisión. ACI Prensa sigue siendo la fuente del santoral.

**Diagnóstico del Ordo.** La misma navegación normal a `/inicio` respondió HTTP 200 sin redirección ni desafío en el equipo local (17:38:37 Bogotá). En [GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/48664420199) pasó por un 307 en el mismo host y terminó con HTTP 403 y `cf-mitigated: challenge` (17:38:49 Bogotá, Ray ID `a67fbe3e4db1a096-PDX`). El desafío ocurre antes de escoger la fecha; no es un problema del selector ni de la cobertura litúrgica. El encabezado confirma una [página de desafío de Cloudflare](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/), pero no identifica su regla ni prueba un bloqueo general de GitHub. No se intentó resolver ni eludir el desafío.

**Propuesta histórica, no vigente.** No se contactó al administrador. Sin cita del Ordo, mantener `sin_verificar`; el RSS o el histórico no llenan el vacío.

## Objetivo y alcance

Revisar los próximos **siete días** en `America/Bogota`, a partir de mañana. Para cada fecha, obtener la cita del evangelio y el santo aplicable del Ordo; usar ACI Prensa como respaldo del santoral. Comparar con los registros del panel de la Diócesis. Durante el piloto solo se prepara un resumen de GitHub Actions. El correo y la escritura se autorizan por separado. Las corridas de tres días que siguen son antecedentes.

La construcción automática de «Dios Hoy» es la etapa siguiente. Reutilizará el evangelio y el santo confirmados cuando estén completos los datos del día. La generación de textos e imágenes queda para una etapa posterior. El primer guardado automático verificado será el hito de publicación.

## Evidencia del piloto

Las autorizaciones pendientes y los pasos de la siguiente prueba están en el [procedimiento de aceptación](runbook/PILOTO_ALARMA_EDITORIAL.md).

| Comprobación | Resultado | Implicación |
| --- | --- | --- |
| Ordo desde el equipo local | Citas verificadas para el 10, 11 y 12 de diciembre de 2026. | Las citas respaldaron esa corrida. Su uso se limita a esas fechas. |
| Ordo desde GitHub Actions | HTTP 403. | Confirmar un entorno autorizado que pueda leer el Ordo o una fuente oficial aprobada por fecha. |
| Respaldo de citas en local | El informe verifica la coincidencia exacta y por fecha entre CEC y una referencia oficial del Ordo fechada para esa corrida. Con una discrepancia, la cita queda sin verificar y no genera aviso editorial. | La referencia histórica no cubre fechas móviles. Falta obtener el respaldo de la fecha de una corrida real y validar la consulta CEC desde el entorno elegido. |
| Panel desde GitHub Actions | La prueba `48340090947` observó siete evangelios y siete santos, con cobertura parcial. La prueba `48375578013` agotó el tiempo durante el login. | Hay que diagnosticar la sesión y validar la búsqueda o paginación real. La causa exacta del fallo de login sigue indeterminada. |
| ACI Prensa | Respondió y aportó cinco candidatos para el piloto. | Comparar las identidades obtenidas con los resultados del panel. |
| Cruce de los tres días | El resumen se generó y marcó los ocho registros como `sin_verificar`. | Son registros esperados cuya existencia quedó pendiente de comprobar. |
| Clasificación y entrega simuladas | Las pruebas locales de tres fechas separan los faltantes y duplicados confirmados de los fallos de lectura. Una coincidencia observada en catálogo parcial no se confirma como única. El correo simulado reintenta un rechazo sin repetir un envío aceptado. | El cambio está solo en local. No acredita el acceso ni la cobertura real del catálogo. |
| Lectura parcial simulada | Con HTTP 503 en Santos, el lector conserva el catálogo verificado de Evangelios. Si falla una página posterior, conserva los registros observados sin certificar el listado. El resumen muestra el código, no el cuerpo del error. | Pendiente comprobar acceso, paginación y cobertura en el panel autorizado. |

[Ejecución con catálogo parcial](https://github.com/gpersal/diocese-automation/actions/runs/48340090947) · [Piloto de tres días](https://github.com/gpersal/diocese-automation/actions/runs/48375578013) · [PR en borrador](https://github.com/gpersal/diocese-automation/pull/1)

### Diagnóstico y recuperación

- GitHub Actions inyecta `DIOCESIS_USERNAME` y `DIOCESIS_PASSWORD` solo al paso que lee el panel. Esos valores no se pueden recuperar desde el chat ni desde el equipo local. Tener ambos secrets acredita la configuración, no que el sitio haya confirmado la sesión.
- La corrida manual del catálogo usa una rama temporal y el disparador de diagnóstico que ya existe en `main`. No modifica fichas ni dispara correos. El workflow de la alarma sigue en el PR #1, sin `schedule` ni `push`.
- Ordo, CEC, ACI y la apertura del panel tienen hasta tres intentos, con límite por intento y pausas de cinco y diez segundos. No se insiste ante un 401, 403 o credenciales no configuradas. En el panel se reintentan fallos transitorios de cada módulo sin descartar el catálogo sano.
- El runner `ubuntu-24.04` usa el Chrome preinstalado y Playwright comprueba que arranque. No descarga Chromium ni instala paquetes del sistema en cada corrida. Si la preparación del navegador falla, la CEC y ACI todavía pueden aportar datos para un informe parcial. El directorio privado de trabajo se crea después de `checkout`, que limpia los archivos no versionados. [Software de la imagen del runner](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md#browsers-and-drivers).
- Si no se confirma la sesión, el resumen indica `inicio_sesion_no_confirmado` cuando el proceso identifica la etapa, o `tiempo_agotado` al superar el límite. Si una fuente queda incompleta, se conservan las fechas que sí verificó el Ordo y se muestra el resultado de las demás etapas. Una corrida incompleta queda en rojo después de escribir el resumen. No se incluyen credenciales, IDs administrativos ni capturas.
- `cec_corroborada` es el valor del campo `source` en el JSON `dios_hoy.alarma.v1`. Distingue una cita tomada de un artículo de la CEC y cotejada con una referencia oficial del Ordo para la misma fecha. El contrato es el esquema que valida el informe, no un requisito adicional para el usuario ni una autorización de acceso.

La [corrida manual de catálogo](https://github.com/gpersal/diocese-automation/actions/runs/48404341948) del 9 de diciembre usó los secrets existentes. Los tres intentos terminaron con `inicio_sesion_no_confirmado`. No se ha determinado si la causa está en el flujo de inicio de sesión, la respuesta del sitio o una política de acceso. La corrida de diagnóstico generó el resumen sin enviar correos: ocho elementos sin verificar, con las citas y candidatos conservados. El resultado por fecha consta en `docs/TODO.md`.

La [siguiente prueba](https://github.com/gpersal/diocese-automation/actions/runs/48407141392) esperó la carga del formulario y confirmó la sesión en el primer intento con los mismos secrets. La lectura observó siete registros en cada catálogo, sin reconciliar un total. La mejora confirma el acceso en esa corrida, no la cobertura. No se declararon ausencias ni se enviaron avisos.

Las pruebas posteriores confirmaron un paginador numerado y que la segunda página responde por GET con fichas nuevas. La [lectura extendida](https://github.com/gpersal/diocese-automation/actions/runs/48409805176) observó 22 evangelios y 21 santos, pero detectó IDs compartidos entre páginas y no acreditó el cierre. La variante probada localmente sigue leyendo páginas que aportan IDs nuevos, sin certificar ausencias si hay superposición y no se reconcilia un total declarado. Si el recorrido no acredita cobertura, el siguiente contraste es la búsqueda de cada cita y cada nombre en la interfaz.

El [piloto con Chrome preinstalado y paginación estable](https://github.com/gpersal/diocese-automation/actions/runs/48422552125) preparó el navegador en ocho segundos, aceptó las citas de respaldo y observó 166 evangelios y 33 santos. Evangelios mantuvo `repeated_catalogue_records` y Santos `no_new_records`. La espera no resuelve la falta de evidencia de cierre. Pedir a la administración del panel un total fiable de ambos módulos, una exportación autorizada de solo lectura o una especificación de lo que significa una búsqueda vacía, incluidas variantes de nombres y citas. El único caso de presencia exacta siguió siendo Mt 11, 16-19, sin certificar unicidad.

**Diagnóstico posterior a la corrección de identificadores.** La [corrida de solo lectura](https://github.com/gpersal/diocese-automation/actions/runs/48428122067) observó 453 fichas de Evangelios con UUID completo y 400 fichas de Santos con cobertura acreditada. De las 453 citas, 438 se pudieron interpretar; 2 no se extrajeron, 5 tenían un rótulo no reconocido, 1 tenía segmentos o literales no admitidos y 7 quedaron con sintaxis no reconocida. La alarma muestra estos totales sin registrar citas sin validar, títulos, IDs o texto interno. Para verificar ausencias de Evangelios, contrastar las 15 fichas en una revisión privada de solo lectura y distinguir citas que se puedan normalizar sin pérdida de las que requieran corrección editorial. El Ordo sigue devolviendo HTTP 403 desde Actions; el piloto utilizó el respaldo fechado.

**Revisión local de las citas no interpretadas.** En un equipo autorizado y desde la rama de la alarma, preparar las dependencias de Playwright y ejecutar:

```bash
umask 077
private_dir=$(mktemp -d "${TMPDIR:-/tmp}/dios-hoy-citas.XXXXXX")
node scripts/panel_index_playwright.mjs --manual-login --no-debug --max-items 10000 \
  --out "$private_dir/panel.json"
python3 scripts/panel_reference_audit.py "$private_dir/panel.json" \
  --private-review "$private_dir/citas-por-revisar.json"
```

El operador inicia sesión en Chromium; no se le pide pegar la contraseña en el chat ni guardar la sesión. El detalle incluye solo identificador, título, cita, evangelista y motivo de las fichas que no se pudieron interpretar. El archivo se crea con permisos `0600`, no se sobrescribe y ese modo está bloqueado en Actions. En un repositorio público no se adjunta a issues, logs ni artefactos. Revisar los casos en privado y registrar en Git solo reglas generales, ejemplos ficticios y conteos.

La revisión del 9 de diciembre en una sesión autorizada recorrió las 46 páginas de Evangelios y corroboró 453 fichas. Identificó 14 citas con rangos entre capítulos, segmentos separados por comas, una coma entre el libro y el capítulo o rótulos litúrgicos verificables. Se añadieron reglas acotadas; no se admite cualquier rótulo, ni se adivina qué significa un rango compacto no validado. El conteo es histórico. La ficha sin cita legible de esa revisión no invalida otras coincidencias ni obliga a limpiar el catálogo.

**Cobertura por evangelista (solo para acreditar ausencias).** Si el inventario está reconciliado y cada referencia ilegible declara inequívocamente otro evangelista en la vista «Ver», se puede descartar su relación con el pasaje buscado. No inferir el libro por el título ni por el cuerpo de la lectura. Sin esa evidencia, no afirmar que la ficha falta. Esta cautela no invalida una coincidencia observada ni justifica un aviso de duplicación.

La [prueba real](https://github.com/gpersal/diocese-automation/actions/runs/48431640131) no alcanzó la vista de lectura: el acceso se agotó al abrir el formulario en tres intentos, y la búsqueda dirigida volvió a agotar otros tres contra el mismo acceso. El borrador ahora omite esa segunda serie ante un fallo explícito de autenticación o acceso y conserva la búsqueda dirigida cuando solo falla una lectura del catálogo. El informe parcial sigue distinguiendo `sin_verificar` de `faltante`. Un tiempo agotado no acredita que las credenciales sean incorrectas.

### Contraste con el sitio público diocesano

El 9 de diciembre se consultó la página pública con la fecha explícita. El [evangelio del día 10](https://diocesisdeneiva.org/pastoral/espiritualidad/evangelio-del-dia?date=2026-12-10) muestra `Mateo 11, 11-15 - Adviento` y el [santo del día 10](https://diocesisdeneiva.org/pastoral/espiritualidad/santo-del-dia?date=2026-12-10) muestra «La Santa Casa de Loreto». Las páginas de los días 11 y 12 respondieron HTTP 200, pero indicaron que no tenían una ficha asignada. Una ficha ya publicada corrobora una asignación pública; una página sin asignación no prueba que falte el registro en el catálogo. Tampoco certifica el Ordo ni el total del panel.

La comparación de registros del panel admite el sufijo exacto ` - Adviento` sin modificar la cita del Ordo o de la CEC. Para Loreto se aplica una equivalencia explícita entre el nombre público y el de ACI Prensa; no se comparan nombres por coincidencia parcial. No se acepta una cita con versículos añadidos, cortados o alternativos.

El resumen de Actions incluye una sección separada de asignaciones públicas. Usa solo las páginas diocesanas por fecha, sin sesión ni credenciales. Rechaza redirecciones y no informa «publicado» si el enlace de la ficha complementaria no confirma la fecha o no se puede interpretar la cita. Con un informe válido, marca si coincide con la fuente consultada. Este contraste no cambia los estados del catálogo, no acredita la cobertura del Ordo y no activa correos.

### Validar una exportación autorizada del panel

Antes de declarar que falta un santo, hacer una búsqueda dirigida también cuando el inventario se haya completado. Una ficha que comparte todos los términos distintivos, pero no tiene el mismo nombre normalizado ni una equivalencia validada, se registra como `sin_verificar` (`ficha_relacionada`). No confirma presencia ni genera un aviso de faltante. Si el inventario no contiene una ficha que la búsqueda directa sí encuentra con identidad exacta, registrar `inventario_discrepante` y no declarar ausencia.

Solicitar dos CSV completos, sin filtros ni duplicación de páginas, producidos en la misma lectura, y los totales independientes de cada módulo. Pedir fecha y hora de extracción con zona horaria y confirmación del alcance editorial. Para Evangelios se necesitan `admin_id,title,reference,according_to`; para Santos, `admin_id,name`. No se requiere el texto completo de las fichas. Revisar variantes de nombres y citas con el responsable antes de usar el resultado para crear contenido.

En el equipo autorizado o en un entorno privado, pasar los CSV y sus totales a `scripts/prepare_panel_export.py`:

```bash
umask 077
# Totales ilustrativos. Sustituir por los declarados por la administración.
python3 scripts/prepare_panel_export.py \
  --evangelios /ruta/privada/evangelios.csv --total-evangelios 100 \
  --santos /ruta/privada/santos.csv --total-santos 100 \
  --exported-at "YYYY-MM-DDTHH:MM:SS-05:00" --out /ruta/privada/panel.json
```

La herramienta comprueba fecha, totales, IDs únicos e identidades, no la procedencia del archivo. Usar únicamente datos recibidos por un canal autorizado y no deducir el total contando el mismo CSV. El índice resultante se acepta como `--panel` en `scripts/alarma_dios_hoy.py` para la fecha base de la exportación; el informe descarta un índice de otro día. No adjuntar los CSV ni el índice como inputs, artifacts o logs del repositorio público. Este procedimiento valida el cruce en privado. La automatización diaria requiere un canal autorizado y verificable que entregue el catálogo actualizado al runner.

La [prueba del buscador](https://github.com/gpersal/diocese-automation/actions/runs/48411535569) confirmó que se debe pulsar «Buscar» y recuperó una ficha conocida por módulo. Confirmó la cita exacta Mt 11, 16-19. Las consultas de Loreto y Guadalupe devolvieron una tarjeta cada una, pero ambas registraron cero coincidencias exactas. El filtro negativo devolvió cero tarjetas sin señal explícita de cero. La búsqueda dirigida del workflow aporta `presente_sin_unicidad` si puede cotejar una ficha; no convierte un filtro vacío en ausencia ni activa correo para esa coincidencia. Los IDs se conservan únicamente en el informe privado del job.

La [corrida integrada sin respaldo fijo](https://github.com/gpersal/diocese-automation/actions/runs/48412390609) recibió HTTP 403 del Ordo. La CEC respondió pero no suministró citas para la ventana. ACI aportó el santoral y el panel respondió con cobertura parcial. Actions publicó un resumen incompleto y luego marcó el job como fallido. Esta corrida demuestra el manejo del fallo, no la disponibilidad diaria de las fuentes ni la validación integral de las búsquedas. Hace falta una vía de lectura del Ordo autorizada para el runner o un respaldo oficial con cobertura anticipada.

**Control del lector CEC (9 de diciembre de 2026, Bogotá).** Con el mismo lector y el RSS oficial se obtuvo `Mt 11, 28-30` para el 9 de diciembre como control positivo, y cero entradas para el 10–12. El [listado público](https://cec.org.co/categorias-articulos/evangelio-diario?page=0) también mostraba como entrada más reciente la del 9 de diciembre. El resumen y el diagnóstico por correo separan la consulta completada de las fechas con una cita candidata, sin contabilizar fechas duplicadas ni enlaces ajenos a la CEC. Un conteo positivo no acredita por sí solo la cobertura oficial.

**Respaldo independiente de la CEC.** Si el Ordo no entrega una cita para la fecha y no hay un respaldo del Ordo para cotejar, se permite `cec_oficial` únicamente para una entrada única del RSS oficial de «Evangelio diario»: el título debe declarar día, mes, año y evangelista, el enlace debe pertenecer a un artículo oficial y la referencia íntegra del título debe coincidir con la extraída. Se conserva el enlace de procedencia. La alarma mantiene la prioridad del Ordo consultado en vivo, deja sin verificar una referencia no interpretable del Ordo y bloquea discrepancias con un respaldo del Ordo. Esta regla no cubre fechas que la CEC aún no haya publicado.

**Fuentes complementarias revisadas (9 de diciembre de 2026).** El [calendario web de la CEC](https://web-ordo-colombiano.cec.org.co/fiestas) lista fechas, pero su vista de calendario por sí sola no aporta la cita. El [plan de predicación de la Arquidiócesis de Bogotá para el 13 de diciembre](https://arquibogota.org.co/sites/default/files/2026-12/copia_de_iii_domingo_adviento_b_13_dic_2026.pdf) es un ejemplo de referencia dominical anticipada, no un calendario diario que cubra la ventana. El [boletín de la CEC sobre el calendario propio](https://www.cec.org.co/tags/calendario-liturgico) explica por qué un calendario extranjero no es un sustituto automático. No se acreditó una fuente adicional de cobertura continua: pedir primero un canal autorizado al Departamento de Liturgia.

Para una prueba manual con acceso autorizado al Ordo desde el equipo local, extraer la ventana con `scripts/ordo_lecturas_playwright.mjs` y generar el respaldo con `python3 scripts/prepare_ordo_snapshot.py <exportación> --days 3`. El comando exige una exportación del mismo día en Bogotá y una cita por cada fecha. Emite solo las referencias, sin el texto bíblico. Pasar el JSON a la entrada `ordo_snapshot_json` del disparador manual y usar el modo `solo_resumen` cuando se ejecute la alarma. No se usa una muestra fija del repositorio como respaldo automático. Este procedimiento manual no acredita una fuente disponible para la operación diaria.

Para resolver la disponibilidad diaria, solicitar al responsable del Ordo una vía de consulta autorizada para automatizar las citas de las próximas tres fechas de Colombia (idealmente un feed o exportación por fecha con enlace de procedencia, variantes y frecuencia de actualización). Adjuntar la corrida con HTTP 403 y solicitar los límites de consulta y las condiciones de uso. Si se acuerda un runner propio, usar infraestructura aislada y un repositorio privado, no registrar el equipo personal en el repositorio público. La prueba de aceptación debe obtener la ventana móvil sin cargar JSON manual y conservar la procedencia de cada cita. Una respuesta exitosa de la CEC que no devuelve citas para la ventana no satisface este criterio.

**Solicitud lista para revisión institucional (no enviada).** Canal sugerido: [Departamento de Liturgia de la CEC](https://www.cec.org.co/cec/departamentos/liturgia). Su correo institucional figura en la [convocatoria de Liturgia 2026](https://mail.cec.org.co/tags/iglesia-colombiana?page=2).

> Asunto: Consulta autorizada de citas del Ordo para la Diócesis de Neiva
>
> Queremos verificar con tres días de anticipación las citas bíblicas del evangelio para el módulo «Dios Hoy». La interfaz pública funciona desde un equipo local, pero devuelve HTTP 403 desde una ejecución de GitHub Actions. ¿Disponen de un canal autorizado (API, feed o exportación) que indique, por fecha, la celebración según el calendario colombiano, la cita completa y las variantes? Solo necesitamos referencias para la comprobación, no el texto íntegro. Agradecemos las condiciones de uso, límites de consulta y, si procede, los pasos para solicitar acceso.

**Contraste de calendario (10 al 12 de diciembre de 2026).** Vatican News publicó con antelación las citas del [día 10](https://www.vaticannews.va/es/evangelio-de-hoy/2026/12/10.html) y del [día 11](https://www.vaticannews.va/es/evangelio-de-hoy/2026/12/11.html), coincidentes con el Ordo local. Para el [día 12](https://www.vaticannews.va/es/evangelio-de-hoy/2026/12/12.html) publicó Mt 17, 10-13 según el calendario vaticano; el Ordo colombiano del piloto aportó Lc 1, 39-47. No habilitar Vatican News como reemplazo automático del Ordo. Su cita solo sirve como contraste cuando una referencia aplicable a Colombia acredita el día y la variante.

Para la alarma, consultar el RSS de la CEC en modo `--citation-only`, sin descargar el texto de los artículos. Se conserva el año explícito del título aunque el artículo se publique el año anterior. La comprobación con el RSS real recuperó Mt 11, 28-30 para el 9 de diciembre, pero no aportó citas del 10 al 12. La regla de cotejo con el calendario colombiano no cambia.

**Prueba aislada de cobertura.** El modo manual `solo_fuentes` pertenece a la rama piloto `codex/alarma-panel-piloto`, no a `main`. Consulta el Ordo y el RSS oficial de la CEC, sin credenciales del panel o Gmail y sin aceptar copias manuales. El verificador `scripts/alarma_fuentes_probe.py` comparte las reglas de selección de la alarma: devuelve código 0 solo si se verifican las tres fechas; de lo contrario enumera cada fecha sin verificar y termina con 1. El resumen registra los intentos por fuente y distingue una consulta exitosa sin cobertura de un fallo de acceso. Esta prueba valida solo las citas anticipadas, no la existencia de fichas en el panel.

La [corrida sin credenciales del 9 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/48440957766) confirmó **0/3** para el 10–12 de diciembre de 2026 (Bogotá). Ordo devolvió `http_403` en el primer intento y no se insistió. CEC respondió correctamente, con cero entradas para las fechas solicitadas. El job de alarma integrada quedó omitido. Este resultado no invalida las citas del piloto con respaldo manual ni equivale a tres fichas faltantes: confirma que la cobertura sin intervención aún no satisface el criterio de aceptación.

**Respaldo y conservación del informe.** El workflow decide si consulta la CEC por la cobertura real de fechas del Ordo, no por el código de salida del navegador. Un éxito del navegador con citas incompletas activa el respaldo, sin cambiar la prioridad de las citas ya verificadas. Si un JSON no se puede leer o un módulo del catálogo tiene una lista inválida, el informe conserva lo que sí pudo cotejar y marca las filas afectadas como `sin_verificar`. No vuelca contenido privado en el diagnóstico. En ACI, una fecha con entradas duplicadas o candidatos inválidos no se interpreta como un día sin santo ni invalida las demás fechas.

La [validación con respaldo fechado](https://github.com/gpersal/diocese-automation/actions/runs/48414900045) conservó las tres citas y reprodujo la presencia de Mt 11, 16-19. La [traza en la misma sesión](https://github.com/gpersal/diocese-automation/actions/runs/48415592946) mostró una tarjeta con la palabra «Guadalupe», sin coincidencia exacta normalizada desde la extracción. El lector conservó esa observación y el clasificador recibió cero identidades exactas. No hay evidencia de que se perdiera una coincidencia. Se corrige la interpretación anterior: Guadalupe queda sin verificar hasta cotejar la tarjeta o validar un alias. Ninguna corrida acreditó una ausencia ni sustituyó el acceso automático al Ordo.

## Orden de implementación

| Trabajo | Responsable sugerido | Entregable y criterio de aceptación |
| --- | --- | --- |
| **1. Diagnosticar el acceso de lectura** | `agente-panel-admin` | Probar el acceso desde una sesión autorizada y comparar la misma ruta en Actions. Registrar si carga el formulario, si el login confirma la sesión y si se abren ambos módulos. Etiquetar el fallo por etapa con códigos HTTP o motivos categorizados. Redactar credenciales, cookies, URLs con parámetros sensibles y contenido del panel. Si el acceso requiere una red específica, pedir al administrador un canal autorizado antes de programarlo allí. |
| **2. Validar búsquedas del catálogo** | `agente-panel-admin` | Confirmar cómo funcionan la búsqueda y la paginación reales en cada módulo. Buscar por cita completa y por identidad de santo. Probar una coincidencia conocida, una ausencia conocida y una búsqueda ambigua. Acreditar el final de la búsqueda por un cero explícito de la interfaz, un total reconciliado u otra señal de cobertura validada. Si solo se obtiene un listado parcial, distinguir candidatos observados de resultados confirmados. |
| **3. Asegurar las referencias por fecha** | `agente-evangelio-ordo-cec` y `agente-santoral-aci` | Obtener y registrar citas y candidatos para las tres fechas móviles, con fuente y fecha de consulta. Para Ordo, identificar una vía autorizada desde el entorno elegido. Cuando el Ordo falle, usar el Evangelio diario de la CEC si la fecha y la cita se pueden contrastar con una referencia oficial aplicable a Colombia. Si falta esa evidencia, conservar el caso `sin_verificar`. |
| **4. Integrar el informe de tres días** | `orquestador-dios-hoy` y `agente-github-actions` | Reutilizar `scripts/alarma_dios_hoy.py` y el contrato `dios_hoy.alarma.v1`. Entregar un resumen por fecha con cita, santos, estado por registro y motivo de bloqueo cuando aplique. Separar los pendientes editoriales de los fallos técnicos en el estado de la ejecución. Mantener los IDs internos y los datos del panel fuera del resumen público. Validar el PR con una corrida real de solo lectura antes de activar la programación. |
| **5. Añadir correo por API** | `agente-github-actions` | [Gmail API con OAuth de solo envío](#configuración-propuesta-de-gmail): el aviso editorial ficticio llegó al buzón piloto. Persistencia y reintento comprobados con datos simulados. Pendientes: validación con revisión real, remitente y buzón institucionales y canal independiente para fallos del correo. |
| **6. Validar y decidir la ampliación** | `agente-qa-auditoria` y `orquestador-dios-hoy` | Repetir la corrida para confirmar que respeta la misma ventana y el estado de avisos. Cubrir éxito, ausencia comprobada, coincidencia ambigua, catálogo parcial, fallo de login, fallo de Ordo, ausencia legítima de santo en ACI y fallo de entrega. Registrar la evidencia y los pendientes en `docs/TODO.md`. Evaluar cinco o siete días después de validar el alcance inicial. |

Para validar el cotejo en un entorno privado, usar `--cec` con la salida JSON del lector CEC y `--ordo-snapshot` con citas contrastadas y `verified_on` igual a `--as-of`. El [JSON histórico del piloto](examples/ordo_alarma_2026-12-10_a_12.json) muestra la estructura. En Actions se puede proporcionar un respaldo público nuevo en `ordo_snapshot_json` (sin credenciales ni datos del panel). No se reutiliza el respaldo histórico. Sin la copia del Ordo solo se aceptan entradas que cumplan la regla de respaldo independiente descrita arriba.

Para la primera revisión del panel se puede usar el equipo local con una sesión autorizada, sin esperar el correo. Para la operación programada, preferir un entorno que pueda consultar las fuentes de forma autorizada. Si se necesita infraestructura propia, evaluar un entorno aislado o un repositorio privado. El repositorio actual es público. [Guía de GitHub sobre runners propios](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/manage-access)

## Decisión sobre el correo

**Diseño de avisos al buzón.** Preparar un informe agrupado con fecha, cita o nombre, estado y enlace al módulo del panel cuando corresponda. Separar faltantes y ambigüedades confirmados de los días listos para armar y los fallos técnicos. Una corrida incompleta conserva los resultados sanos y explica qué quedó `sin_verificar`; una corrida verificada sin pendientes lo confirma. Sigue pendiente acordar un canal independiente para fallos del propio correo.

### Detalle de días creados en el correo

**Opción A acordada.** Mostrar el resultado en la vista privada al terminar cada fecha.
No enviar un segundo correo. Incluir «Días creados y verificados» en el siguiente
informe diario, aunque una fecha ya haya salido de la ventana. Conservar el resultado
mínimo en privado, separado de las aprobaciones que caducan a medianoche. Si se omite
el informe o Gmail no acepta el envío, conservarlo para el próximo aviso permitido.
Marcar solo los resultados incluidos en el envío aceptado para no repetirlos.

Ordenar las altas por fecha. Indicar un enlace al día si existe uno estable sin parámetros sensibles. Mostrar en líneas separadas los valores **releídos del panel**: título del día; fecha; evangelio (nombre visible y cita completa verificada); santo o plantilla (nombre visible); color aplicado (indicar si se seleccionó o fue el valor por defecto); autor; y texto visible de la reflexión que se guardó. En el alta inicial, la reflexión debe ser `Reflexión del día:`. No sustituir la relectura por los valores que se intentó guardar ni incluir IDs internos, credenciales, HTML del editor, biografía o texto completo del Evangelio.

Formato de cada bloque (plantilla, no un alta real):

```text
Día creado y verificado: [fecha]
Título del día: [título mostrado en el panel]
Fecha: [fecha releída]
Evangelio del día: [nombre visible] ([cita completa])
Santo del día: [nombre visible]
Color del día: [color aplicado] ([seleccionado | por defecto])
Autor: [nombre visible]
Reflexión del día: «[texto visible guardado]»
Ver día: [enlace, si está disponible]
```

Un registro que ya existía no se cuenta como creado. Si falta confirmar un campo o el guardado no coincide con lo esperado, ubicarlo en «Guardados sin confirmar» con la fecha, el campo y el motivo; cuando se hayan podido leer ambos valores, mostrar esperado y observado. No presentarlo como alta verificada ni repetir el guardado automáticamente sin comprobar si el día existe. El correo simulado debe cubrir un alta completa, un color por defecto, una diferencia o lectura incompleta y una repetición sin altas nuevas.

### Opciones de envío

**Primera opción: Gmail API.** Autorizar `gmail.send` para una cuenta remitente, idealmente dedicada a avisos. Google limita el token a enviar correo en nombre de esa cuenta. El destinatario se fija en la configuración del workflow. El alcance de Google por sí solo permite enviar a cualquier destinatario. Para una restricción exigible incluso si el token se copia, haría falta un servicio intermediario que custodie la credencial y valide la lista de destinatarios. Si el correo solo debe llegar a Gmail, un proveedor transaccional puede entregarlo allí sin autorizar la cuenta receptora. [Permisos de Gmail API](https://developers.google.com/workspace/gmail/api/auth/scopes)

**Alternativa: correo transaccional.** Usar un proveedor HTTPS aprobado por la Diócesis. Si se evalúa Resend, verificar un dominio o subdominio autorizado y crear una clave restringida a envíos, idealmente limitada a ese dominio. En este caso la credencial sería `ALARMA_EMAIL_API_KEY`. [Permisos de claves](https://resend.com/changelog/new-api-key-permissions) · [Verificación de dominio](https://resend.com/docs/dashboard/domains/introduction)

**Alcance de la contraseña de aplicación.** El prototipo la usa para SMTP. Google permite usar este tipo de contraseña también en clientes de lectura cuando están habilitados los protocolos y la política de la cuenta lo permite. El nombre puesto al crear la contraseña sirve para identificarla y revocarla. No le asigna un permiso de solo envío. Guardarla en GitHub Actions limita su disponibilidad, pero no cambia lo que autoriza en Google. [Contraseñas de aplicación](https://support.google.com/accounts/answer/185833?hl=es) · [Acceso de clientes de correo](https://support.google.com/mail/answer/7126229?hl=en)

### Configuración propuesta de Gmail

1. **Cuenta remitente.** Elegir la cuenta Gmail o Google Workspace que enviará los avisos. En [Google Cloud Console](https://console.cloud.google.com/), crear el proyecto `Dios Hoy - Alarma editorial` y habilitar **Gmail API**. La persona que recibe el correo solo aporta su dirección. [Inicio rápido de Gmail API](https://developers.google.com/workspace/gmail/api/quickstart/python)
2. **Pantalla de consentimiento.** En **Google Auth Platform → Branding**, poner el nombre de la alarma y un correo de contacto. En **Audience**, usar **Internal** si el proyecto y el remitente pertenecen a la misma organización de Google Workspace. Para una cuenta personal, usar **External**, añadir la cuenta remitente en **Test users** y probar en **Testing**. Para operación diaria, resolver el estado **In production** y las condiciones de consentimiento o verificación aplicables. Google indica que el token de renovación de una app externa en **Testing** con este permiso vence a los siete días. [Pantalla de consentimiento](https://developers.google.com/workspace/guides/configure-oauth-consent) · [Vigencia de tokens](https://developers.google.com/identity/protocols/oauth2)
3. **Permiso y cliente.** En **Data Access → Add or remove scopes**, añadir solo `https://www.googleapis.com/auth/gmail.send`. En **Clients → Create client**, crear un cliente de tipo **Desktop app** para la autorización inicial desde el equipo local. Descargar su JSON y mantenerlo fuera del repositorio. [Permisos de Gmail API](https://developers.google.com/workspace/gmail/api/auth/scopes) · [Cliente de escritorio](https://developers.google.com/workspace/gmail/api/quickstart/python)
4. **Autorización inicial.** El comando de abajo abre el consentimiento en el navegador. El dueño del remitente aprueba `gmail.send` y el comando obtiene el token de renovación. Escribe un archivo privado con permisos `0600` y evita imprimir su contenido. `output/` está ignorado por Git. En una renovación, usar una ruta de salida nueva para preservar el archivo anterior hasta verificar la nueva autorización. [OAuth para apps de escritorio](https://developers.google.com/identity/protocols/oauth2/native-app)
5. **Secrets y variables de Actions.** El entorno `alarma-correo` ya está creado y su política permite únicamente `main`. Cargar los valores con GitHub CLI o desde la configuración del entorno después del consentimiento. [Entornos de Actions](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

| Nombre | Dónde se configura | Valor esperado |
| --- | --- | --- |
| `ALARMA_GMAIL_CLIENT_ID` | Variable del entorno | ID del cliente OAuth creado en Google Cloud. |
| `ALARMA_GMAIL_CLIENT_SECRET` | Secret del entorno | Secreto del mismo cliente OAuth. |
| `ALARMA_GMAIL_REFRESH_TOKEN` | Secret del entorno | Token de renovación obtenido en la autorización local de la cuenta remitente. |
| `ALARMA_EMAIL_FROM` | Secret del entorno | Dirección de la cuenta que autorizó la app. |
| `ALARMA_EMAIL_TO` | Secret del entorno | Buzón editorial donde deben llegar los avisos. |

6. **Prueba de entrega.** El job de correo renueva el token y envía por `users.messages.send`. Ejecutar un aviso simulado al buzón autorizado y confirmar que se recibió. Registrar el resultado en Actions. Si se revoca la autorización o falla la renovación, registrar un fallo de entrega. La operación necesita un canal independiente si se quiere avisar de la caída del propio correo. [Método de envío](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send)

**Incidencias de Gmail.** La alarma prueba hasta tres veces la renovación ante fallos transitorios y el envío ante un rechazo explícito HTTP 429. Respeta `Retry-After`; si Gmail pide más de 30 segundos, termina con un diagnóstico en vez de insistir. Un token rechazado exige reautorizar. Si la conexión se pierde durante el envío, Gmail devuelve un error de servidor o no confirma la aceptación, el job falla y registra los avisos afectados como «envío no confirmado» en el caché de recibos. Un reinicio que recupere ese caché no repite esos mismos avisos: el responsable debe comprobar el buzón y resolver la incidencia antes de reenviar. El caché no garantiza una entrega única si se pierde o si el runner se cancela antes de guardarlo. El resumen de Actions distingue el fallo del correo del de la revisión. [Errores y reintentos de Gmail](https://developers.google.com/workspace/gmail/api/guides/handle-errors)

**Contenido del aviso técnico.** Indica la ventana solicitada en Bogotá, el resultado de cada etapa, el número de intentos y el último motivo permitido (por ejemplo, `http_403` o `tiempo_agotado`). Si hay un informe válido, desglosa lo que quedó sin verificar por fecha y módulo, agrupa los casos por motivo e indica si faltó acreditar la cobertura del catálogo. Si no se pudo construir el informe, conserva la ventana y los estados de las etapas y explica que no permite confirmar ausencias. Adjunta el enlace de Actions. No incluye IDs del panel, nombres de los registros sin verificar, logs crudos ni credenciales. Los faltantes confirmados se mantienen en una sección editorial separada.

**Confirmación sin pendientes.** En modo manual `avisos` desde `main`, una revisión exitosa, verificada y sin faltantes ni ambigüedades produce un correo con la ventana de fechas. Se registra una confirmación por fecha base y extensión de la ventana. Si se restaura el recibo, relanzar la misma ventana no vuelve a enviarla. Un informe parcial no genera una confirmación sin pendientes. El modo `solo_resumen` no usa Gmail y sigue siendo el predeterminado. No se activa un horario.

El paso de entrega de Actions utiliza `scripts/alarma_correo.sh`. La prueba de integración ejecuta ese mismo script y el programa real de informes, con un sustituto local del transporte de Gmail. Comprueba la confirmación sin pendientes, el diagnóstico con faltantes confirmados, la deduplicación y el modo sin correo. No prueba la recepción en Gmail ni requiere credenciales.

Para autorizar desde la raíz del repositorio con el JSON descargado desde Google Cloud:

```bash
python3 -m venv .venv/gmail-alarma
.venv/gmail-alarma/bin/python -m pip install google-auth-oauthlib==1.5.0
mkdir -p output/alarma
.venv/gmail-alarma/bin/python scripts/gmail_alarma.py autorizar \
  --cliente /ruta/al/client_secret.json \
  --salida output/alarma/gmail-oauth.private.json
```

Para verificar el envío por separado de la lectura del panel, cambiar las direcciones del ejemplo por la cuenta que autorizó el permiso y el buzón autorizado:

```bash
.venv/gmail-alarma/bin/python scripts/gmail_alarma.py prueba \
  --credenciales output/alarma/gmail-oauth.private.json \
  --remitente remitente@ejemplo.org --destinatario editorial@ejemplo.org
```

### Prueba manual en GitHub Actions

1. Incorporar a `main` solo el workflow `diocesis-alarma-correo-prueba.yml` y el script de Gmail. No hace falta fusionar la alarma editorial. GitHub requiere que el archivo exista en la rama predeterminada antes de habilitar el disparador manual. [Ejecución manual de workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
2. Configurar los cinco valores de la tabla anterior en el entorno `alarma-correo`, no como secrets generales del repositorio. Para el piloto, el usuario autorizó usar su cuenta personal como remitente y destinatario. No guardar su dirección ni sus credenciales en Git.
3. En **Actions → Dios Hoy - Prueba de correo → Run workflow**, seleccionar `main`, marcar `confirmar` y lanzar la prueba. Verificar que se ejecutó el job `correo`, que aparece `prueba_enviada` y que llegó el mensaje con el asunto **Dios Hoy | Prueba de correo**. La aceptación de la API por sí sola no confirma la recepción.

La prueba no tiene disparadores por horario ni por `push`, no consulta el panel, el Ordo ni ACI Prensa y no publica contenido. La alarma del borrador se deja también sin horario ni disparador por `push`. Las corridas fallidas anteriores en esa rama se dispararon por cambios en Git y quedaron en rojo por datos no verificados del Ordo y del panel. El job `correo` se omitió. El workflow del video se mantiene sin cambios.

**Resultado local (9 de diciembre de 2026).** La cuenta personal autorizó `gmail.send`, Gmail aceptó el mensaje de prueba y el destinatario confirmó la recepción. Si Python en macOS no encuentra su almacén de certificados, usar el paquete `certifi` instalado en el entorno virtual. Ante un fallo en la renovación por este motivo, ejecutar de nuevo la prueba con `SSL_CERT_FILE="$(.venv/gmail-alarma/bin/python -m certifi)"` antes del comando, sin desactivar la validación TLS.

**Resultado en Actions (9 de diciembre de 2026).** Se fusionó solo el [PR #2](https://github.com/gpersal/diocese-automation/pull/2). Se configuró la cuenta piloto como remitente y destinatario en el entorno `alarma-correo`, restringido a `main`. La [corrida manual](https://github.com/gpersal/diocese-automation/actions/runs/48395624317) comenzó a las 15:15 de Bogotá, ejecutó únicamente el job `correo`, terminó en `success` y registró `prueba_enviada`. El destinatario confirmó la recepción a las 15:16. El canal de correo quedó validado con un mensaje de prueba, no con un aviso editorial real. El [PR #1](https://github.com/gpersal/diocese-automation/pull/1) sigue en borrador y los avisos diarios no se activaron.

**Recepción del aviso editorial ficticio (9 de diciembre de 2026).** El caso `editorial_simulado` de la prueba separada se publicó en `main` con autorización expresa. La [ejecución manual](https://github.com/gpersal/diocese-automation/actions/runs/48437666041) registró `prueba_editorial_aceptada` en el primer y único intento. Una captura del buzón piloto confirmó que llegó a «Recibidos» a las 19:12 (Bogotá). El PR #1 usa el mismo formateador; la prueba no consultó el panel ni valida el acceso al Ordo. El envío con datos reales y los avisos diarios siguen pendientes.

### Cambio de responsable o remitente

- **Cambio de responsable editorial.** Para el aviso, actualizar `ALARMA_EMAIL_TO` en el entorno `alarma-correo`. Si se habilita la revisión privada, actualizar también Access y `REVISION_EDITORES`, retirar el acceso anterior y probar con la nueva dirección individual. Reenviar el correo no transfiere la autorización.
- **Cambio de cuenta remitente.** Autorizar `gmail.send` con la nueva cuenta, usando una ruta privada de salida distinta, y probar el envío localmente. Sustituir `ALARMA_EMAIL_FROM` y `ALARMA_GMAIL_REFRESH_TOKEN`. Si se usa otro cliente OAuth, actualizar también `ALARMA_GMAIL_CLIENT_ID` y `ALARMA_GMAIL_CLIENT_SECRET`. Después de verificar el envío con el nuevo remitente, revocar el acceso de la cuenta anterior si ya no se usa.
- **Para producción.** El piloto usa la cuenta personal autorizada, pero para la operación diaria se recomienda una cuenta de envío dedicada, administrada por la Diócesis. Si existe Google Workspace, alojar el proyecto OAuth y la cuenta en su organización. Designar por separado el buzón o grupo editorial que recibe los avisos. No registrar direcciones personales ni credenciales en el repositorio.

**Vigencia.** La caducidad de siete días se aplica a OAuth **External** en **Testing** con permisos como `gmail.send`. Una app **Internal** carece de ese plazo fijo. El token de acceso es de corta duración y el job obtiene uno al enviar. El token de renovación puede quedar inválido si se revoca la autorización, cambia la contraseña del remitente, pasan seis meses sin usar el token, vence un consentimiento temporal o cambian las políticas de Workspace. Si Google devuelve `invalid_grant`, repetir la autorización y sustituir el secret. [Vigencia de tokens de Google](https://developers.google.com/identity/protocols/oauth2#expiration)

### Si Google solo permite usuarios de prueba

Abrir **Google Auth Platform → Audience** en el proyecto al que pertenece el `client_id` de la solicitud. Para el cliente descargado durante el piloto se verificó localmente que el proyecto es `dios-hoy-alarma-editorial` y que el cliente coincide con el de la pantalla de error. La propiedad del proyecto de Google Cloud y la autorización OAuth de una cuenta son permisos distintos.

- Si **Audience** muestra **External / Testing**, agregar la cuenta remitente exacta en **Test users**, guardar y reiniciar el comando `autorizar`. El token de esta prueba vence a los siete días. Para el uso institucional continuo, confirmar que el proyecto pertenece a la organización de Workspace y configurar **Internal** si corresponde.
- Si **Audience** muestra **Internal**, verificar la organización dueña del proyecto y seleccionar en el navegador la cuenta remitente que pertenece a ella. Cerrar la solicitud anterior y generar una nueva. Los proyectos internos carecen del estado **Testing**. Si el navegador devuelve `org_internal`, comprobar la pertenencia a la organización. Si devuelve `admin_policy_enforced`, pedir al administrador de Workspace que revise el cliente OAuth y el permiso `gmail.send` en **API Controls**.
- Si solo se dispone de una cuenta personal y será la única remitente, Google también documenta el modo **Personal** para proyectos nuevos. La autorización se limita a la cuenta creadora y carece del límite de siete días de **External / Testing**. El proyecto existente tendría que sustituirse en ese caso.

Guardar en el diagnóstico solo el código breve del error o una captura de **Audience** con los datos privados ocultos. El consentimiento sigue pendiente hasta que el comando local confirme que guardó la autorización. [Audiencia de Google Auth Platform](https://support.google.com/cloud/answer/15549945?hl=en-MC) · [Códigos de error](https://support.google.com/accounts/answer/16668185)

## Criterio de cierre del prototipo anterior

La revisión queda validada cuando una corrida real obtiene un resultado sustentado por fecha y por tipo de registro para los tres días. Una ausencia requiere evidencia de cobertura. Un fallo de origen o acceso queda `sin_verificar` con motivo explícito y mantiene el piloto pendiente de validación. La alarma queda operativa cuando, además, se verifica la recepción del aviso en el buzón designado. El Orquestador reporta ambos estados por separado.

## Encargo histórico para el Orquestador

> Toma la unidad `alarma_dios_hoy` registrada en `docs/agentes/MATRIZ_EJECUCION.md` y usa este plan como alcance. Parte del PR #1 y del resultado del piloto de diciembre. Prioriza el diagnóstico del panel y la verificación de las fuentes para tres fechas móviles. Conserva los resultados parciales y trabaja el canal de entrega con una muestra independiente. Entrega el reporte por fecha, la evidencia redactada del acceso, las pruebas de la clasificación y el siguiente paso concreto por cada bloqueo. Valida primero la operación de solo lectura. Deja el guardado de «Dios Hoy» y la generación de contenido para las etapas siguientes.
