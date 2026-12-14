# Piloto de aceptación de la alarma editorial

## Piloto en línea de siete días (PR #1)

En una copia limpia y actualizada de `codex/alarma-editorial`, con Python 3.11 o posterior, Node 22 o posterior y GitHub CLI autenticada con permiso de ejecutar Actions, preparar una vez `npm ci` y `npx playwright install chromium`. El comando de prueba es:

```bash
python3 scripts/alarma_lanzar.py --solo-resumen
```

Para comprobar solo la fuente pública, sin disparar Actions ni acceder al panel, usar `--solo-local`. No hay argumento para fechas, citas o archivos de entrada. No lanzar la prueba del panel desde su formulario para este fin: el comando genera los datos de la semana y despacha la alarma por sí mismo.

1. El productor local calcula mañana a D+7 en Bogotá, consulta el calendario web público del Ordo y comprueba los encabezados de cada día. No recibe ni reutiliza una sesión del panel. Si se le presenta un desafío, se detiene la consulta, conserva lo ya verificado y comunica el motivo; no cambia de red, calendario o navegador. No responde a peticiones del runner ni reenvía su tráfico.
2. El productor transfiere a Actions mediante GitHub CLI únicamente las referencias y metadatos públicos acotados o los diagnósticos. No se transmiten textos bíblicos, credenciales del panel ni cookies. El permiso de disparo en GitHub es el límite de confianza del productor; no hay una firma de la CEC. No suministrar entradas a mano. Un disparo manual sin el productor no acredita la validación.
3. Actions recalcula la semana y comprueba edición, fecha y día de la semana, antigüedad máxima de una hora, revisión de código, URL, cita, variante y duplicados. No usa entregas vencidas al reejecutar un job. Para otra corrida, volver a iniciar **el comando**. Las credenciales de lectura quedan en GitHub; el resumen público no incluye los identificadores ni rótulos privados del panel.
4. Actions comprueba el arranque de Chromium y usa una sola sesión temporal del panel. El primer GET comprueba el acceso sin credenciales ni redirecciones. `Acceso GET` informa etapa, código HTTP (0 si no hubo respuesta) y milisegundos. Si hay un rechazo o desafío, se detiene. Hasta dos GET de navegador completan el límite de tres: solo se reintenta ante fallos transitorios. No se repite el envío de credenciales. Después de iniciar sesión se permite únicamente GET y HEAD. El catálogo, las asignaciones y las búsquedas dirigidas usan páginas y límites de tiempo independientes. Las lecturas realizadas se conservan si falla la siguiente etapa. Los archivos de trabajo se eliminan al salir.
5. Abrir el enlace que devuelve el comando y revisar el resumen del job `alarma / solo-resumen`, no solo el resultado verde. Confirmar siete filas con cita, procedencia y hora de extracción, los conteos del catálogo, los controles de búsqueda y el estado de cada fecha. `incomplete` indica evidencia pendiente: consultar los motivos agrupados por etapa, intentos y fechas. `login_abrir_formulario_tiempo_agotado` es un problema anterior al envío de credenciales; no significa contraseña incorrecta. Una respuesta vacía no acredita ausencia. `faltante` en el registro diario no implica fichas ausentes; `listo_para_armar` tampoco crea el día.

Mientras la alarma no esté en la rama predeterminada, el flujo de prueba de panel tiene una entrada de productor limitada a la rama del PR, sin cambiar la prueba ordinaria. La corrida no instala un runner local, no inicia un servicio persistente y no necesita una tabla anual. Depende de que el equipo que inicia el proceso tenga acceso normal a la web oficial. Para pasar a producción hay que revisar el disparador al integrar la rama, acordar el equipo autorizado y aprobar horario y avisos por separado.

## Antecedentes del piloto de tres días

- El [PR #1](https://github.com/gpersal/diocese-automation/pull/1) se abrió en borrador. Este historial no describe la configuración vigente.
- Entorno `alarma-correo`: GitHub permite exclusivamente la rama `main`. El borrador no tiene acceso a los secretos de envío. El repositorio no tiene runners propios registrados.
- Gmail aislado: [corrida del PR #2](https://github.com/gpersal/diocese-automation/actions/runs/48395624317) recibida en el buzón piloto. El [paso integrado con Gmail simulado](https://github.com/gpersal/diocese-automation/actions/runs/48434514083) pasó. Después, el [aviso editorial ficticio](https://github.com/gpersal/diocese-automation/actions/runs/48437666041) llegó a «Recibidos» a las 19:12 (Bogotá) del 9 de diciembre de 2026, en el primer y único intento.
- Panel: la [corrida real](https://github.com/gpersal/diocese-automation/actions/runs/48433372329) usó citas del Ordo preparadas el mismo día y verificó los tres días sin escribir ni enviar correo. Resultado: cuatro presencias, tres faltantes y Guadalupe sin verificar. Juan quedó fuera de la cobertura por una ficha sin cita.
- Fuente oficial: el Ordo devolvió HTTP 403 desde Actions y el Evangelio diario de la CEC no cubrió las tres fechas futuras en el piloto.

## Prueba de recepción: completada con datos ficticios

1. Con autorización expresa, se publicó solo la prueba separada en [`main` (`1b2ed1e`)](https://github.com/gpersal/diocese-automation/commit/1b2ed1eb2ca7fbe639529d575e6a4dce4cd1647f). El workflow del video y los horarios no cambiaron.
2. Se ejecutó el caso `editorial_simulado` con confirmación explícita. Actions registró `prueba_editorial_aceptada` y el destinatario confirmó la recepción con una captura. El mensaje estaba marcado `[PRUEBA]` y diferenciaba una falla ficticia de fuente de un faltante ficticio. No se consultó ni modificó el panel.
3. Durante esa prueba, el PR #1 estaba en borrador y el entorno de correo limitado a `main`. La autorización anterior solo cubría un aviso ficticio; no cubre otro correo, una fusión del PR #1 ni la activación diaria.

## Alternativa institucional (no requerida para el piloto web)

1. El [plan](../PLAN_ALARMA_EDITORIAL.md) contiene un borrador de solicitud al Departamento de Liturgia de la CEC, no enviado.
2. Si la CEC ofrece una API, un feed o una exportación programada, verificar desde el runner exactamente la ventana de mañana a siete días en `America/Bogota`, con procedencia y celebración por fecha. No publicar textos completos ni reutilizar una muestra fija cuando hay una discrepancia.
3. Si la vía autorizada exige infraestructura propia, revisar una opción aislada y privada con el responsable. No registrar un equipo personal como runner de este repositorio público ni sortear el 403.

## Aceptación

Para la [aceptación técnica de fase 2](../specs/revision_anticipada_dios_hoy.spec.md) se requiere evidencia de una semana real en Actions sin datos manuales y las pruebas del aviso con transporte simulado. El correo real y la activación diaria requieren autorización explícita separada.
