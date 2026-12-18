# Revisión privada de Dios Hoy

**Fase 2, hito B.** Se implementó la revisión, no la publicación. La interfaz no tiene
credenciales del panel, acceso a Browser Run, envío de Gmail ni cron. Se puede probar sin
cuenta de Cloudflare. No hay una URL operativa hasta aprovisionar el acceso y desplegar.

## Qué ve la persona responsable

1. Abrir «Revisar y seleccionar días» en el correo con la cuenta destinataria.
   El enlace no aprueba nada. Elegir una de las siete fechas de Bogotá. Se muestra si
   el día existe, qué tiene asignado y qué fichas hay en el catálogo. La información es
   la de la última lectura, no una nueva consulta al panel.
2. Comparar título, fecha, color, Evangelio con cita literal, santo, autor y marcador de
   reflexión. Las miniaturas proceden de las imágenes que el listado ya había cargado.
   Su ausencia se indica; no se buscan imágenes nuevas ni se exige el logo actualizado.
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
  ventana y los candidatos pertinentes. Usa huellas que incluyen ID, campos e imagen, no
  envía los IDs administrativos. Limita el lote a 900 000 bytes. El temporal del runner
  tiene modo 0600, se elimina tras la entrega y no se sube como artefacto.
- En el entorno protegido del correo, [la vinculación](../../scripts/alarma_revision_enlace.py)
  envía a `/api/destinatario` una huella de la ejecución y la dirección normalizada,
  no la dirección en claro. Es un dato privado, no una clave de acceso. El servicio
  vincula una sola vez a una persona de la lista autorizada. Solo se recibe la semana
  y se aceptan decisiones si coincide también la identidad autenticada por Access.
  El enlace contiene únicamente la versión de la revisión; no hay información del panel,
  tokens ni identificadores de fichas. No abre una semana distinta si caducó.
- La [vista](../../cloudflare/revision/worker.mjs) conserva una sola semana en un Durable
  Object con SQLite. Valida la fecha local y versiones crecientes de Actions. Las escrituras
  de decisión se serializan allí y no cambian la web de la Diócesis. El navegador no decide
  qué propuesta es válida. No hay caché compartida ni enlaces de aprobación por GET.

## Preparar el acceso

**No habilitado automáticamente.** Antes de activar se necesita un dominio privado de revisión
gestionado por la Diócesis y la lista de personas autorizadas. No reutilizar el token de
despacho del video, la contraseña del panel ni permisos de Browser Run.

1. En Cloudflare Access, proteger el hostname completo antes de exponer una ruta. Usar
   una política de personas autorizadas y otra de tipo Service Auth para un
   [token dedicado a la entrega](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/).
   El Worker comprueba también el [JWT firmado y su audiencia](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).
   Solo el servicio identificado por su [Client ID](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/)
   puede enviar el lote y vincular al destinatario. Limitar Service Auth a
   `/api/semana` y `/api/destinatario`; solo la identidad humana puede leer o decidir.
2. Desplegar por separado `cloudflare/revision` tras aprobación. No cambiar el Worker del
   Ordo ni el de video. El [archivo de configuración](../../cloudflare/revision/wrangler.jsonc)
   no habilita workers.dev, vistas previas ni horarios. Utiliza el almacenamiento
   [SQLite de Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/).
3. Configurar en el Worker `ACCESS_ISSUER` (https://equipo.cloudflareaccess.com sin barra
   final), `ACCESS_AUD` (audiencia de la aplicación), `REVISION_CLIENT_ID` y
   `REVISION_EDITORES` (correos autorizados separados por coma). No subir valores al repositorio.
   Asociar solo la ruta protegida. Verificar denegación sin sesión y sin permisos.
4. En GitHub, configurar la variable `REVISION_ORIGIN` (origen HTTPS de la vista, sin ruta)
   y los secretos `REVISION_CLIENT_ID` y `REVISION_CLIENT_SECRET` del servicio para ambos
   pasos: entrega de la semana y vinculación en `alarma-correo`. No se pasan al envío de Gmail.
   Mantener `ALARMA_EMAIL_TO` en ese entorno. Usar una dirección individual, autorizada
   en Access y en `REVISION_EDITORES`. No se admiten listas, alias no coincidentes ni
   reenvíos a terceros. Validar antes con datos de prueba y sin acceso al panel.
5. Solo con autorización, activar `REVISION_PRIVADA=1` para una próxima lectura diaria
   ya programada. No cambiar `ORDO_CORREO`, los turnos ni el video. La entrega puede
   venir de la máquina inicial o de recuperación. Sin acuse de entrega y vinculación,
   el informe normal continúa sin botón; se mantienen los controles de cobertura y
   envío único. Desactivar quitando `REVISION_PRIVADA`, retirando la ruta y revocando
   el token dedicado. No reutilizar las decisiones de prueba.

## Pruebas sin cuota

Desde la raíz con Python 3.11+, Node 22.12+ y las dependencias de CI:
`npm ci`, `npx playwright install chromium`, `npm ci --prefix cloudflare/revision` y
`npm test --prefix cloudflare/revision`. Se usa Wrangler en modo de empaquetado local,
Miniflare, claves efímeras, respuestas simuladas de Access y Chromium local. No se usa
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
