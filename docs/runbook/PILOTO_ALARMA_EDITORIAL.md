# Piloto remoto de la alarma editorial

**Alternativa A en reserva.** No configurar el token de esta página para la
[ruta B elegida](ENTREGA_ORDO_CLOUDFLARE.md). En A, la solicitud parte de GitHub y la respuesta de
Cloudflare vuelve por la misma conexión. No requiere permisos de GitHub en Cloudflare, una
compilación de Workers, una URL pública, un cron, un fichero cargado a mano o un segundo flujo.
El respaldo del video tiene autorización independiente y no se modifica.

### Único permiso pendiente en la revisión del 15 de diciembre

1. En [tokens de Cloudflare](https://dash.cloudflare.com/profile/api-tokens), crear un token
   personalizado para el Ordo. Asignar solo **Account → Browser Run → Edit** y limitar **Account
   Resources** a la cuenta que corresponde a `CLOUDFLARE_ACCOUNT_ID`. No habilitar gestión de
   Workers, DNS, GitHub ni otras cuentas. [Permiso requerido](https://developers.cloudflare.com/browser-run/script/).
2. En [secretos del repositorio](https://github.com/gpersal/diocese-automation/settings/secrets/actions),
   elegir **New repository secret**. Nombre: `CLOUDFLARE_BROWSER_RUN_TOKEN`. Introducir el valor
   directamente allí. No es una variable de compilación ni un secreto del entorno de Gmail.
3. Comprobar solo que figure el nombre. La presencia no acredita que el permiso sea válido.
   No iniciar una lectura sin autorización. El cupo diario es compartido y se renueva a las
   [00:00 UTC](https://developers.cloudflare.com/browser-run/limits/) (19:00 en Colombia).

### Medición de la sesión del Ordo

El paso del Ordo anota en el resumen, por intento, el valor de `X-Browser-Ms-Used` convertido a segundos.
Es tiempo acumulado hasta la respuesta, no CPU ni consumo final de la cuenta. Si no está disponible,
el informe dice «sin medición», nunca cero. Se desactiva la grabación y se solicita un máximo de 10 s
de inactividad, no de duración total. El lector pide [cerrar la sesión](https://developers.cloudflare.com/api/browser-run/devtools/browser/methods/delete/)
al terminar cada intento. `closed` confirma cierre; `closing` solo confirma la solicitud;
`no_encontrada`, `sin_referencia`, `sin_respuesta` o `sin_confirmar` no permiten acreditarlo.
Un cierre incierto no borra los datos ni dispara otra lectura. Los ID de sesión y valores de acceso
no forman parte del resumen. El trabajo pesado usa Chromium de GitHub, no Browser Run.

## Antes de la prueba

- Aplicar primero los [límites de Cloudflare y criterio de parada](../PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada).
  No disparar la prueba con saldo desconocido o insuficiente ni sesiones abiertas. Registrar
  hora, saldo previo y posterior, cobertura y cierre. Una prueba con navegador remoto y datos
  ficticios también consume cuota. La validación local no sustituye la aceptación remota.
- Usar la rama `codex/alarma-editorial` del [PR de la alarma](https://github.com/gpersal/diocese-automation/pull/1). Ningún componente operativo depende de un Mac, de una sesión previa ni de una tabla de referencias.
- Configurar como [secretos de Actions](https://github.com/gpersal/diocese-automation/settings/secrets/actions) `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_BROWSER_RUN_TOKEN` con un token dedicado de la cuenta y permiso [Browser Run - Edit](https://developers.cloudflare.com/browser-run/script/). El paso de extracción no recibe credenciales del panel. No copiar el token en el código, el chat o las entradas.
- El panel utiliza los secretos existentes `DIOCESIS_USERNAME` y `DIOCESIS_PASSWORD` en un paso separado. Para evaluar el armado, definir la [variable de Actions](https://github.com/gpersal/diocese-automation/settings/variables/actions) `DIOCESIS_AUTHOR_NAME` con el valor aprobado en formato `Monseñor Nombre Apellidos`. La reflexión base es el literal diocesano `Reflexión del día:`. Si falta el autor, no se inventa ni se da por lista una fecha.
- Para iniciar desde GitHub mientras la alarma no esté en la rama por defecto, usar el [workflow de diagnóstico](https://github.com/gpersal/diocese-automation/actions/workflows/diocesis-panel-readonly-dry-run.yml) únicamente en la rama del PR, con `alarma_remota=true` y `probe_real_panel=false`. Si la interfaz de la rama predeterminada aún no muestra ese campo, usar la CLI de GitHub **solo como disparador** de la revisión, desde cualquier cliente autorizado:

```bash
gh workflow run diocesis-panel-readonly-dry-run.yml -R gpersal/diocese-automation --ref codex/alarma-editorial -f alarma_remota=true -f probe_real_panel=false
```

## Evidencia de una corrida

1. El runner alojado de GitHub calcula mañana a D+7 en Bogotá y envía a [Browser Run](https://developers.cloudflare.com/browser-run/script/) únicamente el código del lector y esas fechas. No hay sesión persistente ni despliegue de Worker. No reintentar ante un desafío o rechazo. No existe fuente secundaria de evangelios.
2. El mismo job filtra la respuesta, verifica las fechas, la edición, la vigencia, la celebración, la variante y las citas. Se conserva la evidencia litúrgica del día y del domingo que confirma la semana, si aplica. El JSON temporal no es una entrada del operador ni se publica como artefacto.
3. El cotejo conserva las fechas válidas aun si falla una fuente. Prioridad al santo aplicable del Ordo; ACI de respaldo y solo provisional si falta el Ordo. Una portada o paginación no comprobada no acredita ausencia de santos.
4. El panel se lee en una sesión temporal: GET inicial sin credenciales, hasta dos GET del navegador, sin repetir credenciales. Tras el inicio de sesión solo se admiten GET y HEAD. Un GET HTTP 200 no prueba que el catálogo ni el calendario se hayan leído. Se evalúan por separado.
5. Revisar las siete filas, sus fuentes, controles de búsqueda, asignaciones y diagnósticos en `alarma / solo-resumen`. El control final conserva el resumen y marca el job con error si no se acredita la lectura remota de las siete fechas o el catálogo. Un job verde no implica que no queden pendientes editoriales. `browser_run_no_configurado` significa que la configuración no permitió iniciar la API. No contar datos de otro job para completar la semana. Consultar [evidencia por fecha](../TODO.md).
6. No hay interruptor de escritura en el workflow. El armado solo acepta el panel de prueba en memoria; valida asociaciones y relectura y prepara el [aviso simulado](../PLAN_ALARMA_EDITORIAL.md#detalle-de-días-creados-en-el-correo). El informe público no contiene el detalle privado de la relectura.

La prueba no activa un horario ni prueba puntualidad. No hay Gmail, publicación ni cambio en el video. Para probar que el equipo estuvo físicamente apagado, registrar esta condición aparte; la independencia del código no demuestra el estado eléctrico del equipo.

## Historial: piloto local anterior

El piloto con productor en el equipo del operador quedó retirado. Su éxito no valida la ruta remota. Los apartados siguientes conservan antecedentes y no son instrucciones para activar el correo.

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

Para la [aceptación técnica remota de fase 2](../specs/revision_anticipada_dios_hoy.spec.md) se requiere evidencia de una semana real en Actions con Browser Run, sin equipo personal ni datos manuales y las pruebas del aviso con transporte simulado. El correo real y la activación diaria requieren autorización explícita separada.
