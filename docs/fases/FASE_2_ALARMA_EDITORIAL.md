# Fase 2 operativa: alarma editorial de «Dios Hoy»

## Alcance por fases

| Fase operativa | Entrega | Límite |
| --- | --- | --- |
| 1. Video | Workflow existente: toma el video de YouTube y lo inserta después de «Reflexión del día:». | Mantener el workflow y sus disparadores sin cambios. |
| 2. Alarma y armado | Coteja las siete fechas y propone las altas. Crea únicamente días revisados y confirmados por una persona. | Hito A: solo lectura y aviso autorizado. Hito B: aprobación por fecha y controles separados de escritura y correo. |
| 3. Creación de fichas | Prepara evangelios y santos que falten y reutiliza el armado del día. | No crear fichas sin aprobación de textos, imágenes, permisos y pruebas de relectura. No sustituir el workflow de video. |

Esta numeración es operativa. Los nombres de archivos y scripts legados `fase1_santos`, `fase2_evangelio` y `fase3_publicacion` no se renumeran; documentan componentes que pueden alimentar la fase 3 operativa.

## Corrección de días existentes

Alcance de fase 2: título, color, autor, reflexión y elección de Evangelio y santo o plantilla ya existentes. Una orden por formulario, siempre con confirmación explícita y relectura. Verificar no sustituye lo aprobado. Crear o editar fichas del catálogo, incluidas sus imágenes, pertenece a fase 3.

