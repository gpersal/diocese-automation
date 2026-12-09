# Revisión anticipada de «Dios Hoy»

Propuesta del 9 de diciembre de 2026. `D` es la fecha de publicación en `America/Bogota`. La ejecución diaria revisaría los días abiertos entre hoy y hoy + 5, además de volver a verificar los faltantes pendientes de generación.

## Fase inicial de operación

La ejecución futura y la migración del correo se organizan en el [plan de construcción para el Orquestador](../PLAN_ALARMA_EDITORIAL.md). Hasta validar una corrida completa, el modo de revisión es `solo_resumen`.

El workflow `diocesis-alarma.yml` solo se dispara manualmente. El piloto revisa mañana y los dos días siguientes. En una ejecución manual, `dias` amplía la ventana hasta siete días después de hoy. Usa la primera línea de la sección Evangelio del Ordo como cita, conserva segmentos y sufijos de versículos y consulta todos los candidatos del santoral de ACI. La fase inicial es de lectura y aviso. El próximo hito operativo será crear automáticamente «Dios Hoy» cuando estén completos sus datos y se puedan reutilizar los registros del panel. La generación de contenido faltante queda para después de comprobar ese hito.

- `encontrado` exige una coincidencia por cita exacta normalizada o por nombre normalizado y cobertura completa. Con cobertura parcial, una sola coincidencia de la paginación queda `sin_verificar` con motivo `coincidencia_observada`. Una búsqueda dirigida con identidad exacta acredita `presente_sin_unicidad`, tampoco apta para vincular automáticamente. El buscador no confirma ausencias. La revisión de alias distintos del prefijo «Fiesta de» y del texto completo queda en la auditoría de catálogo.
- `faltante` exige un total declarado reconciliado con IDs únicos y registros interpretables. `ambiguo` indica al menos dos IDs distintos, aun con cobertura parcial. `sin_verificar` indica que la fuente o la cobertura necesaria no se pudo confirmar. `sin_santo_en_aci` indica que ACI no lista un candidato en una consulta válida.
- El contrato `dios_hoy.alarma.v1` registra `source` y `reason` por fila y separa `summary.verification_status` de `summary.editorial_status`. Un faltante confirmado o un duplicado requiere atención editorial y no hace fallar una corrida con cobertura completa. Una fuente sin confirmar o un catálogo incompleto falla la verificación técnica, aunque exista un pendiente editorial confirmado.
- El resumen público contiene fechas, conteos, estado y motivos categóricos, y las citas y nombres esperados publicados por Ordo y ACI Prensa. El JSON con IDs del panel se guarda en `output/alarma/reporte.json` durante la ejecución. Los motivos técnicos quedan en Actions; el aviso editorial solo incluye `faltante` y `ambiguo`. Queda pendiente acordar un destinatario o canal técnico independiente.
- Ordo en vivo tiene prioridad por fecha si aporta una cita completa. Para usar el respaldo, aportar un JSON verificado del Ordo con `source` oficial, `verified_on` igual a la fecha base de la corrida y una cita completa por fecha objetivo, sin filas duplicadas. Las citas públicas del 10 al 12 del piloto solo acreditan la corrida del 9 de diciembre de 2026.
- Cuando falte Ordo en vivo, la CEC solo se acepta como `cec_corroborada` si su cita completa coincide con el respaldo oficial para esa fecha y el artículo pertenece a la CEC. Si la CEC no aporta una fila, puede usarse el respaldo como `ordo_snapshot`. Si la CEC aporta una cita discrepante, duplicada o no verificable, la fecha queda `sin_verificar` sin generar aviso editorial para ese registro. Una cita de la CEC sin respaldo tampoco acredita la fecha.
- El correo agrupa faltantes confirmados y coincidencias ambiguas por fecha y etapa. La caché conserva huellas de envíos aceptados para evitar repetir el aviso inicial y permite un aviso de vencimiento en D−2. Si el envío falla, se vuelve a intentar en la siguiente corrida mientras el caso siga vigente. Si se pierde la caché o falla después de que el proveedor acepta el correo, un reintento puede repetirlo.
- Confirmar en la primera ejecución real los nombres de los controles de paginación y cómo muestra el panel su total por listado. Con cobertura parcial se reportan los registros observados y sus posibles duplicados. Se necesita una ejecución de Actions con acceso a los dos secrets del panel para validar la integración.

### Configuración anterior del prototipo

