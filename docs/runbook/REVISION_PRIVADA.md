# Revisión privada de Dios Hoy

**Fase 2.** En producción, «Confirmar y crear» solicita el armado a GitHub. La interfaz no tiene
credenciales del panel, acceso a Browser Run, envío de Gmail ni cron. Se puede probar sin
cuenta de Cloudflare en el emulador. Desde el 18/12/2026 está habilitada la
[entrega diaria](#producción) a una bandeja distinta de las de ensayo.

## Acceso y variantes

Iniciar desde el enlace del último correo, no desde una devolución de GitHub.
La autorización en curso dura cinco minutos; la sesión de revisión, treinta.
Un retorno antiguo no debe cerrar una sesión válida. Si no hay una revisión
firmada vigente, volver al correo. No compartir códigos ni URL de retorno.

La temporada del Evangelio se lee del sufijo de su cita, no de la imagen ni
de la plantilla del santo. Comparar el pasaje completo aun cuando ya no exista
la referencia anterior. Mantener la cita literal y exigir nueva aprobación
si cambia la ficha. No elegir arbitrariamente entre varias variantes del tiempo.

## Guardado sin confirmar

No repetir el trabajo en Actions. Abrir la revisión vigente, pulsar «Verificar
de nuevo» y esperar. Se envía una orden de lectura, nunca una orden de alta.
Si existe se muestra lo observado; si falta se contrasta el catálogo actual.
Si no se acredita la ficha o la fecha, mantener el bloqueo. Para crear se
requiere siempre una nueva aprobación explícita y otro control de fecha libre.
En los domingos de Navidad revisar la plantilla en la miniatura. Una nueva
ficha se presenta como diferencia, no hereda la autorización de la anterior.

## Si la comparación aparece sin botones

La verificación actualiza solo la ficha elegida y la del santo o plantilla.
No comparar la unicidad de la referencia nueva contra variantes no actualizadas
del correo: si solo cambia el espaciado puede haber una colisión aparente.
Conservar la propuesta original para comparar, bloquear el identificador elegido y
exigir la versión nueva. No quitar la comprobación de unicidad del catálogo vivo.
Una comparación no equivale a una orden de creación.

## Red del ejecutor

El 22/12/2026 a las 12:40 y 12:41 de Bogotá, [principal y respaldo](https://github.com/gpersal/diocese-automation/actions/runs/51125704259)
usaron AWS us-west-2. Ambos agotaron 15 s en conexión TCP después de DNS,
antes de TLS, HTTP o credenciales. A las 12:48 [el mismo código en Azure](https://github.com/gpersal/diocese-automation/actions/runs/51127560601)
recibió HTTP 200 en 251 ms. En 13 sondeos del 17 al 22 hubo 5 fallos de 6
en AWS y 0 de 7 en Azure. [AWS también funcionó](https://github.com/gpersal/diocese-automation/actions/runs/50619465224).
No demuestra bloqueo ni fallo de la VM. Correlacionar los horarios con el
alojamiento; registrar tiempos por fase, familia IP y error sin datos privados.

Según [GitHub](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners),
Ubuntu estándar gratuito usa asignación automática entre nubes. Windows se aloja
en Azure. [windows-2025 es estándar en repositorios públicos](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
Desde el 22/12/2026, crear y respaldo de diocesis-armar.yml usan windows-2025
(4c0a430). No se cambian la alarma de lectura ni el video. En la
[simulación](https://github.com/gpersal/diocese-automation/actions/runs/51132380664),
Ubuntu en AWS generó el JPEG de referencia. Azure southcentralus y eastus
pasaron 13 pruebas cada uno, con Node 22, Chromium sin acceso al panel,
formulario interceptado, controles de envío y relevo simulado. El JPEG sintético
coincidió byte a byte. No se probó la red del panel ni un alta real.
Repetir desde Actions > Armado simulado sin credenciales > Run workflow en main.
Los dos trabajos de prueba son independientes, no dos órdenes editoriales.
Si hay incompatibilidad, revertir solo ambos runs-on a ubuntu-24.04.
Azure no garantiza región, IP fija ni conectividad.
No repetir automáticamente tras una escritura incierta.

## Lectura de la barra de fechas

La marca lateral (inferior en móvil) y el texto indican el estado. Verde:
disponible con casilla o creado y verificado con marca de aprobación. Azul:
ya existe. Ámbar: requiere revisión o elección humana. Rojo: fallo o resultado
incierto. El reloj turquesa indica verificación sin alta; el violeta, orden
de armado confirmada. La etiqueta distingue cola, ejecución y respaldo.
En cola no significa creado. La consulta del estado no envía otra orden.

Al elegir una variante, el Evangelio y el santo o plantilla vuelven a dos
columnas en escritorio. «Cambiar evangelio» permite comparar de nuevo antes
de enviar y retira esa fecha de la selección múltiple para evitar un envío
accidental. Una elección ya enviada queda vinculada a la ficha comprobada.

## Si falla la conexión del armado

En la misma ejecución de GitHub, el trabajo `crear` puede ceder una sola vez
al trabajo `respaldo` si el sondeo transitorio no obtiene respuesta HTTP o
si falla por red la navegación inicial al formulario. No se vuelve a enviar
el correo ni se consulta el Ordo. La bandeja valida la firma, la orden y la
ejecución; el relevo no amplía los 15 minutos para tomar la orden. No hay
relevo por rechazo HTTP, desafío, envío de credenciales ni después de acceder.

Durante el relevo, esperar el resultado. Si figura «no se envió el alta»,
usar «Verificar de nuevo» y revisar antes de volver a confirmar. Si figura
«Guardado sin confirmar» o «Sin resultado», comprobar primero el panel.
No relanzar el workflow manualmente. Las órdenes antiguas no reciben diagnósticos
retroactivos. Un respaldo omitido es normal si no fue necesario el relevo.

## Qué ve la persona responsable

1. Abrir «Revisar y seleccionar días» en el correo e ingresar con la cuenta de GitHub asociada al destinatario.
   El enlace no aprueba nada. Elegir una de las siete fechas de Bogotá. Se muestra si
   el día existe, qué tiene asignado y qué fichas hay en el catálogo. La información es
   la de la última lectura, no una nueva consulta al panel.
2. Comparar título, fecha, color, Evangelio con cita literal, santo, autor y marcador de
   reflexión. Las miniaturas proceden de la ficha existente en el panel, no de una
   búsqueda de imágenes externas. Su ausencia se indica; no se exige el logo actualizado.
   «Ver ficha en el panel» abre otra pestaña sin seleccionar ni guardar. El panel
   puede pedir su propia sesión. Si no se observó un enlace de detalle, se abre el
   catálogo. El Ordo se enlaza al calendario porque el detalle no identifica la fecha
   en su URL. ACI enlaza sus fichas verificadas o el santoral del mes como alternativa.
3. La ficha única se presenta directamente. Si hay una etiqueta de tiempo, aplicar las
   [reglas de variantes](../specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales).
   Si hay varias opciones compatibles, elegir una comparando las imágenes. No hay
   preselección entre varias. Con evidencia incompleta o un día ya existente no se aprueba.
4. Marcar fechas o usar **Seleccionar todos los listos**. Al inicio no hay selección.
   La selección general excluye las fechas bloqueadas, aprobadas, sin variante elegida
   o apartadas con **Dejar pendiente**. Una pendiente se puede marcar individualmente.
   Cambiar la variante desmarca ese día. **Revisar selección** muestra el detalle de
   las fechas elegidas; **Revisar esta fecha** permite confirmar solo una.
   **Volver** no aprueba. **Confirmar N fechas** registra una decisión por fecha con
   identidad, hora, versión y huellas de las fichas. Si una fecha cambió o está repetida,
   no se acepta ninguna de esa solicitud; recargar y revisar antes de volver a intentar.
   En el piloto sin publicación esto no modifica el panel. En producción,
   **Confirmar y crear** autoriza una orden para las fechas elegidas. Si durante
   la revisión alguien creó una, «Ya existe · sin cambios» significa que se
   omitió sin editarla. No certifica que las fichas coincidan con la propuesta.
5. Una fecha confirmada no se puede volver a confirmar en esa versión. Una versión posterior
   invalida la anterior, incluso en pestañas abiertas. A medianoche de Bogotá caduca la
   revisión y se programa el borrado del lote y las decisiones temporales. No hay historial
   editorial permanente. No reutilizar aprobaciones de esta prueba para publicar en el futuro.

El escritor consume una aprobación una sola vez. Revisa el calendario, las fichas
y el resultado tras guardar. Nunca afirmar «día creado» con la sola confirmación.

## Comparar al confirmar (activo desde el 21/12/2026)

Si el día existe, la bandeja presenta el título, color, cita, santo o plantilla,
autor y reflexión que se pudieron leer. «Sin verificar» no significa vacío.
La reflexión se muestra como texto, con extracto señalado si supera 3000 caracteres.
Estos datos solo viajan a la bandeja privada y caducan con ella. No se edita el día.

Para una fecha libre, elegir primero la variante y pulsar **Verificar de nuevo**.
Se consulta el panel en GitHub sin solicitar alta ni repetir el Ordo. Comprobar
no equivale a confirmar. También se vuelve a cotejar al confirmar directamente.

Si se identifica la misma ficha con cambios, la bandeja muestra la versión
del correo y la actual, con categorías (cita, título, nombre, miniatura, texto
visible). El enlace abre la ficha actual, no una copia histórica. Revisar el
texto allí. Volver a confirmar expresamente
la nueva versión en la misma bandeja, sin esperar otro correo. Si vuelve a cambiar,
se pide otra aprobación. Una pestaña desactualizada no puede aprobar esa versión.

**Selector tras verificar (interfaz diaria).**
En una fecha libre, si aparecen varias fichas verificables de la misma cita,
la comparación superior permanece fija. En «Evangelio del día», el selector
actualiza la miniatura inferior, el título, la cita literal y el enlace.
Una coincidencia única con el sufijo del tiempo se recomienda sin ocultar
las alternativas. Sin coincidencia única, elegir expresamente si no se
conserva una decisión previa vigente. No se ofrece búsqueda libre: si ninguna
sirve, dejar sin confirmar. La selección local no guarda el día. Revisar el
resumen antes de confirmar. El correo no se regenera.

Límites: hasta seis variantes por fecha; si no se pueden validar todas las
fichas necesarias, no forzar el alta. El lector comparte el presupuesto de
21 rutas y 65 segundos entre las fechas. No habilita editar días existentes.

Si no se acredita identidad, unicidad, imagen o contenido, verificar de nuevo;
no sustituir por otra ficha. Si se eliminó la ficha, hace falta otra propuesta.
La huella se obtiene del texto del artículo o contenedor de la ilustración,
sin navegación, botones, horas ni indicadores de estado. No usar todo el
contenido de la pantalla: en la prueba del 21/12 varió en tres de seis fichas
sin cambios en las miniaturas. Al modificar el lector, releer cada ficha dos
veces y comprobar que cambia la huella si se edita el texto, no si cambia el
entorno. No incluir texto de fichas en informes públicos.
La comparación de JPEG no certifica la identidad del archivo original.

## Qué se conserva y qué se publica

- El [resumen de Actions](../../scripts/alarma_operativa.py) del repositorio público es el
  diagnóstico del trabajo: fechas, fuentes y sus citas/nombres públicos, conteos, estados y
  fallos. No es el correo ni la página de la Diócesis. No colocar allí el catálogo, las
  miniaturas, la decisión, los identificadores internos ni credenciales. El correo tiene
  su propio control independiente.
- Con `REVISION_PRIVADA=1`, [el productor](../../scripts/alarma_revision.py) extrae solo la
  ventana y los candidatos pertinentes. Usa huellas que incluyen ID, campos e imagen.
  Solo la entrega privada incluye las rutas de detalle observadas, que contienen el
  identificador de la ficha. No se incluyen en Gmail ni en el resumen público.
  Limita el lote a 900 000 bytes. El temporal del runner
  tiene modo 0600, se elimina tras la entrega y no se sube como artefacto.
- [El lector](../../scripts/panel_index_playwright.mjs) reutiliza el listado y la
  sesión de solo lectura. Seleccionar las fichas después de terminar la búsqueda
  dirigida: esta puede resolver cuál santo es elegible. Para obtener la huella
  aunque ya haya foto en el listado, abrir el enlace de detalle de cada ficha
  seleccionada una sola vez, con prioridad para variantes, máximo 21 rutas y 65 s
  en total. Exige la ruta exacta, una ilustración visible en una figura del contenido
  principal y concordancia con el título. No abre edición ni busca enlaces de medios.
  Las miniaturas JPEG miden como máximo 320 x 200 y ocupan hasta 48 000 caracteres.
  Los conteos de miniaturas en Actions no prueban que el destinatario haya abierto
  la vista. Si varias variantes no tienen todas sus fotos, no se permite elegir.
- En el entorno protegido del correo, [la vinculación](../../scripts/alarma_revision_enlace.py)
  envía a `/api/destinatario` una huella de la ejecución y la dirección normalizada,
  no la dirección en claro. Es un dato privado, no una clave de acceso. El servicio
  vincula una sola vez a la dirección configurada. Solo la cuenta de GitHub asociada
  a esa dirección puede leer el lote y confirmar fechas.
  El enlace contiene únicamente la versión de la revisión; no hay información del panel,
  tokens ni identificadores de fichas. No abre una semana distinta si caducó.
- La [vista](../../cloudflare/revision/worker.mjs) conserva una sola semana por bandeja en
  un Durable Object con SQLite. Valida la fecha local y versiones crecientes de Actions. Las escrituras
  de decisión se serializan allí y no cambian la web de la Diócesis. El navegador no decide
  qué propuesta es válida. No hay caché compartida ni enlaces de aprobación por GET.

## Preparar el acceso

### Piloto aislado con GitHub

Procedimiento histórico. El hostname que se usó en diciembre ahora sirve la revisión
diaria. Para nuevos ensayos usar el emulador o un destino distinto con su propia OAuth
App. No cargar muestras, cambiar el retorno ni retirar la ruta del servicio diario.

El inicio de sesión sustituye a Cloudflare Access. No requiere dar de alta Zero Trust,
instalar una GitHub App, acceder al repositorio ni cambiar los permisos de Gmail.
La cuenta de GitHub del responsable se asocia explícitamente con el buzón destinatario;
no se busca el correo en el perfil de GitHub.

Solo para conservar una muestra ya cargada durante una prueba de lectura,
`REVISION_SAMPLE_RUN` identifica la muestra en la bandeja `dios-hoy`. Su enlace
conserva las decisiones anteriores. Las nuevas entregas van a `dios-hoy-lectura`
y no pueden usar el identificador reservado. No configurar esta variable en
producción. Para un ensayo aislado, retirar el secreto temporal de Actions y
rotar la clave de entrega del piloto tras vincular al destinatario. No cambiar
la clave de sesión: el editor sigue entrando con GitHub y no necesita introducir
la clave de entrega.

1. Con la cuenta del responsable, [registrar una OAuth App](https://github.com/settings/applications/new)
   dedicada al piloto. Nombre sugerido: **Dios Hoy - Revisión piloto**.
   Homepage: `https://diocesis-revision-prueba.gabrielperdomosalazar.workers.dev`.
   Callback: `https://diocesis-revision-prueba.gabrielperdomosalazar.workers.dev/auth/callback`.
   **Allow wildcard matching** y **Device Flow** desmarcados. **Expire user access tokens**
   marcado si está disponible. Guardar con **Register application**.
2. En **Cloudflare > Workers & Pages > diocesis-revision-prueba > Settings > Variables and Secrets**,
   añadir dos [secretos](https://developers.cloudflare.com/workers/configuration/secrets/):
   `GITHUB_CLIENT_ID` (Client ID) y `GITHUB_CLIENT_SECRET` (Generate a new client secret).
   Desplegar solo en ese Worker. No compartir valores en el chat, registros ni Git.
3. Verificar la configuración del piloto descrita abajo. Antes de abrir su ruta, comprobar
   por un enlace privado de servicio que la API responde 403 sin sesión. Habilitar solo
   el hostname exacto del piloto para probar la redirección; sin vistas previas ni cron.
   Las únicas pantallas públicas son las de acceso y cierre, sin información editorial.
4. Abrir el enlace de la semana ficticia, elegir **Entrar con GitHub** y verificar la
   aplicación y el retorno antes de autorizar. No aceptar permisos de repositorios ni
   de correo. Seleccionar variantes, revisar el grupo y confirmar. Reabrir para verificar
   las decisiones. Cerrar sesión y comprobar que el enlace vuelve a pedir identificación.
   La semana vence a medianoche en Bogotá. Retirar la ruta al concluir el ensayo.
5. Para repetir la carga, generar la semana con [loadWeek](../../cloudflare/revision/carga.fixture.mjs)
   en Chromium **local**, sobre una página vacía. Firmar y vincular las dos entregas.
   Medir en Cloudflare solo CPU por solicitud, ruta sin parámetros, estado y versión.
   No guardar eventos crudos, URLs con códigos, cabeceras ni cookies. Separar siempre
   las medidas del Worker de las del Durable Object y el OAuth simulado del real.

### Si GitHub muestra un 404

Volver al enlace de revisión y pulsar de nuevo **Entrar con GitHub**. No recargar
la URL anterior de GitHub: contiene los parámetros del intento anterior. Confirmar
que el ID corresponde a la OAuth App y que el retorno registrado coincide con el
del piloto. No intercambiar el ID y el secreto. El Worker elimina espacios en
los extremos de ambos valores; si están vacíos o contienen espacios internos,
el acceso queda deshabilitado. No pegar URL de autorización, códigos ni secretos
en incidencias. Un 302 hacia el inicio de GitHub solo acredita la redirección.
Verificar por separado el retorno 303 de `/auth/callback` y la lectura 200 de
`/api/revision` con la cuenta autorizada. Sin sesión, la API debe devolver 403.

### Credenciales y separación de funciones

- Worker: `REVISION_ORIGIN` (origen HTTPS exacto, sin barra final),
  `REVISION_GITHUB_ID` (ID numérico de la cuenta autorizada, no su alias),
  `REVISION_EDITOR` (un único destinatario), los dos secretos de GitHub y dos
  claves aleatorias distintas de 32 bytes cada una, en 64 dígitos hexadecimales
  minúsculos: `REVISION_SESSION_KEY` y `REVISION_DELIVERY_KEY`.
- El [flujo web de GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps)
  usa estado y PKCE S256. El desafío dura cinco minutos. El token solo sirve para
  [consultar la identidad](https://docs.github.com/en/rest/users/users#get-the-authenticated-user);
  no se conserva ni se renueva. La sesión firmada dura 30 minutos, con cookie
  Secure, HttpOnly y SameSite=Lax. Cambiar la cuenta o el buzón invalida la sesión.
  El enlace, el número de revisión y una sesión de otra cuenta no conceden acceso.
- La entrega automática no usa OAuth del editor. Los POST de `/api/semana` y
  `/api/destinatario` llevan el instante Unix en segundos (`X-Revision-Time`, margen
  120 s) y `X-Revision-Signature`: HMAC-SHA256 hexadecimal con la clave de entrega
  como texto sobre instante + salto de línea + URL exacta + salto de línea + cuerpo
  original. El Worker verifica la firma antes de pasar los bytes al Durable Object
  para analizar y validar el lote. La clave de entrega no permite leer ni confirmar.
  La clave de sesión y el secreto OAuth no salen del Worker.

### Producción

**Activa desde el 18/12/2026 a las 19:16 de Bogotá.** La primera entrega ordinaria
corresponde al turno del 19. Se conserva el hostname `diocesis-revision-prueba`
para no cambiar el retorno OAuth ya probado. El nombre es histórico; no es un entorno
de pruebas. Las revisiones del piloto dejaron de ser accesibles desde ese sitio.

1. Para actualizar solo la vista, desde `cloudflare/revision` usar `npm test`,
   `npx wrangler deploy --env diaria --dry-run` y, con autorización, el mismo comando
   sin `--dry-run`. La [configuración diaria](../../cloudflare/revision/wrangler.jsonc)
   usa workers.dev sin previews ni cron. Mantener `REVISION_DIARIA=1` y no configurar
   `REVISION_SAMPLE_RUN`. La bandeja `dios-hoy-diaria` no lee los dos pilotos: un ID
   ficticio mayor que el de Actions podría impedir la entrega por control de versiones.
2. En Actions, `REVISION_ORIGIN` coincide con el origen HTTPS del Worker y
   `REVISION_PRIVADA=1` habilita el enlace. La misma `REVISION_DELIVERY_KEY` se
   configura en el Worker, el repositorio (entrega) y el entorno `alarma-correo`
   (vinculación). Rotar las tres juntas. El destinatario individual `ALARMA_EMAIL_TO`
   debe coincidir con `REVISION_EDITOR`. No reutilizar las claves del video, del
   panel, de Browser Run o del despacho. El paso que envía Gmail no recibe esta clave.
3. **Si el aviso llega sin enlace:** revisar en Actions los pasos «Entregar la semana»
   de la máquina que completó la lectura y «Vincular la revisión» de correo. La entrega
   y la vinculación requieren HTTP 201. Un 403 sin sesión en la API de lectura es
   normal. Un 403 en la entrega requiere revisar origen, firma y hora; en la vinculación
   verificar también el destinatario. Un 409 requiere revisar la versión, no forzarla.
   No volver al Ordo ni reenviar el aviso. Si falta una miniatura, revisar los conteos
   de Actions: primero distinguir filas del listado, fotos del detalle y JPEG producidos.
4. Para suspender solo el botón en las próximas ejecuciones, quitar `REVISION_PRIVADA`
   de Actions. No cambia un enlace ya entregado ni borra la semana vigente. No cambiar
   horarios, `ORDO_CORREO`, reglas de cobertura ni envío único.

## Pruebas sin cuota

Desde la raíz con Python 3.11+, Node 22.12+ y las dependencias de CI:
`npm ci`, `npx playwright install chromium`, `npm ci --prefix cloudflare/revision` y
`npm test --prefix cloudflare/revision`. Se usa Wrangler en modo de empaquetado local,
Miniflare, claves efímeras, respuestas simuladas de GitHub y Chromium local. No se usa
Browser Run. Para generar muestras con datos simulados en `output/playwright/`, anteponer
`REVISION_SCREENSHOTS=1` al último comando. Las pruebas del productor se ejecutan con
`python3 -m unittest discover -s tests -p 'test_alarma_revision.py'`.

## Cuándo repetir

La vista se puede volver a abrir sin volver a gastar navegador. La revisión de datos
nuevos requiere una lectura distinta. La [protección contra repeticiones](ENTREGA_ORDO_CLOUDFLARE.md#revalidación-única-el-mismo-día)
es del proyecto. Una ejecución integral ordinaria por fecha y una revalidación autorizada
solo si aquella terminó en fallo técnico. No equivale a la cuota de la cuenta. Una futura
actualización del panel sin consultar otra vez el Ordo necesitaría conservar el insumo
vigente, separar ese modo del correo y no reutilizar la aprobación de datos anteriores.

### Volver a verificar días registrados

En la revisión vigente, seleccionar la fecha y pulsar «Verificar de nuevo» al pie.
Para días registrados en el correo, «Ya existe» o «Creado y verificado», solo se
consulta el registro. Esperar el resultado y revisar «En el panel en la última
lectura». No vuelve a pedir el Ordo ni permite sustituir fichas. Si el registro
desaparece, la orden sigue siendo de lectura. No confundir con la búsqueda de
variantes para una fecha libre. Una orden en curso no se duplica.

### Referencia de creación

La bandeja conserva por cuenta y fecha título confirmado, color, cita literal,
santo, autor y reflexión inicial de las altas verificadas. La tabla de referencia
es independiente del borrado de la bandeja diaria; no contiene imágenes.
Se recuperan decisiones anteriores solo si aún acreditan creación verificada.
«Ya existe» no acredita autoría. Sin referencia no se infiere una desde el correo.
La consulta muestra hora de respuesta y campos leídos; solo marca diferencias
comprobadas. No compara imágenes, formato ni video. No permite guardar cambios.

## Corregir un día registrado (fase 2)

Verificar de nuevo compara con la aprobación registrada, no con el correo ni con la consulta anterior. No abre el catálogo. Sin referencia original no se presume coincidencia.

Corregir vuelve a consultar el día y las fichas. Elegir una sola operación: título y color; autor y reflexión; santo o plantilla; o evangelio. Revisar cambios muestra los valores anterior y nuevo. Cancelar descarta el borrador visual. Confirmar corrección exige la misma cuenta, versión y una preparación de hasta 15 minutos. Ante caducidad, verificar de nuevo y volver a preparar.

Antes del envío se cotejan identificador, fecha, título, color, Evangelio, santo, autor y reflexión. No se recrea el día ni se eliminan fichas del catálogo. Si la lectura es parcial o cambia un campo, detenerse. Solo un acuse seguido de relectura coincidente actualiza los campos aprobados; si faltaba la referencia original, solo esos campos se pueden comparar. Ante duda verificar, no reenviar automáticamente. Formato observado con tráfico bloqueado; cambio de título y restauración probados con el ejecutor local. El autor y la reflexión se validan contra el documento con formato y video. El texto editable debe ser un único segmento de hasta 320 caracteres. Cambiar el santo usa Agregar Santo sin quitar el anterior primero. Solo se permite reemplazar evangelio con la reflexión inicial estándar sin video. Primero se añade la nueva asociación y se verifican ambas, sus textos y sus identificadores. Solo después se retira la asociación anterior. No es una transacción: si hay un fallo pueden quedar dos. Usar Verificar de nuevo y revisar ambas en el panel; no repetir ni borrar automáticamente. Crear o editar fichas e imágenes corresponde exclusivamente a fase 3.

### Ensayo en formularios reales sin guardar

Mantener bloqueadas las escrituras tras el acceso. Antes de seleccionar archivo o enviar, desconectar el contexto y abortar cada solicitud en la página. Cerrar la pestaña de prueba antes de recuperar la conexión. No conservar cuerpos de solicitudes ni credenciales. El 23 de diciembre se usó como fecha de prueba: los paréntesis activan validación local del título. La edición exige fecha, título, identificador de día y color. El selector no tiene campo oculto. Identificadores comprobados por separado: Verde 1, Morado 2, Rojo 3, Rosado 4, Negro 5, Azul 6, Blanco 7. No inferirlos por posición.

## Revisión visual de fase 3 (prevista, no activa)

Comparar referencia publicada, imagen actual si existe y propuesta. Revisar miniatura y tamaño completo. Comprobar primero borde, esquinas y espaciado contra la plantilla aprobada. Dejar Pascua en revisión: las páginas 24, 25 y 28 no son válidas. Verificar el escudo vigente, la cita literal o nombre, fecha y frase; comprobar que no se recorten y que el texto siga legible. Permitir corregir una capa sin rehacer las demás, regenerar la vista previa y exigir nueva aprobación. Si la ficha se comparte, advertirlo antes de aceptar. APNG no es requisito para la aprobación estática. Ver [especificación](../specs/revision_anticipada_dios_hoy.spec.md#fase-3-originales-editables-por-capas).

## Ensayo desconectado de reflexión

Herramienta de diagnóstico independiente del guardado. Ejecutar desde la raíz con Playwright instalado: `node scripts/ensayo_reflexion.mjs AAAA-MM-DD`. El ensayo combinado requiere una fecha del mes visible con una sola asociación, un video y Lucas 1, 57-66 disponible como alternativa. La prueba de diciembre usa el día 1. Si cambia el calendario ajustar el caso, no relajar las protecciones. Iniciar sesión manualmente en la ventana temporal. No usar una pestaña de trabajo ni copiar la sesión.

El lector abre la fecha en modo lectura; el ensayo desconecta la ventana y bloquea toda petición antes de modificar los controles de prueba. Exige un único segmento editable y compara el documento estructurado completo, salvo el cambio esperado. Se rechazan pérdida de formato, video, texto distinto o autor inesperado. Solo se muestran nombres de campos. Cerrar el navegador sin reconectarlo. Si el ensayo falla, revisar las diferencias sin quitar las protecciones. Antes de habilitar la escritura real, exigir comprobación del identificador de asociación, versión del contenido, aprobación de campos, envío único y relectura de texto, formato y video.

La comparación de asociaciones en desarrollo considera la cita actual y la esperada, y los santos de la fecha, con un máximo de seis vistas por categoría y un aviso si falta cobertura. No tiene permisos para sustituir, agregar ni eliminar asociaciones.