Corregir compara tanto el pasaje publicado como el esperado. Las alternativas no constituyen una instrucción de escritura. El panel separa los formularios del día y de la reflexión, y no se ha comprobado una sustitución atómica de asociaciones. No eliminar fichas ni trasladar la reflexión a otra asociación de forma implícita. Consultar el [ensayo local](../runbook/REVISION_PRIVADA.md#ensayo-desconectado-de-reflexión).

## Siete días desde el inicio

Revisar desde mañana hasta D+7, ambos incluidos. D es la fecha de ejecución en Bogotá. Ordenar los resultados por proximidad para que el equipo pueda adelantar el contenido manualmente mientras se construye la fase 3. No asumir que el panel solo llega hasta pasado mañana: medirlo fecha por fecha. La alarma debe informar también si no se detectan pendientes o si una parte de la semana no pudo verificarse. Un fallo no cambia la ventana y no equivale a un faltante.

**Hito A activo desde el 16 de diciembre de 2026.** Cloudflare entrega las citas del Ordo
a GitHub, que coteja el santoral, el catálogo y las asignaciones del panel en solo lectura.
El [horario de Bogotá](../runbook/ENTREGA_ORDO_CLOUDFLARE.md#turnos-y-entrega) es 06:30,
con respaldos a las 07:30 y 08:30 solo si no se envió el correo. Se exige verificar
D+1 a D+3. La rutina no depende del Mac, de carga manual ni de la aprobación de fichas.

## Evidencia de fuentes

Para el santo del día, consultar primero el Ordo vigente. Si allí figura un santo aplicable a la fecha y jurisdicción, se usa esa identidad. ACI Prensa queda como respaldo de selección cuando el Ordo no indica uno y como fuente editorial para la ficha. Un fallo al abrir el Ordo no demuestra ausencia: permite cotejar ACI por separado, pero no dar por cerrada la selección del santo.

La selección y el aviso son distintos: leer también ACI cuando el Ordo sí especifique un
santo. Abrir cada mes una vez, recorriendo su paginación. En el correo listar primero el
propio como «Santo (Ordo)» y después los demás como «Santo», sin repetir identidades
verificadas. No atribuirles una comprobación de ficha o de asignación que no se realizó.

El [santoral de ACI Prensa migró a EWTN News Español](../fuentes/ACIPRENSA.md#migración-a-ewtn-news-español). La ruta mensual antigua todavía devolvió candidatos para las siete fechas de prueba. El piloto debe detectar si esa ruta deja de entregar un listado verificable, sin confundirlo con ausencia de santos. El formato nuevo de EWTN queda por validar; no basta con cambiar la URL.

El [ensayo Ordo–CEC del 17 al 19 de diciembre](../fuentes/LECTURAS_OFICIALES_ALTERNAS.md#prueba-ordocec-del-17-al-19-de-diciembre-de-2026) recuperó textos históricos con la misma cita para las tres ferias. Eso ayuda a la fase 3, no bloquea la fase 2. La fase 2 recibe solo citas del Ordo vigente; una [tabla generada automáticamente](../fuentes/ORDO_TABLA_ANUAL.md) es una forma de entregarlas a Actions sin depender de la consulta web diaria. ACI Prensa suministra los candidatos a santo para la fecha; la CEC no reemplaza el santoral.

## Entrega al Orquestador

1. **Ventana e insumos.** Calcular D+1 a D+7 en Bogotá, sin incluir hoy. Implementar y verificar cómo llegan las citas del Ordo a GitHub: lectura automatizada autorizada o generación y entrega automatizadas de un archivo, sin revisión ni carga humana por ejecución, tampoco en el piloto. Aceptar una cita inequívoca con fecha, variante y procedencia verificables; no hace falta texto completo ni completar toda la tabla anual para la primera semana. Aplicar la prioridad del Ordo para santos y leer todos los candidatos de ACI cuando corresponda el respaldo. Si una fecha está fuera de vigencia, tiene alternativas no resueltas o una fuente falla, registrar el motivo y continuar. Guadalupe usa `Lc 1,39-47`; el rango distinto del resumen queda como observación, no como pendiente.
2. **Dos comprobaciones separadas.** Para cada fecha y candidato, buscar las fichas **en el catálogo**: evangelio por libro y cita íntegra; santo por identidad, con equivalencias explícitamente verificadas. Aparte, comprobar si el registro de «Dios Hoy» existe y qué fichas tiene **asignadas**. Una página pública sin asignación no prueba que la ficha falte del catálogo. Si no se puede observar la asignación con certeza, reportarla por separado como sin verificar. No seleccionar ni guardar en `solo_resumen`.
3. **Resultados.** Registrar por fecha: citas, candidatos, procedencia, presencia, ausencia confirmada, ambigüedad, falta de evidencia y estado del día. Si el catálogo no tiene cobertura acreditada o la búsqueda prevista no terminó, no declarar ausencia. Distinguir `listo_para_armar` de `ya_asignado`: el primero requiere fichas verificadas y que aún no estén asignadas; no autoriza escribir. Una discrepancia entre el santoral y el registro público no autoriza crear otra ficha.
4. **Ejecución y observabilidad.** Reutilizar el PR existente y el contrato de informe. Reintentar solo fallos transitorios con límites y preservar resultados parciales. Incluir en el resumen y en el aviso agrupado los pendientes editoriales, los días listos para armar y los fallos técnicos por separado. Ante un fallo informar etapa, intentos y fechas afectadas; ante una revisión verificada sin pendientes, confirmarlo. No exponer credenciales, archivos privados, texto íntegro ni IDs administrativos en el resumen público.
5. **Criterio de aceptación.** Según el [spec vigente](../specs/revision_anticipada_dios_hoy.spec.md), entregar pruebas automatizadas y una corrida real de GitHub Actions de siete días en `solo_resumen`, con citas recibidas automáticamente, procedencia por fecha y lectura real de catálogo y asignaciones. Se puede iniciar la prueba manualmente, pero no proporcionar citas a mano. No se exige que el contenido ya exista. Probar el aviso con transporte simulado. Si un fallo externo impide acreditar la entrega automática, documentarlo sin declarar la fase operativa. Actualizar el [ToDo](../TODO.md) y dejar el PR listo para revisión cuando cumpla los criterios. No fusionar, escribir en el panel, enviar correo real ni activar horario o avisos sin autorización separada.

### Hito B: armado con fichas existentes

**Fase 2.0, revisión diaria sin publicación automática.** El destinatario autenticado entra desde
el aviso y puede [confirmar varias fechas](../specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes)
en una sola acción. La vista valida el grupo y registra una decisión por fecha.
La orden de creación es independiente del horario. El resultado se consulta
en la bandeja; el comprobante en el siguiente correo diario queda pendiente.

**Confirmación obligatoria.** La [interfaz privada](../runbook/REVISION_PRIVADA.md) está
conectada al aviso diario desde el 18/12/2026, con inicio de sesión directo en GitHub.
Solo se incluye el enlace si la semana fue entregada y vinculada al destinatario.
La alarma y «Verificar de nuevo» no autorizan el alta. Solo «Confirmar y crear»
solicita la escritura a GitHub. Si la fecha ya existe se omite sin sobrescribirla.
La persona responsable debe ver
qué existe en el panel y los valores propuestos a continuación. Solo su confirmación
explícita para esa fecha y esa propuesta permite pasar al guardado, si la escritura
está habilitada. Si algo cambia se requiere revisar de nuevo. Ver el
[procedimiento de aprobación](../specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes).

El diseño aprobado muestra las imágenes existentes junto a las fichas, las alternativas
cuando las haya y las acciones «Confirmar y crear» y «Dejar pendiente». Un logo anterior
no bloquea la propuesta. Si falta identificar la variante de ilustración, resolver la
selección antes de habilitar la confirmación.

| Campo de «Dios Hoy» | Valor y procedencia |
| --- | --- |
| Fecha | Fecha civil confirmada en el Ordo y en el calendario del panel, en `America/Bogota`. |
| Título del día | Contrastar el encabezado visible del Ordo vigente, la celebración, rango, tiempo, semana y variante con el historial del panel para celebraciones equivalentes. Conservar la evidencia. Aplicar las [reglas litúrgicas](../liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md#2-reglas-de-título-del-día-formato) sin copiar abreviaturas o metadatos del encabezado. Si la discrepancia no se resuelve, dejar la fecha pendiente. |
| Color del día | Extraer todos los colores que indica el Ordo y su relación con la celebración o variante. Si hay un color inequívoco, mapearlo a la etiqueta exacta del panel; si hay alternativas, aplicar solo una regla editorial aprobada. Si corresponde usar el valor por defecto del portal, registrarlo como tal y verificar qué color quedó aplicado; si no se puede verificar, no tratar el armado como confirmado. |
| Evangelio del día | Buscar por pasaje y variante de lectura del Ordo. Verificar la [cita literal y la ilustración](../specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales) de la ficha elegida; no copiar su texto. |
| Santo del día | Asociar la ficha existente del santo seleccionado bajo la prioridad Ordo y respaldo ACI Prensa. |
| Autor | Leer la variable de GitHub Actions `DIOCESIS_AUTHOR_NAME` con el nombre del obispo de Neiva en formato `Monseñor [NOMBRE_COMPLETO]`. No se extrae del Ordo. |
| Reflexión del día | Insertar en el editor el literal `Reflexión del día:`. Es un marcador fijo de la Diócesis, no texto que se extraiga del Ordo. El workflow existente agrega el video posteriormente. |

- Solo considerar fechas D+1 a D+7 con cita, evangelio, santo aplicable y campos obligatorios (título, fecha, autor y reflexión base) verificados. Usar el color conforme a la regla del Ordo. No crear fichas ni completar por inferencia. Ante datos ambiguos, ausentes o no verificables, informar y no escribir.
- Si el día falta, revalidar su ausencia y las dos fichas justo antes de guardar. Serializar por fecha para impedir duplicados. Si el día ya está armado, no repetirlo; si existe incompleto o con asociaciones distintas, reportarlo sin sobrescribir en este primer corte. Mantener intactos la reflexión existente y el video.
- Reabrir el registro y verificar cada campo de la tabla, incluidas ambas asociaciones. Distinguir `dia_creado`, `ya_asignado`, `listo_para_armar` en solo lectura y `guardado_no_confirmado`. Si el resultado es incierto o algún valor difiere, indicar campo y motivo; reconciliar antes de reintentar, nunca volver a crear a ciegas.
- Probar primero con fixtures y correo simulado. Por cada día creado y verificado, el [correo muestra los valores releídos campo por campo](../PLAN_ALARMA_EDITORIAL.md#detalle-de-días-creados-en-el-correo); separa los pendientes y fallos. La prueba actual no autoriza guardado real, correo ni horario. Cualquier activación se habilita por separado.

**Encargo actualizado:** [Fase 2, alarma editorial y armado](../agentes/PROMPT_ORQUESTADOR_ALARMA_EDITORIAL.md).

## Contrato con la fase 3

El informe de fase 2 entrega identidades y solo ausencias confirmadas; no genera contenido. La fase 3 debe obtener el texto completo del Evangelio de «Lecturas del día» del Ordo o, cuando no aparezca, de un texto litúrgico aprobado y cotejado con la misma cita y variante. El archivo de la CEC es un candidato comprobado para recuperar pasajes, no una autorización general de reutilización. Para el santo se mantiene ACI Prensa, con verificación de identidad y citas editoriales. Si falta texto o imagen aprobada, no se publica la ficha. La creación de «Dios Hoy» reutiliza lo que ya existe, no duplica registros y nunca modifica el video.

Ver [entrega desde Cloudflare](../runbook/ENTREGA_ORDO_CLOUDFLARE.md) y [estado y resultados por fecha](../TODO.md). La ruta híbrida B es la arquitectura de lectura, no el permiso de escritura del hito B. Las pruebas de lectura no prueban la persistencia de un alta.
