# Fase 2 operativa: alarma editorial de «Dios Hoy»

## Alcance por fases

| Fase operativa | Entrega | Límite |
| --- | --- | --- |
| 1. Video | Workflow existente: toma el video de YouTube y lo inserta después de «Reflexión del día:». | Mantener el workflow y sus disparadores sin cambios. |
| 2. Alarma | Compara las siete fechas siguientes del Ordo y ACI Prensa con el catálogo y las asignaciones de «Dios Hoy». Entrega un resumen y prepara el aviso correspondiente. | Validación real manual en solo lectura; prueba del aviso sin envío real. Si están las fichas y falta el día, informar «listo para armar»; no crearlo. |
| 3. Creación y publicación | Reutiliza fichas verificadas; prepara evangelios y santos que falten y arma «Dios Hoy» cuando el día esté validado. | No escribir sin aprobación de textos, imágenes, permisos y pruebas de relectura. No sustituir el workflow de video. |

Esta numeración es operativa. Los nombres de archivos y scripts legados `fase1_santos`, `fase2_evangelio` y `fase3_publicacion` no se renumeran; documentan componentes que pueden alimentar la fase 3 operativa.

## Siete días desde el inicio

Revisar desde mañana hasta D+7, ambos incluidos. D es la fecha de ejecución en Bogotá. Ordenar los resultados por proximidad para que el equipo pueda adelantar el contenido manualmente mientras se construye la fase 3. No asumir que el panel solo llega hasta pasado mañana: medirlo fecha por fecha. La alarma debe informar también si no se detectan pendientes o si una parte de la semana no pudo verificarse. Un fallo no cambia la ventana y no equivale a un faltante.

## Evidencia de fuentes

Para el santo del día, consultar primero el Ordo vigente. Si allí figura un santo aplicable a la fecha y jurisdicción, se usa esa identidad. ACI Prensa queda como respaldo de selección cuando el Ordo no indica uno y como fuente editorial para la ficha. Un fallo al abrir el Ordo no demuestra ausencia: permite cotejar ACI por separado, pero no dar por cerrada la selección del santo.

El [santoral de ACI Prensa migró a EWTN News Español](../fuentes/ACIPRENSA.md#migración-a-ewtn-news-español). La ruta mensual antigua todavía devolvió candidatos para las siete fechas de prueba. El piloto debe detectar si esa ruta deja de entregar un listado verificable, sin confundirlo con ausencia de santos. El formato nuevo de EWTN queda por validar; no basta con cambiar la URL.

El [ensayo Ordo–CEC del 17 al 19 de diciembre](../fuentes/LECTURAS_OFICIALES_ALTERNAS.md#prueba-ordocec-del-17-al-19-de-diciembre-de-2026) recuperó textos históricos con la misma cita para las tres ferias. Eso ayuda a la fase 3, no bloquea la fase 2. La fase 2 recibe solo citas del Ordo vigente; una [tabla generada automáticamente](../fuentes/ORDO_TABLA_ANUAL.md) es una forma de entregarlas a Actions sin depender de la consulta web diaria. ACI Prensa suministra los candidatos a santo para la fecha; la CEC no reemplaza el santoral.

## Entrega al Orquestador

1. **Ventana e insumos.** Calcular D+1 a D+7 en Bogotá, sin incluir hoy. Implementar y verificar cómo llegan las citas del Ordo a GitHub: lectura automatizada autorizada o generación y entrega automatizadas de un archivo, sin revisión ni carga humana por ejecución, tampoco en el piloto. Aceptar una cita inequívoca con fecha, variante y procedencia verificables; no hace falta texto completo ni completar toda la tabla anual para la primera semana. Aplicar la prioridad del Ordo para santos y leer todos los candidatos de ACI cuando corresponda el respaldo. Si una fecha está fuera de vigencia, tiene alternativas no resueltas o una fuente falla, registrar el motivo y continuar. Guadalupe usa `Lc 1,39-47`; el rango distinto del resumen queda como observación, no como pendiente.
2. **Dos comprobaciones separadas.** Para cada fecha y candidato, buscar las fichas **en el catálogo**: evangelio por libro y cita íntegra; santo por identidad, con equivalencias explícitamente verificadas. Aparte, comprobar si el registro de «Dios Hoy» existe y qué fichas tiene **asignadas**. Una página pública sin asignación no prueba que la ficha falte del catálogo. Si no se puede observar la asignación con certeza, reportarla por separado como sin verificar. No seleccionar ni guardar fichas en esta fase.
3. **Resultados.** Registrar por fecha: citas, candidatos, procedencia, presencia, ausencia confirmada, ambigüedad, falta de evidencia y estado del día. Si el catálogo no tiene cobertura acreditada o la búsqueda prevista no terminó, no declarar ausencia. Distinguir `listo_para_armar` de `ya_asignado`: el primero requiere fichas verificadas y que aún no estén asignadas; no autoriza escribir. Una discrepancia entre el santoral y el registro público no autoriza crear otra ficha.
4. **Ejecución y observabilidad.** Reutilizar el PR existente y el contrato de informe. Reintentar solo fallos transitorios con límites y preservar resultados parciales. Incluir en el resumen y en el aviso agrupado los pendientes editoriales, los días listos para armar y los fallos técnicos por separado. Ante un fallo informar etapa, intentos y fechas afectadas; ante una revisión verificada sin pendientes, confirmarlo. No exponer credenciales, archivos privados, texto íntegro ni IDs administrativos en el resumen público.
5. **Criterio de aceptación.** Según el [spec vigente](../specs/revision_anticipada_dios_hoy.spec.md), entregar pruebas automatizadas y una corrida real de GitHub Actions de siete días en `solo_resumen`, con citas recibidas automáticamente, procedencia por fecha y lectura real de catálogo y asignaciones. Se puede iniciar la prueba manualmente, pero no proporcionar citas a mano. No se exige que el contenido ya exista. Probar el aviso con transporte simulado. Si un fallo externo impide acreditar la entrega automática, documentarlo sin declarar la fase operativa. Actualizar el [ToDo](../TODO.md) y dejar el PR listo para revisión cuando cumpla los criterios. No fusionar, escribir en el panel, enviar correo real ni activar horario o avisos sin autorización separada.

**Prompt listo para enviar:** [Fase 2, alarma editorial](../agentes/PROMPT_ORQUESTADOR_ALARMA_EDITORIAL.md).

## Contrato con la fase 3

El informe de fase 2 entrega identidades y solo ausencias confirmadas; no genera contenido. La fase 3 debe obtener el texto completo del Evangelio de «Lecturas del día» del Ordo o, cuando no aparezca, de un texto litúrgico aprobado y cotejado con la misma cita y variante. El archivo de la CEC es un candidato comprobado para recuperar pasajes, no una autorización general de reutilización. Para el santo se mantiene ACI Prensa, con verificación de identidad y citas editoriales. Si falta texto o imagen aprobada, no se publica la ficha. La creación de «Dios Hoy» reutiliza lo que ya existe, no duplica registros y nunca modifica el video.

La prueba de extremo a extremo se inicia con el [productor web del PR #1](../runbook/PILOTO_ALARMA_EDITORIAL.md). Los resultados reales y las limitaciones del inventario se registran en el [ToDo](../TODO.md). La ejecución periódica, el envío de avisos y la publicación no quedan habilitados.
