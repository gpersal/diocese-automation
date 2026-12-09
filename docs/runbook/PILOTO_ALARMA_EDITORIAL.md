# Piloto de aceptación de la alarma editorial

## Estado comprobado

- [PR #1](https://github.com/gpersal/diocese-automation/pull/1): abierto en borrador. La alarma solo tiene disparo manual; `solo_resumen` es el modo predeterminado.
- Entorno `alarma-correo`: GitHub permite exclusivamente la rama `main`. El borrador no tiene acceso a los secretos de envío. El repositorio no tiene runners propios registrados.
- Gmail aislado: [corrida del PR #2](https://github.com/gpersal/diocese-automation/actions/runs/48395624317) recibida en el buzón piloto. El [paso integrado con Gmail simulado](https://github.com/gpersal/diocese-automation/actions/runs/48434514083) pasó, pero no prueba recepción real.
- Panel: la [corrida real](https://github.com/gpersal/diocese-automation/actions/runs/48433372329) usó citas del Ordo preparadas el mismo día y verificó los tres días sin escribir ni enviar correo. Resultado: cuatro presencias, tres faltantes y Guadalupe sin verificar. Juan quedó fuera de la cobertura por una ficha sin cita.
- Fuente oficial: el Ordo devolvió HTTP 403 desde Actions y el Evangelio diario de la CEC no cubrió las tres fechas futuras en el piloto.

## Decisión 1: Prueba de recepción integrada

1. Mantener el PR #1 en borrador y el entorno limitado a `main`. No habilitar secretos en ramas de prueba ni activar un horario.
2. Si el responsable autoriza una prueba real, revisar primero un cambio separado y mínimo para `main`: reutilizar el disparador manual protegido del PR #2 y añadir un caso de prueba explícito con datos ficticios. El cambio no debe incorporar el lector del panel, crear un horario ni modificar el workflow del video.
3. Con autorización para publicar ese cambio y enviar un solo mensaje al buzón piloto ya configurado, ejecutar el nuevo caso desde `main`. El asunto debe identificarlo como prueba; verificar en Actions la aceptación y pedir al destinatario confirmación de recepción. No cambiar remitente ni destinatario durante el ensayo.
4. Registrar por separado el resultado del transporte y del informe simulado. Esta prueba no significa que las fuentes reales estén disponibles. Si el responsable prefiere esperar, no cambiar `main` y dejar este punto pendiente.

## Decisión 2: Fuente oficial con anticipación

1. Solicitar al [Departamento de Liturgia de la CEC](https://www.cec.org.co/cec/departamentos/liturgia) un canal permitido para consultar de forma automática las referencias de las próximas tres fechas del calendario colombiano. El [plan](../PLAN_ALARMA_EDITORIAL.md) contiene un borrador de solicitud, no enviado.
2. Si la CEC ofrece una API, un feed o una exportación programada, verificar desde el runner exactamente la ventana de mañana a tres días en `America/Bogota`, con procedencia y celebración por fecha. No publicar textos completos ni reutilizar una muestra fija cuando hay una discrepancia.
3. Si la vía autorizada exige infraestructura propia, revisar una opción aislada y privada con el responsable. No registrar un equipo personal como runner de este repositorio público ni sortear el 403.

## Aceptación

La alarma se considera operativa cuando una ejecución real verifica la ventana móvil sin respaldo manual, preserva los casos sin evidencia, y se confirma la recepción del aviso integrado en el buzón autorizado. Activar avisos diarios es una decisión separada que requiere autorización explícita.