Se conserva esta configuración como referencia del prototipo SMTP. Para la puesta en operación se propone [Gmail API con OAuth de solo envío](../PLAN_ALARMA_EDITORIAL.md#configuración-propuesta-de-gmail). El resumen de Actions sirve para diagnosticar el piloto. La confirmación en el buzón es parte de la aceptación de la alarma.

En el repositorio de GitHub, abrir **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Crear los siguientes secrets con datos del proveedor de correo y del equipo editorial.

Para un remitente Gmail o Google Workspace que permita contraseñas de aplicación, activar la verificación en dos pasos en la cuenta remitente y generar una contraseña de aplicación llamada `Dios Hoy`. Si la cuenta institucional no muestra esa opción, consultar a su administrador. [Contraseñas de aplicación en Google](https://support.google.com/accounts/answer/185833?hl=es)

| Secret | Qué va en el campo Secret | Ejemplo para Gmail |
| --- | --- | --- |
| `ALARMA_EMAIL_TO` | Dirección donde quieres recibir los avisos. Puede coincidir con el remitente. | `editorial@ejemplo.org` |
| `ALARMA_EMAIL_FROM` | Dirección autorizada para enviar. Para la primera prueba, usar la cuenta Gmail remitente. | `tu-remitente@gmail.com` |
| `ALARMA_SMTP_HOST` | Nombre del servidor de correo saliente. | `smtp.gmail.com` |
| `ALARMA_SMTP_USER` | Cuenta que inicia sesión en el servidor de correo. | `tu-remitente@gmail.com` |
| `ALARMA_SMTP_PASSWORD` | Credencial SMTP del proveedor. | Contraseña de aplicación de Google generada para `Dios Hoy`, pegada en el secret sin espacios. |

El prototipo SMTP usaba el puerto 465 con TLS implícito. El workflow actual no usa esos secrets SMTP; aplicar la configuración OAuth del plan para una prueba nueva.

En **Actions → Dios Hoy - Alarma editorial → Run workflow**, elegir `solo_resumen` para la primera lectura, `prueba` para un correo sin datos editoriales o `avisos` para aplicar la regla diaria. La opción `prueba` ejecuta el job Gmail sin consultar el panel. El estado `prueba_enviada` indica aceptación por Gmail. Confirmar recepción en el buzón configurado.

## Auditoría del catálogo

Reutilizar `DIOCESIS_USERNAME` y `DIOCESIS_PASSWORD` en un workflow manual o en una sesión local autorizada. El inventario inicial cuenta IDs únicos y agrupa candidatos a duplicado por nombre normalizado o cita exacta. Para tener un conteo completo, recorrer todas las páginas y reconciliar los IDs con el total del panel. La primera ejecución debe revisar los controles reales y confirmar si existe un total o una exportación oficial.

La auditoría editorial completa requiere leer cada ficha y las asociaciones del calendario de «Dios Hoy». Para evangelios, comprobar campos vacíos, cita, libro, variantes y diferencias del texto frente al Ordo o a la fuente aprobada. Una misma cita puede usarse en varias fechas. Para santos, contrastar biografía, identidad y fecha de celebración con ACI. Usar uno o más años de referencia para el cruce, incluidos los casos de 29 de febrero y memorias móviles si aplican. Los nombres alternativos y los homónimos requieren revisión. Reportar fechas del calendario con asociaciones ausentes o incoherentes. Validar una muestra y fijar el rango histórico antes de leer todo el catálogo. Mantener el detalle en un destino privado acordado.

## Decisiones para ejecutar

Para activar la alarma, confirmar acceso de lectura y cobertura real del panel, responsable de los avisos y una entrega de prueba. La disponibilidad de Canva puede comprobarse en paralelo. Para las fases posteriores, acordar el periodo histórico de auditoría, las variantes y alias admitidos, la política de texto e imágenes generadas y el comportamiento del panel al guardar fechas futuras.

## Flujo posterior con publicación

| Momento | Acción propuesta |
| --- | --- |
| D−5 | Consultar el Ordo y ACI Prensa. Buscar el día, el evangelio y los santos en el panel. Si están disponibles los registros requeridos para esa fecha, asociarlos al crear el día o completar las asociaciones vacías del día existente. Si falta alguno, avisar al responsable editorial. |
| D−4 a D−3 | Volver a consultar diariamente. Si el responsable ya creó el contenido, reutilizarlo y cerrar el faltante. Mantener un solo aviso inicial por fecha y faltante. |
| D−2 | Consultar de nuevo el panel. Si aún falta un registro, obtener el texto de la fuente correspondiente y producir la imagen con la plantilla aprobada. Verificar el resultado antes de crear el registro y asociarlo al día. |
| D−1 | Verificar que se guardó el día con las asociaciones correctas. Escalar los pendientes al responsable para que pueda resolverlos antes de la publicación. |
| D | Verificar la inserción del video de YouTube a cargo de la Fase 0. |

Con D−5 y D−2 a la misma hora local, el responsable tiene tres días para intervenir y quedan otros dos para recuperar fallos. Si se decide dar dos días de intervención, el respaldo puede comenzar en D−3.

## Cómo identificar faltantes

- Evangelio. Usar fecha y cita del Ordo. Verificar libro, capítulo, versículos, segmentos y variante cuando aplique. Un título similar sirve para encontrar candidatos. Si la cita o la variante son ambiguas, pasar a revisión editorial. Usar el Ordo como fuente del texto y el Evangelio diario de la CEC como respaldo, previa verificación de la cita.
- Santos. Buscar las identidades de ACI Prensa para la fecha. Si hay varios, informar cuáles faltan y conservar la decisión de crear los registros faltantes y asociar un solo santo con selección estable por fecha. Si ya hay candidatos válidos, se propone usar uno de ellos para completar el día y conservar esa asociación en ejecuciones posteriores. Los demás pueden completarse por separado. Si ACI no propone un santo, el campo continúa siendo opcional.
- Panel. Distinguir ausencia confirmada de una consulta incompleta, un error de acceso o varios candidatos plausibles. Estos casos requieren reintento o revisión y suspenden la creación de ese registro. Volver a buscar antes de cada alta para recoger cambios manuales. Si el día ya existe, conservar las asociaciones y la reflexión existentes. Señalar cualquier discrepancia para revisión.
- Si el evangelio sigue pendiente, el día espera por ese campo obligatorio. Si la única carencia es el santo y sigue sin resolverse después del respaldo, el día puede prepararse con el evangelio y el santo en blanco conforme a la regla vigente. El aviso del santo permanece abierto para completarlo posteriormente.

## Aviso y seguimiento

El aviso identifica la fecha, el tipo de faltante, el nombre de cada santo o la cita exacta del evangelio, el enlace al módulo del panel y el vencimiento en hora de Bogotá. El reporte conserva la fuente consultada, los IDs confirmados y el último resultado. Guardar el estado entre ejecuciones por fecha, tipo e identidad para evitar avisos repetidos y cerrar automáticamente el pendiente cuando aparezca el registro. Si el canal falla, conservar el aviso como pendiente de entrega. Quedan por acordar el canal, el destinatario y la hora local de ejecución.

## Generación de respaldo

- Para el evangelio, tomar el texto verificado del Ordo o de la CEC. Para cada santo, redactar la biografía a partir de referencias de ACI Prensa y mantener su procedencia.
- Para la imagen, probar la plantilla existente en Canva con sus campos variables y una escena aprobada. Si Canva no se puede integrar, evaluar el renderizador del repositorio con un fondo institucional exportado y capas de texto. Validar imagen de 1200 × 700, legibilidad, escudo, campos requeridos y peso objetivo menor de 600 KB. Ver [especificación de imágenes](../branding/IMAGENES_GENERACION.md).
- Si falla la fuente, la imagen o la validación, informar el fallo con el faltante que lo originó y dejar el caso pendiente. Confirmar la política editorial para contenido generado y cómo se hace visible un día guardado por anticipado antes de activar la escritura.

## Implementación propuesta

Reutilizar `panel.index.v1` y el orquestador de simulación para el primer corte. El reporte debe mostrar por fecha lo reutilizable, los faltantes confirmados, los casos ambiguos y cuándo vencería cada aviso. Luego incorporar persistencia y entrega de avisos, probar Canva con una pieza de santo y una de evangelio e integrar la generación de respaldo con la escritura validada del panel.

La simulación debe cubrir ambos registros existentes, cada tipo de faltante por separado, ambos faltantes, coincidencia por título con otra cita, ausencia legítima de santo y varios santos, altas manuales durante el plazo, fallos de panel o fuente, envío repetido y día ya existente con video. Antes de habilitarla para producción, comprobar en el panel real el comportamiento de las fechas futuras y de los campos que se completan en una segunda ejecución.
