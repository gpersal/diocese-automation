# Revisión anticipada de «Dios Hoy»

Especificación vigente de la **fase 2 operativa: alarma editorial y armado con fichas existentes**. La fase 1 conserva el video desde YouTube. La fase 3 crea fichas faltantes. Ver el [encargo al Orquestador](../fases/FASE_2_ALARMA_EDITORIAL.md) y el [plan maestro](../PLAN_AUTOMATIZACION.md#fases-operativas-vigentes).

## Ventana operativa

`D` es la fecha de ejecución en `America/Bogota`. La alarma revisa **D+1 a D+7 inclusive desde la primera corrida**, sin incluir el día en curso. Si se conserva el parámetro del prototipo, el valor predeterminado es `dias=7`; una ventana menor solo sirve para diagnóstico explícito, no como paso previo ni criterio de aceptación.

Siempre debe resultar un informe de las siete fechas solicitadas, ordenadas de la más próxima a la más lejana. Los faltantes esperados no bloquean la corrida ni reducen la ventana. Un fallo de fuente, acceso o cobertura tampoco reduce el alcance: conservar los resultados sanos, marcar solo los afectados como `sin_verificar` y señalar si el resultado técnico quedó incompleto.

La primera validación real se ejecuta manualmente en `solo_resumen`, sin correo ni escritura. El aviso se implementa y se prueba con transporte simulado, incluyendo corridas incompletas y sin pendientes. Fusionar, enviar correo real o agregar un horario requiere autorización explícita separada.

La aceptación operativa exige que la ruta completa (adquisición y entrega del Ordo, cotejo y resumen) se ejecute en infraestructura remota, con el Mac apagado y sin sesión, agente, archivos ni carga manual desde un equipo local. Un disparo manual desde el proveedor remoto es admisible para aislar la prueba; no acredita la programación futura. El piloto manual con productor en el Mac es evidencia de integración, no de autonomía.

La [adquisición directa por Cloudflare Browser Run](../ARQUITECTURA_EJECUCION_REMOTA.md#prueba-remota-del-ordo) es la primera opción acreditada para siete citas en una llamada remota. [Cloudflare entrega la semana a GitHub](../runbook/ENTREGA_ORDO_CLOUDFLARE.md) en el disparo del cotejo. No requerir una descarga, una tabla preparada ni una copia manual.

## Entradas y reglas

- **Domingo (excepción prioritaria, 16 de diciembre):** el campo «Santo del día» recibe la
  plantilla dominical del catálogo, nunca una persona. Buscar el diseño del tiempo litúrgico;
  en Adviento exigir también el ordinal del domingo. Para un domingo con título propio,
  comprobar su ficha específica. No sustituir el I o II de Adviento por el III o IV.
  Aceptar solo equivalencias explícitas, no coincidencias parciales con nombres como
  «Santo Domingo de Silos». Si falta el diseño, informarlo tras comprobar catálogo y
  búsqueda dirigida. Si no hay evidencia o hay varias coincidencias, pedir revisión.
  La ausencia de plantilla bloquea el armado, no el aviso si se pudo verificar.
  Cotejar también las fichas de santos de la fecha y conservar los resultados en el informe
  como referencia para otros años. No ofrecerlas como alternativa, ni sustituir la lectura
  del calendario y del panel del año en que vaya a usarse una ficha.
- **Ordo:** obtener automáticamente las citas del Ordo Colombiano vigente para D+1 a D+7 mediante el flujo descrito abajo. No pedir confirmación o carga de citas antes de cada corrida, tampoco en el primer piloto. Se necesita la cita, no el texto completo. Guadalupe usa `Lc 1,39-47`; el rango distinto del resumen es una discrepancia documentada, no un pendiente. Para el 16 de diciembre de 2026, usar `Lc 7,19-23` solo con evidencia de «Lecturas del día» del Ordo y conservar `Lc 7,18b-23` como cita del resumen.
- **Santo del día, primero el Ordo:** si el Ordo vigente indica explícitamente una celebración, memoria o conmemoración de un santo aplicable a Neiva para la fecha, esa identidad tiene prioridad. No contar menciones en notas históricas, aniversarios o calendarios de otras jurisdicciones. Si hay varias opciones aplicables y no se puede resolver su prioridad, conservarlas como caso editorial sin seleccionar una por orden de aparición.
- **ACI Prensa / EWTN News Español:** consultar todas las fechas, reutilizando la descarga de cada mes. Un santo propio inequívoco del Ordo tiene prioridad para el cotejo. Mostrarlo primero como «Santo (Ordo)» y conservar los demás nombres de ACI como «Santo», sin duplicados conocidos ni etiquetas de provisionalidad. Cuando no hay santo propio, cotejar todos los candidatos de ACI. Si falla el Ordo, conservar los nombres sin dar por cerrada la selección ni afirmar faltantes. Solo usar equivalencias verificadas, incluidos títulos litúrgicos conocidos. La [ruta mensual legada](../fuentes/ACIPRENSA.md#migración-a-ewtn-news-español) se admite mientras la respuesta y su paginación sean verificables. Una redirección a la portada, formato no reconocido, mes incompleto o vacío no acreditado es `sin_verificar`. Reservar `sin_santo_en_aci` para una consulta que sí permite confirmar que la fecha no tiene candidatos.
- **Catálogo:** `encontrado` requiere una coincidencia inequívoca. `presente_sin_unicidad` es el código interno para una ficha localizada con cobertura incompleta (por ejemplo, paginación interrumpida), no un duplicado. `ambiguo` requiere varias fichas compatibles. No elegir automáticamente en ninguno de estos dos estados. `faltante` exige cobertura acreditada y búsqueda dirigida completada. Si la búsqueda falla o el inventario y la búsqueda se contradicen, conservar la evidencia y no declarar ausencia.
- **Asignaciones:** informar aparte si existe el día y qué referencias tiene asignadas. Un día sin asignación no prueba una ausencia del catálogo. `ya_asignado` requiere asociaciones comprobadas. Para el primer corte de armado, `listo_para_armar` requiere ambas fichas y ausencia confirmada del día. Un registro existente incompleto se reporta sin sobrescribir; no guardar ni actualizar en `solo_resumen`.

### Misa del día y cambio de tiempo

Decisión del 17 de diciembre de 2026: para «Dios Hoy» se prefiere la misa del día, no
la vigilia ni la medianoche. El 24 de diciembre de 2026 se coteja la **feria privilegiada
de Adviento**, morado, `Lc 1,67-79`. El responsable indicó que el año anterior se usó
ese pasaje. La fuente de la cita es el [Ordo vigente](../fuentes/ORDO_TABLA_ANUAL.md#verificación-en-el-navegador-integrado),
no el histórico. La vista de la Natividad es distinta de la de la feria.

El lector resuelve la doble entrada únicamente si reconoce una feria de Adviento y
una vigilia del Nacimiento del Señor en Navidad. Confirma fecha, encabezado y cita del
detalle; el receptor vuelve a validar la feria. `misa_unica` describe la lectura única
de la feria elegida, no todas las misas de esa fecha civil. No seleccionar por posición,
inferir la cita si no se lee, ni trasladar la excepción a otros años.

**Forma larga (decisión permanente del 18 de diciembre de 2026).** Elegida la misa,
si el Ordo distingue forma larga y breve del Evangelio, elegir siempre la **larga**
para reflexión y guía. Conservar el pasaje completo y la evidencia de las alternativas.
No decidir por el orden, el número de versículos o la existencia de una ficha. Si
las formas no se pueden identificar, no sustituir por la breve ni combinar textos.
Una alternativa de la primera lectura no cambia el Evangelio. La regla se aplica
al cotejo y a la futura creación del texto, no selecciona entre celebraciones.

**25 de diciembre de 2026.** Para el encabezado de la solemnidad en Navidad,
seleccionar exclusivamente la misa del día y `Jn 1,1-18` (no aurora ni `Jn 1,1-5.9-14`).
Verificar ambas formas en la recepción del lote. La plantilla de Navidad ocupa el
campo del santo: comparar la celebración completa, no un fragmento. Aceptar Navidad
o Natividad, solas o con la dedicación al Señor, con o sin rango de fiesta o solemnidad, sin enumerar
cada título literal. Excluir la Natividad de María o de Juan. Una plantilla de domingo o una
persona no la sustituye. Conservar el santoral como referencia sin asignar. Avisar
si falta tras comprobar inventario y búsquedas por «Navidad» y «Natividad». No
preseleccionar entre varios diseños compatibles. El panel sigue en solo lectura.

## Citas y variantes editoriales

Regla comunicada por el responsable el 16 y precisada el 17 de diciembre de 2026 para las fases 2 y 3.
No se ensayó la restricción de unicidad creando fichas en el panel.

| Dato | Uso |
| --- | --- |
| Cita del Ordo | Determina el pasaje y la variante de lectura para la celebración. Conservar la referencia original de la fuente. |
| Cita literal del panel | Identificador editorial único, incluidos los espacios. Conservar la cadena exacta junto con el ID de ficha en el contexto privado. `Lucas 1,5-25` y `Lucas 1, 5-25` son valores distintos. |
| Nombre literal del santo en el panel | Identificador editorial único. Conservarlo completo, incluido el título si lo lleva. Alias, tildes y abreviaturas ayudan a localizar la ficha, pero la propuesta y su revalidación usan el nombre observado. |
| Pasaje normalizado | Permite buscar por libro, capítulo, versículos y segmentos aunque cambien las abreviaturas o el espaciado. **No** identifica una ficha concreta ni prueba que haya duplicados. |
| Variante editorial | Distingue fichas del mismo pasaje por tiempo litúrgico e ilustración. No confundirla con una forma larga o breve de la lectura. |

1. Para nuevas citas, usar el nombre completo del evangelista y un espacio después de la coma:
   `Lucas 1, 5-25`. Buscar también grafías anteriores antes de proponer un alta. No corregir
   en masa, fusionar, eliminar ni crear otra ficha cambiando solo espacios.
2. Comparar el pasaje completo, conservar las grafías encontradas y distinguir los IDs.
   Que el texto literal sea único no garantiza que exista una sola ilustración del pasaje.
   Una referencia truncada, ilegible o reconstruida no acredita su espaciado original.
3. Si una ficha del pasaje tiene sufijo, comparar la etiqueta tras el guion con el
   tiempo verificado del Ordo. Distinguirla del guion del rango de versículos. No inferir
   el tiempo por el espacio, el orden, el color ni el logo. Ambos tramos del Tiempo
   Ordinario usan la misma etiqueta. Con una sola ficha sin etiqueta se mantiene la regla
   ordinaria de cobertura y cita completa.
4. Si ninguna etiqueta corresponde, no elegir una de otro tiempo ni declarar el pasaje
   faltante. Si varias son compatibles, mostrar las alternativas con sus imágenes en
   privado, sin preselección. Exigir la elección y después la confirmación por fecha.

| Pasaje | Tiempo del Ordo | Cita literal comunicada por la Diócesis |
| --- | --- | --- |
| Anunciación | Adviento (incluido el 20 de diciembre de 2026) | `Lucas 1, 26-38 - Adviento` |
| Anunciación | Cuaresma | `Lucas 1, 26-38 - Cuaresma` |
| Mt 5,17-19 | I o II Tiempo Ordinario | `Mateo 5, 17-19 - Tiempo Ordinario` |
| Mt 5,17-19 | Cuaresma | `Mateo 5, 17-19 - Cuaresma` |

Estos pares son ejemplos, no una lista de excepciones. Si el recuento, la paginación y
los IDs se reconcilian, una cita o un nombre ilegible en otra fila no resta validez a
una coincidencia observada, ni siquiera del mismo libro. Si no se encuentra una ficha,
las filas ilegibles que puedan corresponderle impiden afirmar que falta. Separar este
caso de un ID repetido, una consulta interrumpida o dos fichas realmente compatibles.
Se mantiene la confirmación humana antes del armado.
Estas reglas son posteriores al piloto del 16, no una relectura del panel.

## Abastecimiento automático de citas

1. **Adquisición.** Usar la vista «T. Litúrgico» del Ordo vigente o un canal oficial autorizado. Si GitHub Actions no puede consultar la fuente, usar un proceso autorizado que genere automáticamente un archivo de citas y que Actions pueda leer sin intervención. El archivo puede abarcar el año litúrgico o un bloque más amplio que la ventana móvil: la fuente sigue siendo el Ordo. No eludir desafíos de acceso ni depender de cookies personales, archivos pegados en inputs o exportaciones que alguien deba cargar cada vez.
2. **Contrato de entrada.** Para el cotejo, entregar las referencias y sus metadatos: edición e intervalo de vigencia, fecha de extracción, fecha civil, encabezado literal, celebración, ámbito, variante, cita original y procedencia. Para el armado, verificar además el nombre litúrgico de la celebración, su rango si figura, tiempo, semana cuando aplique y las opciones de color con su contexto. Conservar los datos originales y generar por separado el título y color de destino. El autor y el marcador de reflexión vienen de la configuración de la Diócesis, no del Ordo. Actions calcula y valida las siete fechas. Conservar capítulos, segmentos y sufijos al normalizar. Una cita inequívoca de la fecha correcta se acepta automáticamente; no se exige aprobación por fila. Si faltan datos de armado pero la cita es inequívoca, conservar el cotejo y bloquear solo la creación del día. Si una variante de la cita sigue en conflicto, reportar `sin_verificar`.
3. **Fallo seguro.** Si falta el archivo o una fecha, si quedó fuera de vigencia, o si hay una cita ambigua o falta evidencia de procedencia, registrar el motivo. No sustituir por la CEC, ejemplos históricos, otra edición ni inferencias. Conservar el resultado de las demás fechas y de las etapas que sí respondieron.

## Salida y verificación

- El informe operativo usa [`dios_hoy.alarma.operativa.v2`](contratos/alarma_operativa.schema.json) y mantiene separado el contrato del prototipo. Informar las fechas solicitadas aun cuando alguna fuente falle.
- Conservar resultados parciales. Aplicar reintentos limitados solo a errores transitorios. Registrar etapa, intentos, motivo y fechas afectadas. No exponer credenciales, IDs internos, texto íntegro ni datos privados en logs o artefactos públicos.
- Preparar un aviso agrupado con secciones separadas: faltantes o ambigüedades confirmados, días listos para armar y fallos técnicos pendientes de verificar. Si todo está verificado y no requiere acción, producir una confirmación sin pendientes. Si toda la revisión falla, producir igualmente un diagnóstico para las siete fechas; nunca presentar un fallo como confirmación de ausencia.
- Probar con fixtures la ventana de siete días desde el valor predeterminado, la exclusión de hoy, cambio de mes o edición, fuente indisponible o archivo inválido, fecha sin cobertura, variante ambigua, fichas presentes, faltantes y duplicados, búsqueda interrumpida y asignaciones. Comprobar el aviso mediante transporte simulado. Validar después con una corrida real de GitHub Actions: iniciar el workflow puede ser manual, pero las siete citas deben llegar automáticamente, con procedencia por fecha, sin revisión ni carga humana, y sin correo ni escritura.
- Las pruebas aisladas de Gmail se conservan en el [plan de la alarma](../PLAN_ALARMA_EDITORIAL.md#decisión-sobre-el-correo). No demuestran que la lectura real esté lista ni autorizan repetir el envío.

## Auditoría del catálogo

Reutilizar `DIOCESIS_USERNAME` y `DIOCESIS_PASSWORD` en un workflow remoto manual y autorizado de solo lectura. Contar cada ID una vez. Para santos, revisar posibles duplicados por nombre normalizado. Para evangelios, agrupar por pasaje para estudiar variantes, no para declarar duplicados. Si dos IDs parecen tener la misma cita literal, verificar la lectura del campo original antes de concluir que hay una inconsistencia. Recorrer todas las páginas y conciliar los IDs con el total visible o una exportación oficial si existe.

La auditoría editorial completa requiere leer cada ficha y las asociaciones del calendario de «Dios Hoy». Para evangelios, comprobar campos vacíos, cita, libro, variantes y diferencias del texto frente al Ordo o a la fuente aprobada. Una misma cita puede usarse en varias fechas. Para santos, contrastar biografía, identidad y fecha de celebración con ACI. Usar uno o más años de referencia para el cruce, incluidos los casos de 29 de febrero y memorias móviles si aplican. Los nombres alternativos y los homónimos requieren revisión. Reportar fechas del calendario con asociaciones ausentes o incoherentes. Validar una muestra y fijar el rango histórico antes de leer todo el catálogo. Mantener el detalle en un destino privado acordado.

## Decisiones para fases posteriores

Para activar la alarma, confirmar acceso de lectura y cobertura real del panel, responsable de los avisos y una entrega de prueba. La disponibilidad de Canva puede comprobarse en paralelo. Para las fases posteriores, acordar el periodo histórico de auditoría, las variantes y alias admitidos, la política de texto e imágenes generadas y el comportamiento del panel al guardar fechas futuras.

## Armado con fichas existentes

**Regla acordada el 16 de diciembre de 2026.** La consulta no requiere intervención.
Crear un día sí requiere aprobación humana previa, tanto en la fase 2 como en la 3.
**Fase 2.0, 18 de diciembre: solo revisión.** La [vista privada](../runbook/REVISION_PRIVADA.md)
del [hito B](../fases/FASE_2_ALARMA_EDITORIAL.md#hito-b-armado-con-fichas-existentes)
permite registrar la decisión individual y múltiple en Cloudflare sin publicar.
Solo puede decidir la cuenta de GitHub asociada al buzón vinculado a ese lote.
El enlace no concede acceso. El botón diario está habilitado para los lotes entregados
y vinculados. Si cualquiera de esos pasos falla, conservar el aviso normal sin botón.
El guardado real está pendiente. En `solo_resumen` nunca se escribe en el panel.

1. **Mostrar lo que existe.** Para cada fecha, distinguir el registro de Dios Hoy, sus
   asignaciones y las fichas del catálogo. Mostrar coincidencias, alternativas, fuentes y
   dudas. Mostrar las imágenes de las alternativas para que se puedan comparar antes de
   elegir. Ofrecer acceso al texto desde el detalle observado de la ficha en el panel,
   sin activar la selección ni divulgar esa ruta en el informe público. Si la única
   diferencia visible de cita es el espacio (Juan 1, 1-18 el 25 de diciembre de 2026),
   mantener ambas opciones. Si existe el día, no sobrescribirlo. Si hay ambigüedad o datos obligatorios sin
   verificar, indicar qué resolver y no habilitar la creación.
2. **Mostrar lo que se guardaría.** Con el día ausente y las fichas verificadas, presentar
   en una vista privada el título, fecha, Evangelio (nombre, cita literal y variante),
   santo o plantilla, color, autor y reflexión inicial. Para el título, contrastar lo visible
   en el Ordo vigente con los títulos del panel para la misma celebración y contexto
   litúrgico, no solo la misma fecha civil de otro año. Usar el historial como referencia
   de estilo, no para inferir la misa ni las lecturas. Si el título no se puede acreditar,
   dejar solo esa fecha para revisión. Mostrar las imágenes existentes
   para distinguir variantes. La antigüedad del logo no bloquea la propuesta ni obliga
   a regenerar imágenes. No crear un borrador en el panel.
   `listo_para_armar` significa «listo para revisión», no permiso para guardar.
3. **Confirmar una o varias fechas.** El botón «Revisar y seleccionar días» del correo abre
   la vista privada. La cuenta autenticada debe corresponder al destinatario autorizado
   de esa revisión. Abrir o reenviar el enlace no concede permiso ni ejecuta acciones.
   Mostrar la semana con casillas inicialmente vacías y «Seleccionar todos los listos».
   Excluir días existentes, incompletos, ya aprobados o con alternativas sin resolver.
   Permitir desmarcar cualquier fecha y dejarla pendiente. Mostrar las fechas y fichas
   concretas antes de «Confirmar N fechas», sin exigir abrir cada detalle.
   Una confirmación registra una aprobación independiente y de un solo uso por fecha,
   con responsable, hora, versión y selección exacta. Nunca ampliar la selección después.
4. **Revalidar y guardar (futuro).** Solo en modo de escritura autorizado, comprobar bajo exclusión
   por fecha que el día sigue ausente, la autorización es válida y las fichas y campos
   siguen siendo los revisados. Si cambió la propuesta, invalidar la aprobación y pedir
   una nueva revisión. Si apareció el día, informar sin modificarlo. Al confirmar,
   solicitar un trabajo para el grupo sin esperar al siguiente turno ni repetir la
   consulta al Ordo. Reutilizar la sesión del panel y procesar por fecha. Omitir
   conflictos individuales sin deshacer las altas válidas. Una aprobación caducada,
   un doble clic o un reintento no deben producir otra alta.
5. **Releer (futuro).** Solo informar `dia_creado` si todos los campos y las dos asociaciones
   coinciden al reabrir. Mostrar en la vista el progreso y resultado por fecha. El
   [siguiente correo diario](../PLAN_ALARMA_EDITORIAL.md#detalle-de-días-creados-en-el-correo)
   resume los valores releídos, sin enviar otro mensaje. Un resultado incierto se concilia
   antes de cualquier reintento. Habilitar escritura, correo y horario por separado.

## Flujo posterior con publicación (fase 3 operativa)

Este escenario histórico usa `D` como fecha de publicación, no de ejecución. Sus plazos son orientativos; no sustituyen la ventana de siete días de la fase 2 ni autorizan correo o escrituras.

| Momento | Acción propuesta |
| --- | --- |
| D−5 | Consumir el resultado de la fase 2. Reutilizar días ya armados o tratar como candidatos de fase 3 solo los faltantes confirmados. |
| D−4 a D−3 | Volver a consultar diariamente. Si el responsable ya creó el contenido, reutilizarlo y cerrar el faltante. Mantener un solo aviso inicial por fecha y faltante. |
| D−2 | Consultar de nuevo el panel. Si falta una ficha, preparar texto e imagen con las fuentes y la plantilla aprobadas. No crear el día sin revisión y confirmación expresa de la propuesta. |
| D−1 | Verificar que se guardó el día con las asociaciones correctas. Escalar los pendientes al responsable para que pueda resolverlos antes de la publicación. |
| D | Verificar la inserción del video de YouTube a cargo de la fase 1 operativa (componente legado «Fase 0»). |

Con D−5 y D−2 a la misma hora local, el responsable tiene tres días para intervenir y quedan otros dos para recuperar fallos. Si se decide dar dos días de intervención, el respaldo puede comenzar en D−3.

## Cómo identificar faltantes

- Evangelio. Usar fecha y cita del Ordo. Verificar libro, capítulo, versículos, segmentos y variante cuando aplique. Un título similar sirve para encontrar candidatos. Si la cita o la variante son ambiguas, pasar a revisión editorial. Para crear la ficha, usar el texto del Ordo o una [fuente litúrgica aprobada](../fuentes/LECTURAS_OFICIALES_ALTERNAS.md); el archivo de la CEC es un candidato solo para texto exacto, sujeto a cotejo y condiciones de reutilización.
- Santos. Usar el santo que indique el Ordo para la fecha y jurisdicción; solo si no indica uno aplicable, buscar las identidades de ACI Prensa para esa fecha. Si hay varios candidatos, informar cuáles faltan y conservar la decisión de asociar un solo santo con selección estable por fecha. Si hay un candidato válido, se propone reutilizarlo y conservar esa asociación en ejecuciones posteriores. El campo sigue siendo opcional cuando ninguna de las dos fuentes propone un santo y ambas consultas se verificaron.
- Panel. Distinguir ausencia confirmada de una consulta incompleta, un error de acceso o varios candidatos plausibles. Estos casos requieren reintento o revisión y suspenden la creación de ese registro. Volver a buscar antes de cada alta para recoger cambios manuales. Si el día ya existe, conservar las asociaciones y la reflexión existentes. Señalar cualquier discrepancia para revisión.
- Si el evangelio sigue pendiente, el día espera por ese campo obligatorio. Si la única carencia es el santo y sigue sin resolverse después del respaldo, el día puede prepararse con el evangelio y el santo en blanco conforme a la regla vigente. El aviso del santo permanece abierto para completarlo posteriormente.

## Aviso y seguimiento (activación posterior)

El aviso identifica la fecha, el tipo de faltante, el nombre de cada santo o la cita exacta del evangelio, el enlace al módulo del panel y el vencimiento en hora de Bogotá. El reporte conserva la fuente consultada, los IDs confirmados y el último resultado. Guardar el estado entre ejecuciones por fecha, tipo e identidad para evitar avisos repetidos y cerrar automáticamente el pendiente cuando aparezca el registro. Si el canal falla, conservar el aviso como pendiente de entrega. Quedan por acordar el canal, el destinatario y la hora local de ejecución.

## Generación de respaldo

- Para el evangelio, tomar el texto verificado del Ordo o de la CEC. Para cada santo, redactar la biografía a partir de referencias de ACI Prensa y mantener su procedencia.
- Para la imagen, probar la plantilla existente en Canva con sus campos variables y una escena aprobada. Si Canva no se puede integrar, evaluar el renderizador del repositorio con un fondo institucional exportado y capas de texto. Validar imagen de 1200 × 700, legibilidad, escudo, campos requeridos y peso objetivo menor de 600 KB. Ver [especificación de imágenes](../branding/IMAGENES_GENERACION.md).
- Si falla la fuente, la imagen o la validación, informar el fallo con el faltante que lo originó y dejar el caso pendiente. Confirmar la política editorial para contenido generado y cómo se hace visible un día guardado por anticipado antes de activar la escritura.

## Implementación propuesta

Reutilizar `panel.index.v1` y el orquestador de simulación para el primer corte. El reporte debe mostrar por fecha lo reutilizable, los faltantes confirmados, los casos ambiguos y cuándo vencería cada aviso. Luego incorporar persistencia y entrega de avisos, probar Canva con una pieza de santo y una de evangelio e integrar la generación de respaldo con la escritura validada del panel.

La simulación debe cubrir ambos registros existentes, cada tipo de faltante por separado, ambos faltantes, coincidencia por título con otra cita, ausencia legítima de santo y varios santos, altas manuales durante el plazo, fallos de panel o fuente, envío repetido y día ya existente con video. Antes de habilitarla para producción, comprobar en el panel real el comportamiento de las fechas futuras y de los campos que se completan en una segunda ejecución.

## Fase 3: originales editables por capas

Para altas y actualizaciones, usar como referencia visual piezas publicadas aprobadas con el escudo vigente. No exigir Canva. Las imágenes aplanadas orientan la composición, no permiten recuperar los objetos originales. Conservar por plantilla la referencia, versión, dimensiones y posiciones relativas. No calcar una marca antigua ni usar la miniatura como fondo final.

- Evangelio: tomar como referencia la composición publicada de Juan 1, 1-18 - Navidad. Cabecera y escudo arriba a la derecha, cita debajo del rótulo y frase legible sobre la escena. La abreviatura visual no altera la cita literal del panel.
- Santo: referencia de San Silvestre, Papa. Cabecera y escudo a la izquierda, nombre y fecha separados del retrato y franja inferior para la frase. Confirmar las variantes de posición antes de fijar coordenadas.

Conservar un original editable fuera del archivo de entrega: fondo, ilustración, degradados o bandas de contraste, rótulo, cita o nombre, fecha si aplica, frase y escudo oficial independiente y protegido. Registrar orden, posición, escala, recorte, estilos tipográficos, fuentes, colores y versión de recursos. El texto se compone aparte, nunca incrustado en la ilustración generada. Corregir la frase no debe regenerar la escena ni alterar el escudo.

Criterios: exportar vista estática, verificar dimensiones y peso del archivo final, comparar a tamaño real y miniatura, comprobar texto, contraste y márgenes. Un cambio de capa invalida la vista previa y la aprobación; conservar el original anterior para revisión. El archivo exportado no sustituye al original editable.

APNG: prever una salida adicional en el diseño del exportador. Dejar para evaluación posterior la animación sutil del fondo, sin mover texto ni escudo. Antes de habilitarla comprobar aceptación del panel, conservación al procesar y servir, peso, primer fotograma autónomo y alternativa estática para movimiento reducido. No bloquear la entrega estática ni publicar animaciones por defecto.

### Mapa de Canva verificado: Evangelio y Santo (1200 × 700)

El escudo vigente es necesario pero no suficiente. Comparar también el borde exterior, las esquinas, la separación entre borde e ilustración y los márgenes de la cabecera y de la frase. No aprobar por el nombre de la página ni por el tema de la escena. No extrapolar medidas de una miniatura.

| Páginas | Uso editorial |
| --- | --- |
| 3, 5–10 | Santos: cabecera y escudo juntos a derecha (3, 5, 6) o izquierda (7–10), sin cubrir rostro, texto, fecha o créditos de la ilustración de ACI Prensa. Adaptar color de la banda inferior al fondo, con lema centrado. Si el nombre o fecha ya vienen en la imagen, no duplicarlos. |
| 4 | Solemnidad: ejemplo de Natividad, no santo ordinario. |
| 16 | Domingo del Tiempo Ordinario. Coincidencia visual comprobada con la ficha del catálogo: ornamentos verdes, cáliz, cabecera derecha y banda inferior. No prueba asignación a un día concreto. |
| 17–18 | Tercer y cuarto domingo de Adviento, respectivamente. No reutilizar el ordinal ni la cita en otro domingo. |
| 20, 21 | Evangelios terminados de Navidad. La 20 no es una plantilla vacía. |
| 29–32 | Evangelios: Adviento, Tiempo Ordinario, Navidad y Cuaresma, en ese orden. La posición de la frase sigue cada diseño, no una coordenada universal. |
| 33 | Domingo de Cuaresma, no Evangelio de feria. |
| 34–35 | Triduo Pascual: ejemplos provisionales, sujetos a revisión. |
| 24, 25, 28 | **Descartadas como plantilla de Pascua**: espaciado y borde no coinciden con la familia vigente. No usarlas como base ni como alternativa automática. |
| 38 | Escudo aislado como referencia visual. Conservar el recurso oficial aprobado. |

Pascua sigue sin plantilla validada. No sustituirla por composiciones de la Octava, del Triduo ni de otro tiempo. Solicitar revisión de la composición antes de generar propuestas con ella.
