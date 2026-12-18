# Revisión privada de Dios Hoy

**Fase 2, hito B.** Se implementó la revisión, no la publicación. La interfaz no tiene
credenciales del panel, acceso a Browser Run, envío de Gmail ni cron. Se puede probar sin
cuenta de Cloudflare en el emulador. El piloto de Cloudflare es independiente del aviso diario.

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
   El panel no se modifica, ni siquiera tras confirmar.
5. Una fecha confirmada no se puede volver a confirmar en esa versión. Una versión posterior
   invalida la anterior, incluso en pestañas abiertas. A medianoche de Bogotá caduca la
   revisión y se programa el borrado del lote y las decisiones temporales. No hay historial
   editorial permanente. No reutilizar aprobaciones de esta prueba para publicar en el futuro.

Antes de construir el escritor se necesitará una relectura del calendario y de las dos
fichas, comprobar la versión de los campos aprobados, consumir la aprobación una sola vez y
comprobar el resultado tras guardar. Nunca afirmar «día creado» con la sola confirmación.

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
  sesión de solo lectura. Si falta la foto, abre el enlace de detalle de cada ficha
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

**Desactivada.** No conectar el piloto de pruebas a los datos ni al correo diario.

1. Con aprobación, desplegar por separado `cloudflare/revision` con su propio origen,
   OAuth App, claves y destinatario. La [configuración](../../cloudflare/revision/wrangler.jsonc)
   no activa workers.dev, vistas previas ni cron. Comprobar el acceso y la denegación
   antes de incorporar datos reales. Nunca copiar las decisiones del piloto.
2. Configurar en Actions la variable `REVISION_ORIGIN` y el secreto `REVISION_DELIVERY_KEY`
   para la entrega y la vinculación en el entorno `alarma-correo`. El destino individual
   `ALARMA_EMAIL_TO` debe coincidir con `REVISION_EDITOR`. No reutilizar las claves del
   video, del panel, de Browser Run o del despacho. El envío Gmail no recibe esta clave.
3. Solo después de validar el recorrido y con autorización, activar `REVISION_PRIVADA=1`
   para la siguiente alarma. Si no se recibe o vincula la semana, el aviso normal continúa
   sin botón. No cambiar horarios, `ORDO_CORREO`, reglas de cobertura ni envío único.
   Para desactivar, quitar la variable de activación, retirar la ruta y revocar las claves.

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
