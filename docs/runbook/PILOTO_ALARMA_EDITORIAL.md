# Piloto de aceptación de la alarma editorial

## Estado comprobado

- [PR #1](https://github.com/gpersal/diocese-automation/pull/1): abierto en borrador. La alarma solo tiene disparo manual; `solo_resumen` es el modo predeterminado.
- Entorno `alarma-correo`: GitHub permite exclusivamente la rama `main`. El borrador no tiene acceso a los secretos de envío. El repositorio no tiene runners propios registrados.
- Gmail aislado: [corrida del PR #2](https://github.com/gpersal/diocese-automation/actions/runs/48395624317) recibida en el buzón piloto. El [paso integrado con Gmail simulado](https://github.com/gpersal/diocese-automation/actions/runs/48434514083) pasó. Después, el [aviso editorial ficticio](https://github.com/gpersal/diocese-automation/actions/runs/48437666041) llegó a «Recibidos» a las 19:12 (Bogotá) del 9 de diciembre de 2026, en el primer y único intento.
- Panel: la [corrida real](https://github.com/gpersal/diocese-automation/actions/runs/48433372329) usó citas del Ordo preparadas el mismo día y verificó los tres días sin escribir ni enviar correo. Resultado: cuatro presencias, tres faltantes y Guadalupe sin verificar. Juan quedó fuera de la cobertura por una ficha sin cita.
- Fuente oficial: el Ordo devolvió HTTP 403 desde Actions y el Evangelio diario de la CEC no cubrió las tres fechas futuras en el piloto.

## Prueba de recepción: completada con datos ficticios

1. Con autorización expresa, se publicó solo la prueba separada en [`main` (`1b2ed1e`)](https://github.com/gpersal/diocese-automation/commit/1b2ed1eb2ca7fbe639529d575e6a4dce4cd1647f). El workflow del video y los horarios no cambiaron.
2. Se ejecutó el caso `editorial_simulado` con confirmación explícita. Actions registró `prueba_editorial_aceptada` y el destinatario confirmó la recepción con una captura. El mensaje estaba marcado `[PRUEBA]` y diferenciaba una falla ficticia de fuente de un faltante ficticio. No se consultó ni modificó el panel.
3. La alarma del PR #1 reutiliza el formateador publicado en `main`. El PR permanece en borrador y el entorno de correo sigue limitado a `main`. La autorización anterior solo cubría un aviso ficticio; no cubre otro correo, una fusión del PR #1 ni la activación diaria.

## Fuente oficial con anticipación: pendiente

1. Solicitar al [Departamento de Liturgia de la CEC](https://www.cec.org.co/cec/departamentos/liturgia) un canal permitido para consultar de forma automática las referencias de las próximas tres fechas del calendario colombiano. El [plan](../PLAN_ALARMA_EDITORIAL.md) contiene un borrador de solicitud, no enviado.
2. Si la CEC ofrece una API, un feed o una exportación programada, verificar desde el runner exactamente la ventana de mañana a tres días en `America/Bogota`, con procedencia y celebración por fecha. No publicar textos completos ni reutilizar una muestra fija cuando hay una discrepancia.
3. Si la vía autorizada exige infraestructura propia, revisar una opción aislada y privada con el responsable. No registrar un equipo personal como runner de este repositorio público ni sortear el 403.

## Aceptación

El transporte y el formato de correo están validados con datos ficticios. La alarma se considera operativa cuando una ejecución real verifica la ventana móvil sin respaldo manual, preserva los casos sin evidencia y se confirma la recepción de su aviso en el buzón autorizado. Activar avisos diarios es una decisión separada que requiere autorización explícita.
