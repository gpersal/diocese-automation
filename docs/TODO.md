# TODO (Dinámico) – Diocese Automation

Este archivo se actualiza a medida que avanzamos. Mantiene el estado real del trabajo.

## Fase 2: correcciones de Dios Hoy

- [x] Simular preparación, comparación de variantes, cancelación, edición de título/color y relectura. 32 pruebas de revisión y armado aprobadas.
- [x] Formularios reales sin conexión: siete envíos del día y uno de santo bloqueados. Color sin campo oculto, identificador obligatorio y biografía estructurada. 33 pruebas locales aprobadas tras el ajuste.
- [x] Panel real: un único envío manual sin cambiar valores el miércoles 23 de diciembre de 2026; relectura del mismo registro sin diferencias.
- [x] Prueba real autorizada del lector local: el 1 de diciembre de 2026 se cambió temporalmente la inicial de Diciembre y se restauró. Ambas relecturas correctas; cotejo final incluyendo el video. No se ejecutó la alarma.
- [x] Título y color publicados en GitHub (8e0cbc7) y Cloudflare diaria (456f60c7-3aed-405b-b7ac-5c9493db6d8f); 32 pruebas en el paquete aislado de fase 2.
- [ ] Verificar la integración remota de título y color desde la interfaz privada.
- [x] En local: comparar Evangelio publicado y esperado, con sus variantes, y santos disponibles. 39 pruebas del armado, revisión y propuestas; además 3 pruebas del ensayo de reflexión, incluido Chromium sin red.
- [x] Ejecutar el [ensayo desconectado de reflexión](runbook/REVISION_PRIVADA.md#ensayo-desconectado-de-reflexión) con sesión temporal y comprobar los campos reales. Se bloqueó la transmisión.
- [x] Implementar edición de autor y reflexión de un solo segmento conservando formato y video.
- [x] Habilitar selección de santo y sustitución condicionada de evangelio para el marcador estándar sin video. Las demás variantes se comparan sin enviarlas.
- [x] GitHub 41b53b7 y Cloudflare diaria cae59c7c-0ec7-4fbd-a0c8-dab4ae1644c5. 46 pruebas aprobadas (incluidas cuatro aisladas de fase 3). [Alta sin red](https://github.com/gpersal/diocese-automation/actions/runs/51643382624): ruta, ficha, día, estructura y contenido comprobados.

## Fase 3: catálogo (sin desplegar)

- [x] Modelo local de propuestas y correcciones: cuatro pruebas aprobadas, sin conexión al panel ni despliegue.
- [ ] Integrar avisos 7/5/3, propuestas, creación o edición de fichas e imágenes con aprobación. Validar dimensiones y relectura.
- [x] Comparar Canva 16 con la ficha Domingo del Tiempo Ordinario del catálogo: coincide visualmente.
- [ ] Localizar o reconstruir la plantilla de Pascua con borde y espaciado vigentes; no usar 24, 25 ni 28.
- [ ] Reconstruir plantillas publicadas en capas independientes sin exigir Canva; comparar y aprobar la exportación estática.
- [ ] Más adelante: evaluar salida APNG adicional y animación sutil, con alternativa estática y prueba de compatibilidad.

## 2026-12-23: órdenes del fin de semana

- [x] Firefox: el calendario del 26 seguía indicando «Día sin registros».
  Mateo 10, 17-22 coincidió una vez; de tres Esteban, uno era el Protomártir.
  Simulación local del envío con ocho campos: un rechazo explícito con HTTP 200
  ya no conserva un acuse positivo. 16 pruebas de armado correctas. El rechazo
  simulado no identifica la causa del fallo real.

- [x] [Única confirmación del sábado desde Firefox](https://github.com/gpersal/diocese-automation/actions/runs/51371697368):
  HTTP 200, sin indicador de aplicación, fecha ausente al releer. Sin relevo.
  Se añadió clasificación de avisos visibles y conteo por evento de POST
  adicional bloqueado. No demuestra que haya ocurrido un segundo POST.
- [x] Diagnóstico manual: Adviento terminaba el 24/12. Se completó el año litúrgico
  2027 hasta el 27/11/2027. No confundir un hueco del calendario con un fallo de red.
- [x] [Verificación sin cambios](https://github.com/gpersal/diocese-automation/actions/runs/51390211086)
  y [alta única del 26](https://github.com/gpersal/diocese-automation/actions/runs/51391600279)
  desde la interfaz: creado_verificado a las 12:16:29 de Bogotá. Firefox confirmó
  San Esteban, protomártir. Se cotejó el texto pero NO los estilos. No repetir.
- [x] Implementación local: cobertura previa, aviso de 14 días, diagnósticos,
  edición del título al confirmar y control de formato en alta y relectura.
- [x] [Ensayo de solo lectura](https://github.com/gpersal/diocese-automation/actions/runs/51405824930):
  cobertura correcta para 26/12 y 11/01 y formato correcto en el editor antes de enviar.
  La consulta del título histórico del 26/12/2025 no concluyó. Regla del editor:
  usar el día del año litúrgico sin añadir el santo. Interfaz desplegada en Cloudflare.
- [ ] Confirmar formato persistido después de la próxima alta autorizada.
- [ ] El 26 existente necesita revisión de estilo y decisión de título; no
  editar sin permiso. No se solicitó el alta del domingo.

- [x] [26](https://github.com/gpersal/diocese-automation/actions/runs/51368871941)
  y [27](https://github.com/gpersal/diocese-automation/actions/runs/51368906051):
  HTTP 200 del POST, relectura ausente. La [verificación del 26](https://github.com/gpersal/diocese-automation/actions/runs/51369420802)
  encontró fecha libre y fichas sin cambios, no creó nada.
- [x] Aceptar también «Natividad» sola y clasificar futuras respuestas de alta
  sin registrar su contenido. 88 pruebas Python y 21 JS locales aprobadas.
- [ ] Determinar por qué no se confirmó el guardado. No repetir órdenes
  automáticamente; verificar calendario y pedir nueva confirmación.

## 2026-12-23: armado del 25 y 26 y selección de fichas

- [x] Distinguir clic interrumpido antes del POST de guardado no confirmado.
  En ambas órdenes se interceptó la solicitud validada, no se acreditó la
  persistencia. No reenviar. Véase el [caso](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md).
- [x] [Alarma 06:30](https://github.com/gpersal/diocese-automation/actions/runs/51321504382):
  7/7 con cobertura técnica, 5/7 con imagen de santo. El 25 y el 29 no hubo
  selección. Separamos nombre y cargos compuestos, sin excepción para Becket.
  La plantilla navideña se compara por celebración, sin enumerar nombres completos.
  Pruebas locales con inventarios simulados, incluidos homónimos y duplicados.
  Pasaron 211 pruebas Python y 66 JS; 3 omitidas por falta de GNU timeout.
  Solo cambia el procesamiento en GitHub, sin despliegue de Cloudflare.
- [ ] Comprobar en la próxima alarma el nombre literal de Becket y la selección
  de Navidad. No confundir la prueba local con confirmación del catálogo real.

## 2026-12-23: video recuperado y regresión de Guardar

- [x] Los cuatro disparos de Colombia llegaron a Guardar y Selenium rechazó el clic:
  [06:15](https://github.com/gpersal/diocese-automation/actions/runs/51318511210),
  [07:15](https://github.com/gpersal/diocese-automation/actions/runs/51329746920),
  [08:15](https://github.com/gpersal/diocese-automation/actions/runs/51341322070) y
  [09:15](https://github.com/gpersal/diocese-automation/actions/runs/51353423390).
  [09:57](https://github.com/gpersal/diocese-automation/actions/runs/51362218926): mismo fallo.
- [x] a3893fa corrigió el centrado. La [ejecución 885](https://github.com/gpersal/diocese-automation/actions/runs/51362708342)
  confirmó editor y publicación a las 10:00:30. Cierra el pendiente de escritura
  del 22. No reenviar el video. [Lección y controles](runbook/OPERACION_DIARIA.md#video-antes-de-publicar-cambios).
- [ ] Automatizar en CI la reproducción en navegador con desplazamiento animado
  y comprobar la siguiente ejecución programada sin forzar otro guardado.

## 2026-12-22: acceso y variantes del Evangelio

- [x] Distinguir fallos de acceso y evitar cerrar otra sesión por un retorno
  vencido. Reintento desde la revisión firmada. Pruebas: 15 interfaz,
  13 armado, 41 alarma y citas. Sin alta ni Browser Run.
- [x] Buscar por pasaje completo aun si desapareció la ficha previa; admitir
  sufijos «Navidad» y «Tiempo de Navidad» con variaciones de guion y espacios.
- [ ] Confirmar acceso real y nueva lectura del Evangelio del 27. La diferencia
  reportada corresponde a la cita, no a la plantilla dominical.

## 2026-12-22: guardado incierto y revisión de Navidad

- [x] [Consulta en Azure](https://github.com/gpersal/diocese-automation/actions/runs/51135433027):
  a las 13:25 Bogotá, dos lecturas por fecha mostraron libres 25, 26 y 27.
  No existen asociaciones que cotejar en esas lecturas. No repetir altas.
- [x] [Catálogo](https://github.com/gpersal/diocese-automation/actions/runs/51135989840):
  Mateo 2, 13-15. 19-23 no equivale a Mateo 2, 13-18. Contrastar la
  plantilla de la Sagrada Familia y exigir nueva aprobación ante otro ID.
- [x] Permitir solo reconsulta desde guardado incierto, incluso para órdenes
  anteriores; separar respuesta HTTP, relectura y campos distintos.
- [x] El 23/12 se comprobó el alta del 26 tras completar Navidad. Véase el registro superior.

## 2026-12-22: revisión del 25 tras el relevo

- [x] Separar el [fallo de conexión de ambas máquinas](https://github.com/gpersal/diocese-automation/actions/runs/51125704259)
  de la [verificación de solo lectura](https://github.com/gpersal/diocese-automation/actions/runs/51127560601):
  esta sí llegó al catálogo y devolvió diferencias. No hubo alta.
- [x] Reproducir localmente la colisión de la referencia actualizada con otra
  variante antigua de Juan. Validar solo la opción elegida al actualizar.
  Pruebas locales: 15/15, incluida la denegación de otra clave o versión.
- [x] Publicado en main (eddd864) y Worker de revisión diaria
  72cb89fc-9fba-4251-b334-1641488b2165. Firefox: casilla habilitada,
  «Revisar esta fecha» y «Confirmar y crear 1 día». Se pulsó «Volver»;
  sin orden, escritura en el panel ni Browser Run.
- [x] Al elegir una variante, volver a mostrar el santo o plantilla junto
  al evangelio a tamaño normal en escritorio. Permitir cambiar la elección
  antes de aprobar y mantener legible la vista móvil.
- [x] Diferenciar en la lista lateral las casillas deshabilitadas por estado
  (ya existe, requiere revisión, error, en proceso, creado) con icono,
  color y etiqueta accesible. No depender solo del color o la opacidad.
- [x] Distinguir cola de verificación, armado y revisión manual por texto y color.
- [x] [Simulación en Azure](https://github.com/gpersal/diocese-automation/actions/runs/51132380664):
  13/13 por máquina. Migradas ambas máquinas de armado a Windows en 4c0a430.
  Ver [diagnóstico](runbook/REVISION_PRIVADA.md#red-del-ejecutor).
- [ ] Comprobar conectividad y resultado en la próxima orden del editor, sin
  relanzar ni repetir ninguna orden durante la migración.
- [ ] Correlacionar los fallos de conexión con los registros del alojamiento.

## 2026-12-22: fase 2B, relevo antes de iniciar sesión

- [x] [25 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/51118379670)
  y [26 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/51118859857):
  sondeos sin conexión, acceso interrumpido antes del calendario. Ninguna alta
  enviada; el editor comprobó que los días no existían. No reenviar estas órdenes.
- [x] Segunda máquina condicionada a fallo transitorio antes de las credenciales,
  relevo firmado y diagnóstico por etapa. 61 pruebas Node y 15 del emulador
  aprobadas sin panel real ni Browser Run.
- [ ] En una orden nueva autorizada validar el alta de una fecha libre y luego
  un lote. Si hay relevo real, verificar la continuidad en el mismo run y el
  resultado de cada fecha. No provocar fallos ni repetir órdenes para probarlo.

## Pendientes en pausa
- [ ] **Imágenes:** revisar en Canva los diseños de santos y evangelios,
  las plantillas, el escudo vigente y las opciones de reutilización y exportación.
- [ ] Unificar la numeración del plan maestro y del plan operativo y separar
  pendientes vigentes del historial sin perder las lecciones aprendidas.

## 2026-12-22: Octava y comprobación de publicación

- [x] Reproducir el [fallo del 29](https://github.com/gpersal/diocese-automation/actions/runs/51046424954).
  Validar 5°/6°/7° y º contra la fecha, ignorar el marcador textual null y
  cotejar ACI aunque falte la lectura, sin autorizar el armado por esa vía.
  Ordo real en Chromium local: 29, 30 y 31 con cita, título y blanco.
  Pruebas: 203 Python y 59 JS aprobadas; 3 de GNU timeout omitidas en Mac.
- [x] La alarma del 23 confirmó que Becket seguía sin coincidencia (seguimiento arriba).
  No se usó Browser Run ni se escribió en el panel para estas pruebas.
- [x] Video: [GitHub 08:15](https://github.com/gpersal/diocese-automation/actions/runs/51066821226)
  pulsó Guardar, pero el [22 público](https://diocesisdeneiva.org/pastoral/espiritualidad/evangelio-del-dia?date=2026-12-22)
  inicialmente no mostró NZbMEW2qicE. A las 09:24, la [lectura verificada](https://github.com/gpersal/diocese-automation/actions/runs/51081464773)
  confirmó la fecha del formulario, una cita y un único reproductor correcto
  en el editor y en la web. Confirmado también en Chromium local. Sin reescritura.
  Verificador del video: 13 pruebas locales. Pendiente observar la ruta de
  guardado en la siguiente edición realmente ausente, sin forzar duplicados.

## 2026-12-21: cobertura real y creación con aprobación expresa

- [x] Publicado en [main](https://github.com/gpersal/diocese-automation/commit/6403fc3)
  y Worker privado ec264e26-61ba-412f-bbaa-04841f9f1ce1 al 100 %. Acceso
  sin sesión rechazado (403). No se modificaron horarios, video ni lector del Ordo.
- [x] «Verificar de nuevo» por fecha, comparación con el correo y nueva
  autorización por versión si cambian las fichas. No publicar desde una verificación.
  Prueba móvil simulada: cambio de miniatura y datos, rechazo de versión anterior
  y segunda confirmación. Ver [guía](runbook/REVISION_PRIVADA.md).
- [x] 279 pruebas: 202 de Python, 59 de Node y 15 del emulador; las tres
  [restantes de Python](https://github.com/gpersal/diocese-automation/actions/runs/50846964009)
  pasaron en Linux. Comparación simulada de siete actualizaciones con 19 JPEG
  iniciales: 1 556 660 bytes. No se midió CPU de producción con ese lote.
- [ ] Medir CPU de una comparación real autorizada. El receptor exige
  protocolo 2 para entregar verificaciones al ejecutor. No reutilizar órdenes.

- [x] Si ya existe, mostrar en la revisión privada el
  título, color, cita, santo, autor y reflexión observados frente a la propuesta.
  No tratar un campo no leído como vacío. Si la fecha está libre, exigir que
  coincidan la ficha, el texto visible y la miniatura antes de abrir el alta.
- [x] [Prueba corregida 22–24](https://github.com/gpersal/diocese-automation/actions/runs/50846825068):
  tres días existentes, seis campos leídos por fecha, autor esperado y
  reflexión visible. Una ficha por tipo y fecha. Las seis miniaturas y las seis
  huellas coinciden en dos lecturas; no se tomó solo el título. No se solicitó
  alta ni correo, no se consumió Browser Run. Las propuestas sin huella deben
  actualizarse y confirmarse de nuevo. No recuperar órdenes anteriores.

- [x] El editor confirmó recepción del correo de las 10:27. Solo consta una
  [orden para el martes 22](https://github.com/gpersal/diocese-automation/actions/runs/50835221491),
  a las 10:33. Resultado no_verificado, sin alta enviada desde ese proceso.
  Cloudflare Analytics 10:33 a 10:34 Bogotá: 6 solicitudes de revisión y 1 del
  servicio de entrega, 0 errores de ejecución; telemetría detallada HTTP 403.
- [x] [Primera lectura](https://github.com/gpersal/diocese-automation/actions/runs/50836908535)
  y [cotejo literal](https://github.com/gpersal/diocese-automation/actions/runs/50837393728):
  martes presente, Lucas 1, 46-56 y Santa Clotilde. Un registro por tipo en
  catálogos completos, coincidencia literal en ambos. No volver a crear.
  No hay evidencia sobre quién hizo el alta. No se usó Browser Run ni se escribió.
- [x] Corrección local: mensaje sin inferir ausencia, diagnóstico por etapa,
  acceso protegido tras fallo transitorio del sondeo y fecha existente antes de
  comparar fotos. Pasaron 5 pruebas del armado y 14 de interfaz y turnos.
- [ ] Validar la siguiente alta autorizada sobre una fecha libre. No repetir
  la orden del martes. Ver [procedimiento](runbook/ENTREGA_ORDO_CLOUDFLARE.md#comprobar-una-orden).
- [x] [Escudo vigente confirmado](branding/IMAGENES_GENERACION.md#auditoría-futura-del-logo):
  revisión humana con miniaturas y enlace al detalle. Se descarta el detector.
- [x] El editor descarta haber creado el martes. Autoría desconocida. Cambio
  local: informar «Ya existe · sin cambios» antes del catálogo y volver a leer
  cada fecha libre antes del formulario. 24 pruebas locales aprobadas.
- [x] [Sondeo sin conexión](https://github.com/gpersal/diocese-automation/actions/runs/50839382715):
  no hubo autenticación; no demuestra que falte una fecha ni la causa del fallo anterior.
- [x] [Relectura del 22 al 24](https://github.com/gpersal/diocese-automation/actions/runs/50839626027):
  las tres fechas ya existen con un Evangelio y un santo cada una. Solo el 22
  tuvo comparación literal previa. No solicitar otra alta para estas fechas.

- [x] [Domingo 20](https://github.com/gpersal/diocese-automation/actions/runs/50619465224)
  y [lunes 21](https://github.com/gpersal/diocese-automation/actions/runs/50791088133):
  Gmail aceptó un aviso cada día; ambos respaldos de cada mañana se detuvieron.
  Ordo: 22,701 s y 19,914 s respectivamente, cierre confirmado. Cobertura técnica
  anterior: 6/7 en ambos informes. Los días libres no son fallos de conexión.
- [x] El contador anterior solo medía fichas seleccionadas. El lunes hubo 7
  imágenes de Evangelio en 6 fechas (dos de Juan el 25) y 4 de santo/plantilla
  en 4 fechas. **No era el 100 % de la semana.** Ahora se informan por tipo
  las fechas cubiertas, las que no tienen selección y las fichas sin imagen.
- [x] [Correcciones y armado](https://github.com/gpersal/diocese-automation/commit/ea3479f):
  el 25 incluir «Natividad de Nuestro Señor Jesús» y conservar las dos fichas
  de Juan para elección literal. El 26 el Ordo sí nombraba a San Esteban,
  protomártir; faltaba aceptar el título. El 27 los dos bloques de lecturas
  coinciden en Lc 2,22-40 (larga); no combinar si difieren. Plantilla «La Sagrada
  Familia», no San Juan. El 28 «Los Santos Inocentes, mártires» es una única
  celebración y la ficha es «Santos Inocentes, mártires». No suponer que todo
  plural es una alternativa ni quitar artículos indistintamente.
- [x] [Alta desconectada](https://github.com/gpersal/diocese-automation/actions/runs/50831784084)
  y [relectura de un registro existente](https://github.com/gpersal/diocese-automation/actions/runs/50832292822).
  Sin mutaciones del panel. 216 pruebas Python aprobadas y 3 omitidas; 54 Node y
  14 de interfaz y programación aprobadas. Lectura local del Ordo del 22 al 28
  con 7 citas, títulos y colores, sin Browser Run.
- [x] Cloudflare: lector 7723862e, interfaz e324127d. Mismos horarios, sin cambios
  de video. Solo «Confirmar y crear» en una revisión nueva y vigente solicita
  una orden. No se migran aprobaciones. GitHub comprueba de nuevo el catálogo,
  identifica las fichas por ID y texto literal y exige fecha libre. Si el envío
  resulta incierto se detiene el grupo: comprobar manualmente, no repetir.
  Para pausar nuevas órdenes, deshabilitar ARMADO_HABILITADO en la interfaz.
- [x] [Ensayo del 21](https://github.com/gpersal/diocese-automation/actions/runs/50833444039):
  22 al 28 aptos, 7/7 fechas con ambas imágenes (8/8 evangelios y 7/7 santos o
  plantillas). Ocho formularios desconectados validados, entrega privada y un
  correo aceptado por Gmail a las 10:27:31. Permisos temporales retirados.
- [ ] Primera creación real solo tras confirmación del editor; verificar en la
  bandeja y en el panel. El ensayo no prueba la persistencia de una escritura.
- [ ] Video del 21: el editor confirma que el día no existía durante las cuatro
  comprobaciones del supervisor. Sin ejecución en GitHub; no se intervino el video.

## 2026-12-19: primer correo diario con revisión privada

- [x] [Alarma de las 06:30](https://github.com/gpersal/diocese-automation/actions/runs/50482045168):
  7/7 fechas verificadas (20 al 26), semana entregada y destinatario vinculado.
  Gmail aceptó el aviso y el editor abrió la vista. No hubo escritura en el panel.
- [x] **San Viator, 24/12:** la ficha existe y el editor confirmó que tiene imagen.
  Actions informó 8/8 miniaturas de Evangelio y 5/6 de Santos (`sin_imagen: 1`).
  El listado no aportó esa foto. Para seleccionar las que se recuperarían desde
  el detalle se usaba el cotejo preliminar, anterior a la búsqueda dirigida
  que confirmó que faltaba la ficha alternativa de Santa Paola Elisabetta Cerioli.
  Una vez hecho el cotejo completo, San Viator fue la única ficha disponible.
  La regresión local reproduce ese orden y verifica que, al seleccionar las fotos
  después de la búsqueda, el JPEG llega al lote privado. Sin nueva lectura real.
- [x] Corrección de miniaturas publicada en 2b73357. Véase arriba la diferencia
  entre recuperar imágenes de las fichas y cubrir las siete fechas.
- [x] **Estado anterior al despliegue del 21.** Confirmar solo registraba una decisión temporal
  en Cloudflare. No ejecuta ni encola escrituras y la decisión caduca a medianoche
  de Bogotá. Para habilitar el guardado, revalidar fecha libre, Evangelio y santo
  seleccionados, evitar duplicados y volver a leer el registro antes de indicar
  «día creado». Las aprobaciones de solo lectura no se reutilizan para publicar.

## 2026-12-18: fase 2.0, decisiones y propuesta de ejecución

- [x] [PR #7](https://github.com/gpersal/diocese-automation/pull/7) fusionado en
  [main, b6d72eb](https://github.com/gpersal/diocese-automation/commit/b6d72eb9c8428ead6cbd23945819ecd1cce8be60).
  [CI de la revisión aab423e](https://github.com/gpersal/diocese-automation/actions/runs/50412860324):
  266 pruebas aprobadas (204 Python, 50 Node y 12 de interfaz), ninguna omitida.
  El recorrido simulado verificó que los JPEG del Evangelio y de la plantilla
  dominical llegaron al lote privado con sus enlaces y no al resumen público.
- [x] **19:16 de Bogotá. [Revisión privada diaria](runbook/REVISION_PRIVADA.md#producción) habilitada.**
  GitHub entrega la semana y vincula al destinatario; solo si ambos pasos tienen
  éxito añade «Revisar y seleccionar días» al único aviso de Gmail. Si falla la
  vista, sigue el aviso sin enlace, con el requisito habitual de verificar D+1 a D+3.
  La confirmación solo registra decisiones temporales. **Panel en solo lectura.**
- [x] Worker de revisión `9e2a0da7` al 100 %, sin cron ni previews. Mismo acceso
  GitHub, nueva clave de entrega y bandeja `dios-hoy-diaria`: los identificadores
  altos y las decisiones de los pilotos no pasan a producción. API sin sesión 403,
  inicio GitHub 303 al destino previsto; ambas entregas sin firma 403 y con firma
  válida pero cuerpo vacío de datos (`{}`) 400, sin crear un lote. Pasaron las
  51 pruebas locales focalizadas (13 de interfaz y turnos, 35 Python, 3 de miniaturas).
  Ordo `6a5f2f09` y turnos intactos. Sin Browser Run ni correo adicional al conectar.
- [x] **19/12 a las 06:30, Bogotá:** primera comprobación diaria registrada arriba.
- [ ] **Día 19:** en la lectura del 18, fichas disponibles, día sin armar.
  Confirmar en el panel antes del video, que necesita el Evangelio ya asignado.
  Un día libre verificado no bloquea el correo. El aviso del 19 revisa del 20
  al 26 (D+1 a D+7), no vuelve a incluir el propio 19.
- [x] **18:15, Bogotá. Lectura única autorizada para la vista real.** Saldo antes
  de abrir: 586,012 s, mayor que los 180 s exigidos. Ordo 19 a 25 de diciembre:
  siete citas verificadas al primer intento, incluidas la feria de Adviento
  del 24 (Lc 1,67-79) y la misa del día del 25, forma larga (Jn 1,1-18).
  Respuesta en 14.192 ms, cierre `closed`, consumo efectivo 15,274 s y saldo
  570,738 s sin sesiones abiertas. No confundir tiempo de respuesta con consumo.
- [x] Piloto `7a66cc57`: la muestra ficticia y sus decisiones quedan en su bandeja
  anterior, separadas de la semana real por `REVISION_SAMPLE_RUN`. 11 pruebas
  locales aprobadas. Los respaldos diarios detienen la ejecución si Gmail aceptó
  el aviso. Esta [prueba manual de lectura](https://github.com/gpersal/diocese-automation/actions/runs/50408783744)
  usa un flujo aislado, sin pasos de correo ni de publicación. No cambiar los
  controles de los turnos para hacer pruebas de la vista.
- [x] **18:18, Bogotá. Semana real en la interfaz privada.** Se verificaron 7/7
  fechas en el panel (453 Evangelios y 400 santos en catálogo). Ninguna estaba
  armada. Del 19 al 24 hay una ficha compatible de Evangelio por fecha y seis
  propuestas revisables. El 20 corresponde la plantilla dominical, no Santo
  Domingo de Silos. El 24 hay ficha para uno de los dos nombres de ACI.
  El 25 hay dos opciones de ficha para un solo pasaje (Jn 1,1-18) y no se
  identificó plantilla de Navidad/Natividad: no se ofrece armar el día.
- [x] Entrega y vinculación del destinatario: HTTP 201 en ambos casos; lectura
  sin sesión: 403. Sin artefactos en Actions. Retirado el secreto temporal de
  GitHub y rotada solo la clave de entrega del piloto (`c055bc16`, sin cron).
  La sesión del editor es independiente. La alarma sigue en `6a5f2f09` con
  los tres horarios. No se envió otro correo ni se escribió en el panel.
- [x] El editor revisó en la vista las alternativas de Juan y confirmó la
  diferencia de espaciado. Los enlaces del piloto no abren la nueva bandeja.
- [x] **Miniaturas:** ya faltaban en el lote de Actions antes de la entrega
  (0 de 8 opciones de Evangelio; no se contó el santoral). Prueba local con
  HTML simulado: una foto dentro del bloque del título se exporta; una foto
  en un bloque hermano de la misma tarjeta no, y dos fotos elegibles se
  descartan por ambigüedad. El diagnóstico real se detalla a continuación.
- [x] **Causa observada (18/12):** la [primera muestra](https://github.com/gpersal/diocese-automation/actions/runs/50411122247)
  leyó solo el listado, 10 filas de Evangelios y 10 de Santos, con 20 enlaces
  de detalle y 0 imágenes de ficha. La [segunda muestra](https://github.com/gpersal/diocese-automation/actions/runs/50411297053)
  abrió una ficha de cada catálogo en lectura: ambas mostraban la ilustración
  en `main figure img`, separada de las dos imágenes de cabecera.
- [x] **Corrección publicada:** reutilizar la imagen del listado
  o abrir únicamente los detalles observados y seleccionados, con una sola
  sesión, sin entrar a editar. Máximo 21 rutas únicas y presupuesto de 65 s.
  Solo contadores en el resumen. Las referencias literales se conservan.
  La interfaz enlaza al detalle del panel, al calendario del Ordo y a las
  fichas de ACI o al santoral del mes. No afecta el correo si falla una imagen.
- [x] **JPEG reales verificados.** La [primera conversión](https://github.com/gpersal/diocese-automation/actions/runs/50411970818)
  se detuvo en el acceso al panel; no consta si se enviaron credenciales.
  El [nuevo sondeo](https://github.com/gpersal/diocese-automation/actions/runs/50416175075)
  agotó 15 s antes de HTTP y sin credenciales. La [segunda máquina](https://github.com/gpersal/diocese-automation/actions/runs/50416311412)
  recibió HTTP 200 en 278 ms. Una sesión de lectura, 10 filas por catálogo,
  solo dos detalles abiertos. Se generó y decodificó un JPEG de Evangelio
  (320 x 187, obtención en 609 ms) y otro de Santo (320 x 192, 621 ms).
  Sin guardar imágenes, usar Browser Run, enviar correo ni editar el panel.
  Es una muestra de conversión, no el recuento de la semana del 19.
- [ ] **25/12:** el editor encontró un diseño en ACI Prensa y prevé crear la
  plantilla en Santos. Recomendación ya probada: «Navidad del Señor». Según
  su revisión no aparece un santo en los dos años anteriores. Solo localizó
  un Evangelio titulado «Solemnidad de la Navidad». Confirmó que las dos citas
  de Juan se distinguen por el espaciado. Comparar texto e ilustración de
  ambas fichas, sin inferir duplicidad ni usar el Evangelio como plantilla.

- [x] **Acceso directo con GitHub, sin Zero Trust.** [Pasos del piloto](runbook/REVISION_PRIVADA.md#piloto-aislado-con-github).
  Se mantiene la interfaz gráfica, miniaturas y selección múltiple. Inicio con estado
  y PKCE, ID numérico autorizado y sesión de 30 min. El token no se guarda. La entrega
  usa otra clave y firma el contenido y destino; no da permiso para leer ni decidir.
- [x] **Prueba de carga en Cloudflare, 16:53 a 16:57 de Bogotá.** Semana ficticia de
  893.924 bytes, 19 JPEG, Chromium local y Worker/SQLite reales, respuestas de OAuth
  simuladas. La primera carga terminó pero consumió 12 ms de CPU del Worker.
  Se dejó la firma en el Worker y se trasladó el análisis del JSON al Durable Object.
  Dos recorridos completos después del ajuste (28 solicitudes HTTP). CPU en ms por
  solicitud, no tiempo de reloj:

  | Recorrido | Carga | Vincular | Inicio / retorno | Leer / releer | Confirmar 7 | Máximo Worker |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | Primero tras desplegar | 7 | 3 | 4 / 8 | 5 / 7 | 2 | 8 |
  | Segundo | 7 | 2 | 3 / 3 | 4 / 4 | 1 | 7 |

  En ambos: 7/7 decisiones releídas, 403 sin sesión, 409 al repetir, cierre correcto.
  El Durable Object usó hasta 37 ms de su presupuesto independiente. Se eliminó
  el Worker temporal y se comprobó la retirada de su almacenamiento. No extrapolar
  la CPU del retorno simulado al ingreso real de GitHub.
- [x] Desplegado el código con proveedor real en `diocesis-revision-prueba`
  (`c3ec598d`), sin URL pública, vistas previas ni cron. Carga privada de datos
  ficticios: 201 en entrega y vinculación (7 y 1 ms), 403 sin sesión tanto antes
  como después. Sin los dos secretos OAuth, el inicio devuelve 503 y no muestra datos.
  Comprobada `diocesis-ordo-entrega` en `6a5f2f09` al 100 %, cron `30 11,12,13 * * *`
  UTC. Sin Browser Run, panel, correo ni cambios de producción.
- [x] Paquete aislado: 199 pruebas Python, 47 Node y 9 del emulador aprobadas;
  3 omitidas por GNU `timeout` no disponible. YAML de turnos y correo comprobado.
- [x] **17:04, Bogotá. Piloto OAuth** `diocesis-revision-prueba` (`364080a6`).
  Verificados los nombres de los dos secretos en Production y el ID de la cuenta
  autorizada. Se habilitó solo workers.dev del piloto, sin previews ni cron.
  API sin sesión 403, página de entrada 200, inicio OAuth 303 a GitHub con retorno
  exacto, estado y PKCE, sin solicitar permisos adicionales. Un primer 404 al
  habilitar la ruta no reapareció en dos comprobaciones seguidas. No se exponen
  credenciales ni se acepta la sesión de GitHub CLI como prueba del inicio web.
  GitHub respondió 302 hacia su pantalla de inicio de sesión. Eso no comprueba el
  intercambio de código por token, que requiere el consentimiento del titular.
  Cuatro pruebas locales aprobadas, incluida la semana ficticia de 893.924 bytes.
- [x] **17:07, Bogotá. Repetición de carga** en Cloudflare con identidad simulada
  y datos ficticios (19 JPEG, siete días, 893.924 bytes). En las 14 solicitudes el
  Worker consumió como máximo 3 ms de CPU por solicitud: carga 3, vinculación 1,
  inicio y retorno simulados 2 cada uno, lectura y relectura 3 cada una, confirmación 1.
  Durable Object: máximo 14 ms aparte. Se verificaron las variantes, 7/7 decisiones,
  rechazo del duplicado (409) y cierre. Worker temporal y almacenamiento retirados.
  El piloto OAuth sigue disponible sin cron ni previews. Alarma al 100 % en
  `6a5f2f09`, mismos horarios 06:30, 07:30 y 08:30. Sin usar Browser Run, panel o Gmail.
- [x] **17:31, Bogotá. Corrección del enlace OAuth del piloto** (`ea0270cf`).
  El titular vio un 404 de GitHub. Se comprobó que el identificador enviado
  tenía un espacio a cada lado (22 caracteres en vez de 20). Una prueba de
  regresión reprodujo el envío con espacios antes del cambio. Ahora se recortan
  los extremos del ID y del secreto tanto al validar como al usarlos. No se
  admiten campos vacíos ni espacios internos. Pasaron las 10 pruebas locales.
  En Cloudflare se verificó el ID limpio y el retorno exacto; siguen los siete
  secretos, sin cron ni previews. Alarma `6a5f2f09` y horarios intactos, sin
  Browser Run, correo ni panel. El 302 de GitHub para visitantes sin sesión
  no acredita la aceptación del cliente ni el acceso del titular.
- [x] **Ingreso real con GitHub y medición del piloto** (`ea0270cf`, semana ficticia).
  El titular abrió la vista restringida tras corregir el ID y observó que se
  conservaban decisiones al volver. [Métricas del Worker](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)
  filtradas por `diocesis-revision-prueba`, 18/12 de 17:35 a 17:46 inclusive
  (Bogotá, 22:35 a antes de 22:47 UTC). Se excluyen las comprobaciones de 17:31.
  Son agregados del piloto, no mediciones por usuario ni trazas de cada botón.
  - 47 solicitudes: 113,388 ms de CPU de ejecución en total, media 2,413 ms,
    mediana 1,433 ms, P90 5,296 ms. Máximo real (`max.cpuTime`) **9,433 ms**
    en un 303 a las 17:42. Margen de 0,567 ms frente a los 10 ms por solicitud.
    Arranque de instancias: 44,597 ms aparte. No extrapolar el margen a futuras cargas.
  - 40 respuestas 200, 6 redirecciones 303 y un 403 a las 17:43. Sin errores
    de ejecución. No se conoce la ruta ni la causa del 403. No atribuir el
    máximo a guardar una decisión ni inferir cuántas fechas se confirmaron.
  - [Bandeja de Cloudflare](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/):
    15 llamadas, 84,714 ms de CPU por separado, sin errores ni cortes por CPU.
    Medición histórica, sin relanzar la alarma, abrir Browser Run, consultar
    el panel, enviar correos ni registrar parámetros de retorno o cookies.
- [x] **Qué guarda la prueba:** revisar la selección solo abre la vista previa.
  Confirmar un grupo o dejar una fecha pendiente escribe inmediatamente en la
  bandeja del Worker y relee el lote. No espera las siete fechas ni llama a
  Actions. Las casillas y variantes aún no confirmadas solo viven en la página.
  Sesión de 30 minutos; lote y decisiones caducan al cambiar el día de Bogotá o
  al entrar una versión más reciente. No reutilizar aprobaciones para publicar.
- [ ] Comprobar el cierre de sesión con el titular desde la bandeja diaria.
- [x] **Integración diaria, distinta del ensayo manual del 18/12.**
  La [alarma matutina](https://github.com/gpersal/diocese-automation/actions/runs/50286264169)
  envió el aviso sin entrega privada. No repetir ese despacho ni reutilizar
  decisiones del piloto para publicar.
  El primer envío con enlace se comprobará en el turno ordinario del 19.
  Solo el cron habitual consulta el Ordo con Browser Run; abrir la vista no lo usa.

### Antecedentes del piloto y pendientes de producción

- [x] Preparado el [piloto con GitHub](runbook/REVISION_PRIVADA.md#piloto-aislado-con-github)
  en `diocesis-revision-prueba` (`cba18217`), sin dirección pública, vistas previas,
  cron, credenciales ni conexión a la alarma. Se conserva `diocesis-ordo-entrega`
  en `6a5f2f09` al 100 % y sus tres horarios. No se usaron Browser Run, Gmail ni panel.
  Prueba **local** de 893.924 bytes con [19 JPEG ficticios](../cloudflare/revision/carga.fixture.mjs)
  y confirmación de siete días: 33 pruebas Python y 6 de la vista aprobadas. El emisor
  se identifica en ambas entregas según la [guía de workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#browser-integrity-check-on-workersdev).
- [x] **Alternativa descartada:** Access devolvió HTTP 403, `access.api.error.not_enabled`.
  Se sustituyó por OAuth directo; no hace falta activar Zero Trust.
- [x] **CPU de la [vista de selección múltiple](../cloudflare/revision/worker.mjs) en Cloudflare**
  (16:30 a 16:33, Bogotá; código `4e6244d`). Seis recorridos completos con semanas
  ficticias, dos de 242.560 bytes (15 JPEG, 1280 px) y cuatro de 894.564 bytes
  (19 JPEG, 375 px; máximo admitido 900.000). Chromium local, conexión privada al
  Worker y SQLite reales. Firmas RS256 verificadas con identidades y claves de
  prueba, sin consultar el proveedor de Access. En los seis se eligieron variantes,
  se canceló la primera previsualización, se confirmaron y releyeron 7/7 decisiones
  y se rechazó la repetición (409). También se comprobó el rechazo sin identidad,
  con otra cuenta y antes de vincular al destinatario (403).
- [x] **Resultado: máximo 8 ms de CPU del Worker por solicitud**, en la carga grande
  inmediatamente después de desplegar. [Registro en vivo](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/)
  con `cpuTime` completo para 5 recorridos (40 solicitudes normales); se excluyó de
  la comparación uno grande con trazas incompletas. Máximos por operación en ms:

  | Semana | Cargar | Vincular | HTML/CSS/JS por recurso | Leer o releer | Confirmar 7 |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | 15 miniaturas (2 recorridos) | 5 | 2 | 1 | 2 | 2 |
  | 19 miniaturas (3 recorridos) | 8 | 2 | 1 | 5 | 3 |

  El [límite de 10 ms](https://developers.cloudflare.com/workers/platform/limits/#cpu-time)
  se aplica a cada solicitud, no a la suma ni al tiempo de espera. El
  [Durable Object con SQLite](https://developers.cloudflare.com/durable-objects/platform/limits/)
  registró hasta 12 ms por separado (límite predeterminado de 30 s). Sin cortes de CPU.
  Se retiró `rev-cpu-d897760f` y se comprobó que no queda su espacio de almacenamiento.
  Sin Browser Run, panel, correo ni cambio de la alarma: `6a5f2f09` al 100 % y
  `30 11,12,13 * * *` UTC. No se habilitó el botón del correo diario.
- [x] Repetida la carga grande al cambiar el método de acceso (ver arriba).
  La medición de Access con claves de prueba no valida el nuevo flujo OAuth.
- [x] [Opción A](PLAN_ALARMA_EDITORIAL.md#detalle-de-días-creados-en-el-correo):
  resultado en la vista privada y detalle en el siguiente aviso diario, sin otro envío.
  Autoriza el destinatario autenticado. El título considera Ordo e historial del panel.
- [ ] Contrastar títulos históricos de celebraciones equivalentes, empezando por
  San Esteban y la Octava. No dar por resuelto el 26 sin comprobar el antecedente.
- [x] Conectar el correo con la vista privada en modo de prueba. Ensayar el
  [selector de uno o varios días](specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes),
  las miniaturas, las variantes y el rechazo de una cuenta distinta del destinatario.
- [x] [Prueba local del correo a la vista](../cloudflare/revision/revision.test.mjs):
  enlace HTML y texto, autenticación simulada, 375 y 1280 px, selección de tres fechas,
  exclusiones, cancelación, elección de variante y confirmación única. Probados además
  siete días juntos, cambio de versión, caducidad y decisiones simultáneas. Sin escribir
  en el panel, sin correo real, sin Browser Run y sin desplegar ni modificar turnos.
- [x] Sin revisión privada habilitada, entrega fallida o destinatario no vinculado,
  mantener el informe habitual sin enlace. Pruebas de [correo](../tests/test_alarma_entrega.py)
  y [preparación de datos](../tests/test_alarma_revision.py) con servicios simulados.
- [x] Validación aislada de la rama `codex/alarma-revision-multiple`: **252 aprobadas**
  (199 Python, 47 Node y 6 del emulador), cero fallos y tres pruebas de reintentos
  omitidas por falta de GNU `timeout` en el Mac. Revisada la configuración YAML
  de entrega inicial, recuperación y correo. No se probó el servicio en producción.
- [x] [Activación aparte](runbook/REVISION_PRIVADA.md#producción):
  acceso GitHub, destinatario, despliegue y entrega firmada configurados el 18/12.
  Las decisiones del ensayo nunca sirven como autorización de escritura.
- [ ] Probar con datos simulados una ejecución al confirmar, sin volver al Ordo.
  Cubrir doble clic, caducidad, cambios manuales, resultados parciales y la inclusión
  de cada resultado una sola vez en el aviso siguiente, incluso si se omite un envío.
- [ ] Antes de habilitar el guardado, verificar la visibilidad de fechas futuras y la
  conservación del video y la reflexión. Solo con autorización aparte, probar un alta
  y su relectura antes de habilitar varias. Detección del logo posterior, no bloqueante.

## 2026-12-18: correcciones publicadas para la alarma del 19

- [x] [PR #6](https://github.com/gpersal/diocese-automation/pull/6) fusionado en
  [main](https://github.com/gpersal/diocese-automation/commit/1b9868422e854c1848665b38fbd736b2ba717c9e).
  [Pruebas en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/50360958120):
  199 de Python, 47 de Node y 4 de la vista privada en el emulador, todas aprobadas.
- [x] Cloudflare: `diocesis-ordo-entrega` al 100 % en
  `6a5f2f09-2cfa-4662-b80f-70d7279648e9`. Se conserva el envío diario, con turno
  a las 06:30 de Bogotá y respaldos a las 07:30 y 08:30 solo si falta el envío.
  El despliegue no inició la alarma, no consumió Browser Run ni accedió al panel
  ni envió correos.
- [x] Para una misma misa y Evangelio, preferir siempre la forma larga identificada
  por el Ordo. El 25 buscar **Navidad** o **Natividad del Señor** como plantilla
  en lugar de una persona. Si falta, informarlo; no sustituirla por un santo de ACI.
- [ ] Revisar la primera corrida posterior al despliegue, el **19 a las 06:30**:
  ventana del 20 al 26, con el 20, 21 y 22 como fechas prioritarias. Comprobar
  los cotejos del 24 y del 25 y las advertencias de unicidad. Las pruebas locales
  del lector no demuestran que esas fichas existan en el panel.

## 2026-12-18: alarma de las 06:30 (Bogotá), antes de publicar las correcciones

- [x] [Única corrida diaria](https://github.com/gpersal/diocese-automation/actions/runs/50286264169)
  en `ace8bff`: Cloudflare registró 13 906 ms de navegador y cierre confirmado.
  [Gmail aceptó un aviso a las 06:33:26](https://github.com/gpersal/diocese-automation/actions/runs/50286264169/job/155106068779).
  Los respaldos de 07:30 y 08:30 terminaron con `gmail_aceptado`, el mismo ID de
  Actions y `usage: []`. No hubo otro envío ni otra lectura. No se comprobó el buzón.
- [x] [Resumen de la revisión](https://github.com/gpersal/diocese-automation/actions/runs/50286264169/job/155104913479):
  cobertura técnica **5/7**, incluidos D+1 a D+3. El panel respondió para las siete
  fechas y se reconciliaron 453 evangelios y 400 santos. Del **19 al 23** están ambas
  fichas (el 20, plantilla del IV Domingo de Adviento). Sin advertencias de unicidad
  en esta corrida, que todavía usaba el código anterior. Los siete días figuraban
  sin armar en ese momento. No confundir esa ausencia con fichas faltantes.
- [x] **24:** la versión anterior descartó las dos entradas (`ordo_fecha_duplicada`).
  El lector corregido y el receptor local verificaron la feria y `Lc 1,67-79` con
  el Ordo público en la ventana del 20 al 26. El informe de hoy no cotejó su ficha.
- [x] **25:** en Inicio ya se abrió «Lecturas del día». El calendario anual muestra
  aurora y día. El Evangelio del día ofrece una forma larga y una breve:
  `ordo_cita_o_variante_no_verificada`. «EN EL DÍA DE LA SOLEMNIDAD» no coincide
  con «Navidad del Señor» ni identifica un santo: `liturgia_descripcion_no_confirmada`
  y `ordo_santoral_no_acreditado`. No se cotejaron las fichas de ese día.
- [x] El responsable definió **siempre la forma larga** para la reflexión y, el 25,
  plantilla de Navidad o Natividad del Señor, nunca una persona. Con la corrección,
  Chromium local y el receptor leyeron **7/7 citas** del 20 al 26. Para el 25:
  `Jn 1,1-18`, blanco, Navidad del Señor. Se probó la plantilla con datos simulados.
- [ ] Comprobar la ficha y la plantilla reales del 25 en la siguiente alarma. No
  inferir su existencia del ensayo local. El 25 entra en D+3 el 22 de diciembre.
- [ ] **26, solo diagnóstico local del Ordo:** se leyeron `Mt 10,17-22` y «San Esteban,
  protomártir». Revisar `liturgia_titulo_sin_regla` para el [título de la Octava](liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md#32-navidad).
  No formó parte de la alarma del 18. No se consultó el panel para esta prueba.

### Semana Santa y Pascua de 2027

- [x] [Lección y evidencia](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md#lecciones-que-evitaron-diagnósticos-equivocados):
  comprobados los listados de Cuaresma, Triduo y Pascua en el Ordo público, con
  Chromium local. Doble entrada el 25 de marzo entre tiempos y el 27 dentro del
  Triduo. Se añadió una regresión que distingue estos casos del 26 y el 28.
- [ ] Antes de la ventana de Ramos, revisar en la edición vigente la celebración
  aplicable, el rito y las formas del Evangelio para Ramos, Jueves Santo, Pasión,
  Sábado Santo, Vigilia Pascual y Domingo de Resurrección. Acordar los casos sin
  criterio editorial y probar la selección y el rechazo de alternativas incorrectas.
  No tratar la Pasión como misa ni trasladar automáticamente la Vigilia al domingo.

## 2026-12-17: identificadores del panel y alcance del Ordo para el 25

- [x] [Registro de incidencias, correcciones y pruebas](PLAN_ALARMA_EDITORIAL.md#registro-de-incidencias-y-prevención)
  y [regla editorial](specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales):
  la cita literal identifica al Evangelio y el nombre literal al santo. Una referencia
  ilegible en otra ficha no es evidencia de ambigüedad. Se conservan las opciones
  cuando de verdad hay varias fichas compatibles con el pasaje o la persona.
- [x] **Corrección local.** El responsable informa que eliminó las citas ilegibles.
  No se volvió a consultar el panel. En la reproducción con y sin esas filas, las
  coincidencias de Lucas se conservan sin advertencias. Probado también para santos.
  No se requiere limpieza manual para que esta regla funcione.
- [x] **Pruebas locales: 250 aprobadas** (207 Python y 43 Node), sin fallos.
  Se omitieron tres pruebas de reintentos por falta de GNU `timeout`. Incluye
  la revalidación del nombre literal del santo y el resumen de tres días.
  Sin Browser Run, acceso al panel, correo, despliegue ni cambios de horario.
- [x] **Ordo, 17 de diciembre, navegador local en hora de Bogotá.** El selector llegó
  al 20; las cinco entradas siguientes cubrieron del 21 al 24, con dos para el 24.
  El [calendario litúrgico](https://web-ordo-colombiano.cec.org.co/liturgico) sí mostró
  el 25 en Navidad con las citas de aurora y día, pero sin «Lecturas del día».
- [x] Detalle del 25 verificado el 18. Ver la decisión editorial arriba.
- [x] Corrección de identificadores publicada junto con la del 24 en el PR #6.

## 2026-12-17: feria del 24 y advertencias de Lucas (solo local)

- [x] **Causa de `ordo_fecha_duplicada`** en la [lectura de las 08:30](https://github.com/gpersal/diocese-automation/actions/runs/50064455897/job/154343450708).
  El [calendario del Ordo](https://web-ordo-colombiano.cec.org.co/liturgico) tiene dos
  entradas para el jueves 24: la feria de Adviento y el inicio de Navidad. El lector
  contaba fechas y descartaba ambas antes de abrir la Misa. No era un desfase UTC.
- [x] **Decisión editorial:** usar la feria del día, no la vigilia ni la medianoche.
  El antecedente de 2025 comunicado por el responsable coincide con la lectura actual.
  En Chromium local, «Inicio → Próximas celebraciones → Feria privilegiada → Lecturas
  del día → Evangelio» dio `Lc 1, 67-79`; el detalle anual de Adviento dio `Lc 1,67-79`.
  [Regla y alcance](specs/revision_anticipada_dios_hoy.spec.md#misa-del-día-y-cambio-de-tiempo).
  El lector distingue los dos encabezados sin tomar el primero ni abrir la vigilia;
  el receptor valida de nuevo el pasaje, la feria y el tiempo. No hay cita de reemplazo.
- [x] **Ordo real, sin panel.** Una primera apertura semanal agotó la espera.
  La siguiente, en Bogotá, recuperó **7/7** del 18 al 24 en 10,08 s. El receptor
  local confirmó los siete pasajes y datos litúrgicos, incluido «Jueves de la IV
  semana de Adviento», morado, con semana acreditada por el domingo 20. En UTC,
  del 19 al 25, el 24 volvió a coincidir (13,64 s el lote, 6/7 por el 25).
  Son tiempos de reloj locales, no cuota ni prueba de entrega en producción.
- [x] **Diagnóstico anterior a la corrección de identificadores.** El informe previo observó 453 evangelios, con dos referencias
  ilegibles, una de Lucas y otra de Juan. El 19 (`Lc 1,5-25`), 21 (`Lc 1,39-45`),
  22 (`Lc 1,46-56`) y 23 (`Lc 1,57-66`) tenían una coincidencia observada cada uno,
  no dos. Los filtros no acreditan qué pasaje tenía la ficha ilegible. Reproducido
  con datos de prueba: la advertencia desaparece al retirar solo la ilegible de Lucas;
  la de Juan no afecta a Lucas. Se conserva la variante explícita de Adviento del 20.
  La existencia de la ficha del **24** en el panel todavía no se ha comprobado.
- [x] **Aviso local para consultas incompletas.** «Ficha localizada, cobertura incompleta» no equivale a
  «Varias fichas compatibles». Se explica el límite del catálogo aparte de los fallos
  técnicos. La advertencia por sí sola no impide el correo ni autoriza el armado.
  Se mantienen la cita literal, los espacios y la confirmación humana.
- [x] **Pruebas locales:** 205 aprobadas en Python y 43 en Node; cero fallos.
  Tres pruebas de reintentos omitidas por falta de GNU `timeout`. Se probaron las dos
  presentaciones del correo sin enviar, el rechazo de una lectura ausente o cambiada
  y la reutilización de la semana con servicios simulados. Sin Browser Run, consulta
  ni modificación del panel, ejecución de Actions, despliegue o cambio de horario.
- [x] Receptor y lector publicados el 18, antes de que el 24 sea D+3 el **21 de diciembre**.
- [ ] Comprobar el cotejo real de `Lucas 1, 67-79` en la siguiente ejecución diaria.
- [x] **25 de diciembre:** el [Ordo distingue aurora y día](fuentes/ORDO_TABLA_ANUAL.md#verificación-en-el-navegador-integrado).
  Elección de forma y plantilla resuelta el 18; falta contrastar con el catálogo real.

## 2026-12-16: alarma diaria activa, panel en solo lectura

- [x] El responsable confirmó la recepción del [correo de las 12:20](https://github.com/gpersal/diocese-automation/actions/runs/49857121359/job/153634051612),
  aprobó el formato HTML y autorizó los avisos diarios en la cuenta piloto.
- [x] A las 14:07 de Bogotá se activó y verificó en Cloudflare el Worker
  `diocesis-ordo-entrega`, versión `aeafb74c-d314-47b4-aa96-9997a80d9583`, con un
  único cron UTC `30 11,12,13 * * *` y `ORDO_HABILITADO=diario`. Se verificó
  `ORDO_CORREO=diario` en GitHub, sin `ORDO_REVALIDAR` ni cron adicional en Actions.
- [x] [Turnos de Bogotá](runbook/ENTREGA_ORDO_CLOUDFLARE.md#turnos-y-entrega): **06:30**
  principal; **07:30 y 08:30** solo de recuperación. Máximo un correo aceptado por Gmail.
  Tras una aceptación, los respaldos no consultan el Ordo ni disparan el cotejo. Si se
  desconoce el resultado del envío, no reenviar a ciegas. No repetir por pendientes
  editoriales. Se mantienen las siete fechas y la cobertura obligatoria de D+1 a D+3.
- [x] Pasaron 35 pruebas sin envío real: 15 de recepción/correo, 16 de entrega y 4 de
  emulación/interfaz. Se probó el horario de la configuración desplegada, la pausa y
  la prevención de duplicados. No se abrió Browser Run ni se disparó una revisión
  manual al activar. El panel sigue en solo lectura, sin creación, edición ni publicación.
  El flujo del video no cambió.
- [x] **Primera mañana, 17 de diciembre:** revisados el horario, los dos respaldos y
  la ventana del 18 al 24. No se entregó el informe de esa mañana por `invalid_grant`.
  Se confirmó un envío automático el 18, sin repetir el del 17.

## 2026-12-16: plantilla dominical y prueba integral de las 12:17 (Bogotá)

- [x] [PR #5](https://github.com/gpersal/diocese-automation/pull/5), fusionado en
  [main](https://github.com/gpersal/diocese-automation/commit/b6568b1933dab08dcc7a8be8151703e3c3f0ed80).
  [237 pruebas aprobadas](https://github.com/gpersal/diocese-automation/actions/runs/49856625591)
  sin omisiones: 192 Python, 41 Node y 4 de interfaz/emulación.
- [x] Diagnóstico de las 11:50: el historial no muestra sesión solapada; la anterior cerró
  a las 09:34:04. El código agrupaba tres motivos y abandonaba ante una sola respuesta.
  No se puede distinguir retrospectivamente cuál fue. Ahora se diferencia sesión activa,
  espera y falta de aperturas. Se consulta solo la disponibilidad tras 5 y 15 s adicionales
  si hay contención, sin abrir más sesiones. Saldo insuficiente o desconocido detiene la apertura.
- [x] [Lectura aislada del panel](https://github.com/gpersal/diocese-automation/actions/runs/49854703116):
  catálogo de 400 fichas, una para el III y otra para el IV de Adviento, una categoría de
  Cuaresma y otra de Tiempo Ordinario. No se inspeccionó el diseño de las imágenes.
  [Regla dominical](specs/revision_anticipada_dios_hoy.spec.md#entradas-y-reglas): nunca
  proponer un santo en lugar de la plantilla. Si falta, informar. El estado de la ficha
  del santo de la fecha se informa aparte, solo para otros años.
- [x] [Única prueba integral de reemplazo](https://github.com/gpersal/diocese-automation/actions/runs/49857121359)
  tras confirmar que el trabajo de correo de las 11:50 se omitió. Disponibilidad inmediata.
  Un navegador, una entrega a Actions, un solo servidor para el cotejo y **7/7 fechas**
  verificadas técnicamente. Se observaron 453 evangelios y 400 santos, con 13 y 7 filtros
  confirmados respectivamente. Sin escritura en el panel ni cambios al video.
- [x] [Gmail aceptó un correo de prueba](https://github.com/gpersal/diocese-automation/actions/runs/49857121359/job/153634051612)
  a las 12:20:29 en HTML y texto alternativo. GitHub finalizó a las 12:20:31 y Cloudflare
  confirmó el resultado a las 12:21:23. Se retiraron las tres autorizaciones temporales.
  Versión final de `diocesis-ordo-entrega`: `efb8c874-1ca6-404c-86f9-ebc44053cac6`.
  Cero horarios activos al cerrar el ensayo, antes de la activación de las 14:07.
- [x] Recepción y formato aprobados por el responsable. La autorización de la alarma
  no permite crear días ni sustituye la revisión y confirmación por fecha.

**Semana del 17 al 23 de diciembre.** La cobertura técnica no equivale a siete días listos.

| Fecha | Evangelio | Resultado en el panel |
| --- | --- | --- |
| 17 | Mt 1,1-17 | Ya asignado: ambas fichas coinciden. Falta la alternativa Beata Matilde del Sagrado Corazón Téllez Robles. |
| 18 | Mt 1,18-24 | Sin registro. Evangelio y una ficha del santoral disponibles. Cotejar San Modesto; falta Beata Julia Nemesia Valle. |
| 19 | Lc 1,5-25 | Sin registro. Santo encontrado. Revisar la selección del evangelio. |
| 20 | Lc 1,26-38 | Sin registro. Listo para confirmar con la variante de Adviento y la plantilla del IV Domingo de Adviento, morado. Santo Domingo de Silos encontrado, solo para otros años. |
| 21 | Lc 1,39-45 | Sin registro. Santo encontrado. Revisar la selección del evangelio. |
| 22 | Lc 1,46-56 | Sin registro. Santo encontrado. Revisar la selección del evangelio. |
| 23 | Lc 1,57-66 | Sin registro. Santo encontrado. Revisar la selección del evangelio. |

Los días 19, 21, 22 y 23 tienen ficha de evangelio observada. El cotejo no acreditó una
selección única; no se deducen duplicados ni ausencia de la ficha.

## 2026-12-16: resultado del PR #4 y del ensayo de las 11:50 (Bogotá)

- [x] Aplicar el criterio definitivo en el receptor y en el envío: es obligatorio verificar
  **D+1, D+2 y D+3**, no cinco fechas cualesquiera. Con los tres cercanos basta aunque
  fallen los cuatro lejanos. Si falta uno de esos tres, ni seis de siete bastan. Un día
  revisado sin registro o una ficha confirmada como faltante sí cuentan como revisión.
  Los respaldos no corrigen fechas tras un envío aceptado ni reenvían si hay incertidumbre.
- [x] [Pruebas finales](https://github.com/gpersal/diocese-automation/actions/runs/49850655157):
  188 Python, 39 Node y 4 de emulación, 231 aprobadas. [PR #4](https://github.com/gpersal/diocese-automation/pull/4)
  fusionado en [main](https://github.com/gpersal/diocese-automation/commit/b8884c8434f4dd1e6e84a307bb6681a3f2d7a62a)
  a las 11:49. Se desplegó solo el Worker de entrega de la alarma, sin cron.
- [x] [Única prueba autorizada del correo nuevo](https://github.com/gpersal/diocese-automation/actions/runs/49851234847)
  de 11:50 a 11:54, ventana del 17 al 23 de diciembre. **Resultado técnico fallido, sin correo.**
  El control previo informó `browser_run_ocupado`: no se abrió el navegador, no hubo intentos
  de lectura del Ordo ni se recibieron citas. No fue un rechazo del Ordo ni un diagnóstico
  de saldo insuficiente. Hubo una sola entrega de los siete estados técnicos a GitHub.
- [x] Panel en solo lectura: el primer servidor no recibió respuesta en 15 s antes del acceso.
  El relevo en el mismo run leyó 7/7 fechas: registro presente el 17; sin registro del 18 al 23.
  No se deduce que falten las fichas. Sin Ordo, cobertura completa **0/7**; no se verificaron
  el 17, 18 ni 19. GitHub omitió el trabajo `correo`, sin solicitud a Gmail ni repetición.
- [x] Retirar las autorizaciones temporales de GitHub y Cloudflare. Versión final de
  `diocesis-ordo-entrega`: `ba69289d-360a-416b-be57-43f961b03f3f`. Cero horarios activos.
  No se modificaron el panel ni el video.
- [x] Distinguir las causas de indisponibilidad antes de una nueva prueba. Resuelto en el
  PR #5. El correo de las 09:37 era el formato anterior, no el nuevo ensayo de las 12:20.

## 2026-12-16: Gmail principal y respaldos de la mañana

- [x] [PR #4](https://github.com/gpersal/diocese-automation/pull/4): correo HTML con
  texto alternativo. Reutiliza la revisión semanal; muestra asignados, listos y pendientes,
  liturgia, evangelios, santos, asignaciones e incidencias. El enlace de GitHub es secundario.
  La aprobación sigue siendo privada y no se realiza por correo.
- [x] [Turnos de Bogotá](runbook/ENTREGA_ORDO_CLOUDFLARE.md#turnos-y-entrega):
  06:30 principal, 07:30 y 08:30 solo para recuperación. Una aceptación comprobada
  de Gmail detiene los respaldos. Si no se sabe si se envió, no reenviar automáticamente.
  Si el Ordo ya se leyó, no volver a consultarlo. Reutilización por fecha y borrado diario
  en Cloudflare; los datos privados del panel no se guardan en esta caché.
- [x] [Pruebas en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/49846449312)
  del código `4b25768`: 187 Python, 38 Node y 4 de emulación/interfaz. **229 aprobadas,
  ninguna omitida**. Incluye una sesión para siete citas, recuperación de una fecha,
  solapamiento de turnos, rechazo y respuesta incierta de Gmail. Vista previa de prueba
  a 375 y 780 px sin desplazamiento horizontal. Sin consumo de Browser Run ni correo real.
- [x] Fusionar el PR y desplegar sin cron. El ensayo de las 11:50 validó la omisión del
  correo por falta de cobertura, no la recepción del formato nuevo.
- [x] Habilitar las dos variables y un cron con autorización expresa. El seguimiento de
  los tres turnos queda en la entrada de activación. Sin escritura ni aprobación automática.

## 2026-12-16: revisión privada y variantes por tiempo

- [x] Implementar la [vista de siete fechas](runbook/REVISION_PRIVADA.md) y la entrega
  opcional desde GitHub, desactivada por defecto. Muestra las asignaciones, siete campos,
  citas literales y miniaturas disponibles. «Dejar pendiente» no aprueba. «Confirmar
  creación» pide una segunda acción expresa y solo registra la decisión, no crea el día.
- [x] Aplicar los [sufijos litúrgicos](specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales)
  para la Anunciación y Mateo 5, 17-19. En caso de varias opciones compatibles no hay
  preselección. La revisión del escudo sigue pendiente y no bloquea el uso de imágenes.
- [x] Probar localmente con Chromium (1280 y 375 px), Miniflare, identidades simuladas
  y datos del productor Python. Incluye permisos separados, confirmación simultánea,
  cambio de versión, caducidad por fecha de Bogotá y variantes en ambos órdenes.
  Python: 180 aprobadas y 3 omitidas por falta de GNU timeout en el Mac. JavaScript:
  34 del flujo existente y 3 del nuevo módulo. Sin datos reales, correos ni Browser Run.
- [x] [Pruebas del PR #4 en GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/49835932698):
  183 de Python, 34 de JavaScript y 3 de la vista privada en Linux. 220 aprobadas,
  ninguna omitida. Incluye los tres casos de reintento omitidos en el Mac. La vista
  se probó con el emulador, no con infraestructura de producción.
- [ ] Aprovisionar el acceso privado y probar la vista en la cuenta tras revisar la
  configuración. Validar en una próxima lectura autorizada la correspondencia literal
  de las fichas reales, las miniaturas y el autor. No se ha desplegado el nuevo Worker.
- [ ] Antes de cualquier publicación futura, implementar la relectura del día y fichas,
  consumo de la aprobación, guardado y verificación. No hay escritor conectado a la vista.

### Consumo de las pruebas que abrieron Browser Run

| Prueba (Bogotá) | Hasta respuesta | Incremento del contador |
| --- | ---: | ---: |
| [15 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/49688210427) | 18,468 s | 18,595 s |
| [16 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/49821172272) | 8,166 s | 8,382 s |
| [16 de diciembre, 12:17](https://github.com/gpersal/diocese-automation/actions/runs/49857121359) | 7,884 s | 7,985 s |
| Total | 34,518 s | **34,962 s** |

Lectura tras el ensayo de las 12:17: 565,038 s de 600 disponibles, cero sesiones abiertas.
No es saldo en vivo. La prueba de las 11:50 no abrió ninguna sesión de navegador.
La [restricción para repetir el flujo](runbook/ENTREGA_ORDO_CLOUDFLARE.md#revalidación-única-el-mismo-día)
la implementó el proyecto, no Cloudflare. El primer run del 16 concluyó con éxito técnico;
el ensayo de formato tuvo una autorización separada. Volver a ver la semana almacenada no
consulta el Ordo ni refresca el panel.

## 2026-12-16: ensayo integral de la alarma editorial

- [x] Fusionar el [PR #3](https://github.com/gpersal/diocese-automation/pull/3) en
  [`main` a las 09:31 de Bogotá](https://github.com/gpersal/diocese-automation/commit/3428e4333fca9262968c850e245bc1f1b6bd830d).
  El código corresponde a las [209 pruebas aprobadas](https://github.com/gpersal/diocese-automation/actions/runs/49706598356);
  los cambios posteriores al ensayo de la suite fueron solo de documentación.
- [x] Una sola ejecución integral autorizada, de solo lectura, con un aviso piloto:
  [Cloudflare → GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/49821172272).
  Inicio a las 09:33:54 de Bogotá. Como cambió la fecha, se usó la clave ordinaria
  `ordo-2026-12-16` para el 17 al 23 de diciembre (D+1 a D+7). No se repitió el envío del 15.
- [x] Una sesión de Browser Run: 8,166 s hasta la respuesta y cierre confirmado.
  Contador de la cuenta: 18,595 s antes y 26,977 s después; diferencia de 8,382 s,
  573,023 s disponibles de 600 y cero sesiones abiertas. Las consultas al contador
  no abrieron otro navegador.
- [x] **Flujo técnico completado; revisión editorial parcial.** El Ordo entregó 7/7 citas
  y ACI Prensa aportó 10 nombres para 7/7 fechas. GitHub leyó las siete fechas del calendario
  al primer intento, sin relevo de máquina (GET inicial HTTP 200 en 559 ms). La revisión
  tardó 2 min 44 s. El catálogo arrojó 453 evangelios (2 sin cita legible, cobertura por
  libro acreditada para Mateo y Marcos) y 400 santos con cobertura verificada. Se completaron
  13 consultas dirigidas de evangelios y 7 de santos, sin fallos de búsqueda.
- [x] El [trabajo de correo](https://github.com/gpersal/diocese-automation/actions/runs/49821172272/job/153505801583)
  registró que Gmail aceptó **un único aviso** a las 09:37:09. GitHub terminó a las 09:37:12
  y Cloudflare confirmó esa misma ejecución a las 09:38:06. El estado técnico `success`
  acredita que llegaron los datos y se procesó el aviso, no que todos los emparejamientos
  sean inequívocos. El resumen editorial indica `incomplete`.
- [x] Retirar `ORDO_CORREO` de GitHub y `ORDO_HABILITADO` del Worker. Versión final
  `8fbf3e22-7e54-446c-a5cb-77f4a628f7fe` sin cron ni URL pública. Sin avisos diarios,
  escrituras en el panel ni cambios al video.
- [x] El responsable confirmó que recibió en la bandeja piloto el correo de las **09:37**
  del 16 de diciembre (Bogotá). No se requiere reenvío. Recibirlo no aprueba ningún día.

### Resultados del 17 al 23 de diciembre de 2026

**Los siete días estaban sin registro en Dios Hoy.** Esto no significa que falten sus
fichas. El color es morado en las siete fechas. Del 17 al 19 corresponde la III semana de
Adviento; el 20 es el IV domingo de Adviento y del 21 al 23 son ferias de la IV semana.

| Día | Evangelio del Ordo y cotejo | Santo y acción editorial |
| --- | --- | --- |
| 17 | Mt 1,1-17: encontrado. | Una ficha disponible; falta la alternativa Beata Matilde del Sagrado Corazón Téllez Robles. La propuesta de armado quedó bloqueada por falta de autor. |
| 18 | Mt 1,18-24: encontrado. | Una ficha disponible; falta la Beata Julia Nemesia Valle. Hay una ficha relacionada con San Modesto: confirmar identidad, no declararlo faltante. |
| 19 | Lc 1,5-25: presente, sin poder confirmar que sea único. | Una ficha de santo encontrada. |
| 20 | Lc 1,26-38: dos variantes intencionales. Identificar la ficha con la ilustración de Adviento. | Una ficha de santo encontrada. |
| 21 | Lc 1,39-45: presente, sin poder confirmar que sea único. | Una ficha de santo encontrada. |
| 22 | Lc 1,46-56: presente, sin poder confirmar que sea único. | Una ficha de santo encontrada. |
| 23 | Lc 1,57-66: presente, sin poder confirmar que sea único. | Una ficha de santo encontrada. |

- [x] Autor definido: el obispo de Neiva, **Monseñor Marco Antonio Merchán Ladino**,
  según la [Diócesis](https://diocesisdeneiva.org/diocesis/nuestro-obispo). No falta una decisión editorial.
- [x] Configurar y releer en GitHub Actions la variable de repositorio `DIOCESIS_AUTHOR_NAME`
  el 16 de diciembre a las 10:00 de Bogotá. Coincide exactamente con el nombre anterior,
  incluido el tratamiento. El bloqueo del 17 corresponde al ensayo previo a la configuración.
  No se repitió la corrida ni se creó el día. Verificar la propuesta en la próxima revisión autorizada.
- [x] Cerrar la revisión puntual del catálogo por decisión editorial. No requiere
  edición del panel ni cambios en las reglas. `presente_sin_unicidad` no demuestra un duplicado.
- [x] Aclaración editorial del 20: **la Anunciación tiene dos variantes intencionales**
  del mismo pasaje, con ilustraciones para Adviento y Cuaresma. El informe agrupó el pasaje,
  no detectó dos citas literales idénticas. Para el IV domingo de Adviento corresponde
  la ilustración de Adviento. Conservar ambas fichas.
- [x] El responsable confirmó que el sufijo identifica la variante. El 20 corresponde
  `Lucas 1, 26-38 - Adviento`. Regla integrada y probada con ejemplos, pendiente de
  contraste con la lectura real del catálogo.
- [ ] Resolver la identidad de San Modesto y evaluar las dos alternativas faltantes del 17
  y 18. No confundir una alternativa faltante con una fecha sin santo disponible.

### Decisión editorial del 16 de diciembre: confirmar antes de crear

- [x] Acordar que el cotejo es automático, pero **cada alta de Dios Hoy exige confirmación
  humana previa**. La autorización para revisar o enviar un informe no habilita el guardado.
- [x] Aprobado el diseño de vista previa por fecha: mostrar qué existe, los siete campos
  propuestos y las acciones «Confirmar creación» y «Dejar pendiente». Aprobar el diseño
  no confirma ninguna fecha.
- [x] Implementar y probar localmente la [vista previa y aprobación por fecha](specs/revision_anticipada_dios_hoy.spec.md#armado-con-fichas-existentes).
  Si cambia la propuesta, se exige nueva aprobación. El panel sigue en solo lectura.
- [x] Añadir al [criterio de aceptación](../features/alarma_dios_hoy.feature) los casos de
  espaciado, ilustración por tiempo, selección sin resolver y uso de imágenes anteriores.
  Pasaron 56 pruebas locales existentes de operación, entrega y armado. No validan todavía
  la nueva interfaz ni la selección por ilustración.

### Imágenes de fichas existentes

- [x] Decisión: reutilizar las imágenes disponibles del santo y del Evangelio. Una imagen antigua
  no vuelve faltante la ficha ni bloquea el armado de un día aprobado.
- [ ] Más adelante, [comprobar el logo vigente de la Diócesis](branding/IMAGENES_GENERACION.md#auditoría-futura-del-logo)
  en ambos catálogos y preparar una lista de imágenes por actualizar. Sin sustitución automática.

## 2026-12-15: fase 2 híbrida, decisión y primer ensayo

- [x] Reunir [escenarios, evidencias y lecciones aprendidas](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md).
  Se conservan el híbrido A y el prototipo nativo. Se eligió el [híbrido B](runbook/ENTREGA_ORDO_CLOUDFLARE.md).
- [x] Implementar entrega de D+1 a D+7 desde Cloudflare, validación de entrada en Actions,
  deduplicación, seguimiento por ID y un informe opcional por Gmail separado del lector.
  Prueba sin conexión con la muestra previa del 16 al 22: 7/7 citas, 11 candidatos,
  5.668 bytes, un aviso simulado sin afirmar faltantes al no tener panel.
- [x] [Pruebas sin credenciales del híbrido B en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/49624810784):
  172 de Python y 30 de JavaScript aprobadas, 0 omitidas. Esta evidencia corresponde al
  commit `268be88`; no acredita entrega real ni consumo del navegador remoto.
- [x] Desplegar solo `diocesis-ordo-entrega`, versión `f4378b3e-f8b4-495b-b771-66ed6361a8ab`.
  `diocesis-ordo-semanal` sin instancias al comprobarlo, sin secretos, URL pública ni cron.
  No se consultó Browser Run, no se escribió en el panel ni se envió correo por este cambio.
- [x] [PR 1](https://github.com/gpersal/diocese-automation/pull/1) fusionado en `main` a las
  19:52 de Bogotá. Actor autorizado y permiso de entrega confirmados con el disparo real.
- [x] [Ensayo único en solo lectura, 16 a 22 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/49688210427).
  El prechequeo inicial falló antes de usar navegador o enviar datos. Se habilitó
  `fetch_redirect_error` en el Worker y se reinició la misma instancia a las 19:56.
  Sesión única: 18,468 s hasta la respuesta y cierre confirmado; contador de 0 a 18,595 s,
  saldo 581,405 s y cero sesiones abiertas. Una entrega aceptada en GitHub.
  Resultado parcial: 17 Mt 1,1-17; 18 Mt 1,18-24; 19 Lc 1,5-25; 20 Lc 1,26-38;
  21 Lc 1,39-45; 22 Lc 1,46-56. Semanas III y IV, morado. ACI dio 2, 3, 1, 1, 1 y 1
  candidatos respectivamente. En el 16 la referencia quedó sin verificar y ACI fue provisional.
  Ningún día ni ficha se declara faltante: no hubo acceso al panel.
- [x] Gmail aceptó un aviso de diagnóstico a las 19:59 de Bogotá. Se retiraron
  `ORDO_CORREO` y `ORDO_HABILITADO`. No hay programación diaria, escritura ni segundo envío.
- [x] Recepción confirmada por el responsable con la captura de la bandeja de entrada:
  aviso de las 19:59 del 15 de diciembre, con las siete fechas y los fallos técnicos.
  No se requiere reenvío. La recepción no acredita el cotejo del panel.
- [x] Separar aceptación por Gmail del resultado editorial. Una revisión incompleta conserva
  su fallo técnico sin declarar fallido ni repetir un correo ya aceptado. Conservar los
  nombres de ACI de las siete fechas, incluso si el Ordo falla. Destacar primero el santo
  propio con «(Ordo)», sin duplicarlo ni convertir nombres adicionales en asignaciones.
- [x] Reproducir el desfase al abrir Lecturas del 16: de noche en Bogotá, el navegador en UTC
  ya mostraba el 16 como día actual. Verificar la tarjeta activa y los encabezados, sin elegir
  copias ocultas. Localmente funcionó en ambas zonas. En UTC, 7/7 al primer intento en 13,203 s.
  **Lc 7,19-23** corresponde a la sección Evangelio; **Lc 7,18b-23** solo al resumen.
  No se ha confirmado que fuera la única causa del fallo original en Cloudflare.
- [x] [Diagnóstico de acceso](https://github.com/gpersal/diocese-automation/actions/runs/49703026734):
  la sesión llegó al calendario, pero la antigua prueba buscó campos de edición en la vista
  equivocada. Conservar esa comprobación solo en la muestra local del formulario.
- [x] [Lectura aislada del panel del 16 al 22](https://github.com/gpersal/diocese-automation/actions/runs/49705605559)
  desde GitHub. La primera máquina agotó 15,014 s sin respuesta HTTP ni credenciales. La segunda
  leyó el catálogo (400 santos con cobertura verificada, 453 evangelios con algunas referencias
  no identificables) y el calendario 7/7. El 16 estaba presente; del 17 al 22 el calendario
  confirmó días sin registro. **No implica que falten las fichas**. Sin Ordo, ACI, correo ni
  escritura. Las fechas 18 a 22 requirieron dos intentos. La recuperación ante una superposición
  se probó después solo en una página local; los registros reales no prueban su causa.
- [x] [206 pruebas sin credenciales en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/49705602498)
  en la primera corrección: 174 Python y 32 JavaScript.
- [x] [209 pruebas finales en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/49706598356):
  175 Python y 34 JavaScript, ninguna omitida. El lector empaquetado por Wrangler obtuvo en el
  Mac las siete citas al primer intento en 13,007 s y el receptor validó las siete filas.
  La comparación literal de prueba distinguió un espacio en `Lc 7, 19-23`; el comparador
  del proyecto confirmó que corresponde a `Lucas 7,19-23`, pero no a `Lucas 7,18b-23`.
- [x] Publicar el Worker de entrega corregido desde `20f3bae` a las 22:04 de Bogotá,
  versión `90479d75-f837-44ed-a844-d9ac5c6f9761`, sin habilitación, cron ni URL pública.
  Se conserva el secreto de entrega. Sin otra instancia, consumo de Browser Run ni correo.
- [x] Fusión y prueba integral autorizadas de forma separada. Ver el registro del 16 de diciembre.
  No se usó la [revalidación vinculada al fallo](runbook/ENTREGA_ORDO_CLOUDFLARE.md#revalidación-única-el-mismo-día).
- [ ] Antes de activar: confirmar cobertura completa con permiso, canal independiente de
  fallos y hora de Bogotá. El armado sigue simulado.
- [x] Documentar [límites, criterio de parada y mediciones](PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada).
  Las mediciones de CPU del Mac sirven para detectar riesgos; no validan el panel real en Cloudflare.
- [x] Automatizar el control previo de saldo, actividad y disponibilidad en B; una sola sesión
  como máximo, sin reintentos de apertura. Una apertura observada en el ensayo real.

- [x] Alternativa A: [Actions + Browser Run](runbook/PILOTO_ALARMA_EDITORIAL.md). Una instancia manual
  calcula mañana a D+7 en Bogotá. Solo el Ordo utiliza Browser Run. El mismo trabajo de GitHub
  consulta ACI, inicia sesión una vez en el panel, revisa catálogo, filtros y asignaciones,
  y prepara un único resumen sin publicar, enviar correo ni usar un Mac en la operación.
- [x] Registrar por intento los milisegundos de navegador disponibles en la respuesta de Cloudflare,
  sin confundirlos con CPU ni facturación definitiva. Solicitar el cierre incluso tras rechazo o
  respuesta inválida cuando el servicio identifique la sesión. Sin reenvío por fallo de cierre.
  Buscar santos por palabras distintivas, no por tratamientos, cargo o estado de vida.
- [x] Conservar la [alternativa nativa de Cloudflare](https://github.com/gpersal/diocese-automation/tree/codex/alarma-cloudflare)
  sin activarla. La corrida de un solo paso se interrumpió por CPU. El avance adicional por pasos
  está en el commit local `183d35b` de esa rama, sin desplegar y sin validar su sesión real.
  La compilación automática del commit anterior `7de79d0` falló durante el despliegue. La captura
  muestra raíz `/`; al simular desde allí Wrangler no detectó el proyecto. En `cloudflare/alarma`
  el empaquetado de prueba sí funciona. La consulta al registro remoto no fue autorizada, por lo
  que no se confirma el mensaje final. La versión publicada sigue activa sin cron. No reintentar,
  desconectar ni modificar el video. El piloto híbrido no depende de Workers Builds.
- [x] Pruebas aisladas en el entorno de desarrollo: 22 de Node correctas; de 158 de Python,
  155 correctas y 3 omitidas por falta de GNU timeout. [CI de Linux](https://github.com/gpersal/diocese-automation/actions/runs/49611424862):
  166 de Python y 22 de Node aprobadas, ninguna omitida. No acredita acceso real.
- [ ] **Permiso para la prueba real del híbrido A:** los nombres `CLOUDFLARE_ACCOUNT_ID`, `DIOCESIS_USERNAME`
  y `DIOCESIS_PASSWORD` constan en Actions. Falta `CLOUDFLARE_BROWSER_RUN_TOKEN`. No copiar
  tokens personales, de despliegue ni del respaldo del video. La variable de autor no bloquea la lectura.
- [ ] **Aceptación pendiente:** esperar renovación del cupo y autorización; no programar un disparo.
  El último contador del 15 fue 563,893/600 s. Acreditar las siete referencias, santoral y siete
  estados de Dios Hoy en la misma corrida junto con cobertura, consumos y cierre. Sin informes
  cruzados entre pruebas. No declarar ausencias por interrupción.
- [ ] **Propuesta, no cambio:** evaluar 15 min para la alarma después de medir varias corridas.
  Mantener por ahora los 30 min del piloto, los 15 min del video y todos los reintentos. Los seis
  trabajos de alarma del 14 duraron entre 128 y 263 s (media 177 s; incluyen informes parciales).
  Dos fallos del video duraron 546 y 539 s. El límite de la etapa de panel es 940 s: antes de
  reducir el límite global habría que reservar tiempo para el informe y revisar los márgenes internos.

## 2026-12-14: fase 2 remota y armado simulado

- [x] Recibido el nuevo encargo de Planeación: consulta del Ordo en Cloudflare Browser Run iniciada por Actions, sin Mac, tablas precargadas ni sesiones personales. El armado con fichas existentes se prueba solo en memoria. Ni la recepción ni el piloto anterior acreditan esta entrega.
- [x] Integrar en la rama del [PR #1](https://github.com/gpersal/diocese-automation/pull/1) la consulta directa desde Actions a Browser Run y el informe en el mismo job. Se usa una sola fecha base en Bogotá, incluso si durante la lectura cambia el día. El archivo temporal no lo aporta el operador. No hay Worker nuevo, fuente secundaria de citas ni cron.
- [x] Probar en memoria títulos, rango, colores alternativos, semanas explícitas y ancladas en domingo con continuidad de tiempo y edición, autor y reflexión. Revalidar antes de armar, conservar días existentes y comprobar concurrencia, reintento y lectura independiente de las asociaciones. El aviso simulado separa cada alta confirmada de un guardado incierto, un fallo técnico o un caso editorial. Se probaron también la revisión sin pendientes y los fallos parciales y totales.
- [ ] **Aceptación técnica remota pendiente.** [Corrida del 14 de diciembre en Actions](https://github.com/gpersal/diocese-automation/actions/runs/49388762373) sobre `0a18b38`, `solo_resumen`: `browser_run_no_configurado`, cero llamadas a la API y 0/7 citas. No fue un rechazo del Ordo. Faltan los dos secretos de Cloudflare del [procedimiento remoto](runbook/PILOTO_ALARMA_EDITORIAL.md). La variable de autor solo es necesaria para declarar un día listo. Repetir con los insumos automáticos en el mismo job; la prueba aislada de Planeación no completa este informe.

**Resultado real por fecha.** GET del panel HTTP 200 (707 ms), ambos secretos del panel presentes. Las siete lecturas del día se confirmaron al primer intento. Catálogo: 453 evangelios, dos sin cita (cobertura acreditada solo para Marcos y Mateo), y 400 santos. Sin referencias oficiales no se ejecutaron filtros dirigidos. No se acreditan ausencias de fichas, discrepancias oficiales ni días listos. No se guardó, publicó ni envió nada.

| Diciembre 2026 | [Ordo](https://web-ordo-colombiano.cec.org.co/liturgico) vía Browser Run | [ACI](https://www.aciprensa.com/santos/mes/12) de respaldo | «Dios Hoy» en el panel |
| --- | --- | --- | --- |
| 15 | Sin verificar | Santo coincide provisionalmente | Existe; un evangelio y un santo. Cotejo oficial pendiente. |
| 16 | Sin verificar | Santo coincide provisionalmente | Existe; un evangelio y un santo. Sin cotejo con «Lecturas del día». |
| 17 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 18 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 19 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 20 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |
| 21 | Sin verificar | Provisional, sin asignación | Ausencia del día confirmada. |

**Pruebas.** La [CI del primer cambio](https://github.com/gpersal/diocese-automation/actions/runs/49388768985) pasó 155 pruebas Python y 18 Node. La corrida real terminó en verde con un informe `incomplete`. Se agregó después una prueba de regresión y un control al final del job: publicar primero las siete filas en el resumen de Actions y terminar con error si la adquisición remota no se acredita. Los pendientes editoriales por sí solos no son fallos de acceso.

## 2026-12-14: piloto anterior con productor en el Mac (no acredita autonomía remota)

- [x] **Aceptación técnica del piloto de fase 2 en `solo_resumen`.** [Corrida real del 14 a las 09:41 en Bogotá](https://github.com/gpersal/diocese-automation/actions/runs/49311923591) en `3c008f0`: 7/7 citas oficiales con metadatos de captura, 11 candidatos de ACI en siete fechas, GET del panel HTTP 200 en 420 ms, una sesión de lectura y siete estados del día comprobados al primer intento. Se observaron 453 evangelios y 400 santos. Se confirmaron 10 filtros de evangelios y 9 de santos, con controles positivos y sin errores de búsqueda. [CI del mismo código](https://github.com/gpersal/diocese-automation/actions/runs/49311830216): 120 pruebas de Python y 14 de Node, sin fallos ni omisiones. [PR #1 para revisar](https://github.com/gpersal/diocese-automation/pull/1).
- [ ] **Verificación editorial del piloto.** Verificar la identidad relacionada con San Modesto. El informe histórico aplicaba un criterio de unicidad que se corrigió localmente el 17; no tratar las filas ilegibles como duplicados. Para Lc 1,26-38 se distingue la variante por tiempo litúrgico. Las opciones faltantes se listan aunque ya exista un santo válido. Ninguna de las cuatro asignaciones existentes difiere. El estado `incomplete` no equivale a siete días validados para publicación.
- [x] **Piloto local sustituido.** La alarma se activó el 16 de diciembre en Cloudflare y GitHub, sin depender del Mac ni habilitar escritura. No se modificó el video.

| Diciembre de 2026 | [Ordo 2027](https://web-ordo-colombiano.cec.org.co/liturgico) | [Candidatos de ACI](https://www.aciprensa.com/santos/mes/12) y catálogo | Resultado del día |
| --- | --- | --- | --- |
| 15 | Mt 21,28-32 | Santa María de la Rosa. Las dos fichas son únicas. | Ya asignado; ambos coinciden. |
| 16 | [Lc 7,19-23](https://web-ordo-colombiano.cec.org.co/lectura-dia), no el resumen Lc 7,18b-23 | Santa Adelaida presente. Falta la alternativa San Josep Manyanet y Vives. Evangelio presente sin unicidad acreditada. | Ya asignado; ambos coinciden. |
| 17 | Mt 1,1-17 | Evangelio y San Lázaro disponibles. Falta la alternativa Beata Matilde del Sagrado Corazón Téllez Robles. | Sin registro; listo para armar. |
| 18 | Mt 1,18-24 | Evangelio y Santa María de la O disponibles. San Modesto por cotejar. Falta Beata Julia Nemesia Valle. | Sin registro; pendiente editorial. |
| 19 | Lc 1,5-25 | Beato Urbano V disponible. Evangelio presente sin unicidad acreditada. | Sin registro; sin verificar la selección. |
| 20 | Lc 1,26-38 | Santo Domingo de Silos disponible solo como referencia histórica. Varias fichas del evangelio. | Sin registro en este piloto. El 16 se confirmó la plantilla del IV Domingo de Adviento. |
| 21 | Lc 1,39-45 | San Pedro Canisio disponible. Evangelio presente sin unicidad acreditada. | Sin registro; sin verificar la selección. |

### Evidencia y diagnóstico del 14

- [x] El encargo de Planeación se recibió el 11; su recepción es independiente de la aceptación. [Procedimiento del piloto](runbook/PILOTO_ALARMA_EDITORIAL.md): el operador inicia `python3 scripts/alarma_lanzar.py --solo-resumen`; la consulta del Ordo, el envío y la revisión son automáticos. La ventana pasó del 14–20 al 15–21 por el cambio de día en Bogotá. No hay insumo manual, tabla privada, API interna, sustitución de evangelios ni resolución de desafíos. El acceso directo desde el runner sigue sin acreditarse.
- [x] [Primera corrida del 14](https://github.com/gpersal/diocese-automation/actions/runs/49302699518): 7/7 citas, 7/7 días leídos por separado, 453 evangelios, 400 santos y 19 consultas con control. Dos fichas sin cita legible impidieron certificar unicidad por libro para Lucas y Juan. No se infirieron citas a partir del título, cuerpo o texto histórico. El 17 se informó listo con un solo santo disponible, manteniendo la otra opción en el aviso.
- [x] [Incidencia de preparación](https://github.com/gpersal/diocese-automation/actions/runs/49304116704): se agotaron 4 minutos al instalar dependencias de Ubuntu antes de iniciar sesión. Se conservaron las siete citas y se reportó el panel sin verificar, no vacío. Se retiró la instalación de paquetes del sistema, se comprueba el arranque de Chromium y solo entonces se entregan los secretos al paso de lectura.
- [x] [Incidencia de acceso](https://github.com/gpersal/diocese-automation/actions/runs/49305252278): el navegador ya arrancó, pero se agotó la espera al abrir el formulario antes de enviar credenciales. Las dos etapas iniciaban sesión por separado. En `98b3abf` se comparte una sesión efímera, se separa la respuesta inicial del GET de la espera de los controles y se registran etapa e intentos reales. Máximo tres GET ante fallos transitorios y ningún reenvío de credenciales por parte de la alarma.
- [x] [Repetición con sesión única](https://github.com/gpersal/diocese-automation/actions/runs/49307116984): las siete citas y los once candidatos de ACI llegaron, pero se agotaron los tres GET. La alarma marcó el panel sin verificar para las siete fechas; la finalización del job no acredita acceso. El mismo formulario respondió HTTP 200 en el equipo del operador. En `3c008f0` se distingue el último paso alcanzado (DNS, conexión, TLS, espera de respuesta o HTTP) con un GET sin credenciales dentro del límite de tres. No se registran cabeceras, direcciones de red, contenido de la respuesta ni credenciales.
- [x] Pruebas con transporte simulado, incluso sin pendientes y con fallo total. La CI incluye cambio de mes y edición, datos incompletos, desafío en mitad de la lectura, paginación desconocida, aviso sin datos privados, duplicados, fichas alternativas, caída parcial de la sesión y asignaciones simuladas con HTML local.

## 2026-12-13: productor web y contraste en Actions

- [x] [Primera entrega automática](https://github.com/gpersal/diocese-automation/actions/runs/49165603966) del Ordo público desde el equipo del operador. El lector inicia el flujo y no admite citas ni fechas manuales. No requiere tabla anual ni transmite sesiones. El acceso directo del runner al Ordo no se considera habilitado.
- [x] El [listado de ACI](https://www.aciprensa.com/santos/mes/12?page=2) sí incluye a San Juan de la Cruz y San Nimattullah Kassab Al-Hardini el 14. El Ordo identifica a San Juan de la Cruz como memoria obligatoria. Se reconocen los títulos «doctor de la Iglesia», «presbítero y doctor de la Iglesia», «Fundadora» y «Viuda» sin eliminar calificativos arbitrarios. ACI es respaldo cuando la celebración verificada no indica santo y provisional si falta evidencia del Ordo.
- [x] [Segunda corrida](https://github.com/gpersal/diocese-automation/actions/runs/49166684040): 7/7 citas oficiales, 7/7 fechas del panel, 453 evangelios y 400 santos. Se corrigieron los falsos positivos del 14, 15 y 16. El filtro se valida con control positivo y respuesta para la consulta; ni una pantalla vacía ni una búsqueda aislada acreditan ausencia. [CI: 115 pruebas de Python y 9 de Node](https://github.com/gpersal/diocese-automation/actions/runs/49166624848).

| Diciembre | Ordo 2027 | Estado del panel al consultar |
| --- | --- | --- |
| 14 | Mt 21,23-27 | Ambas asignaciones coinciden. Santo del Ordo. |
| 15 | Mt 21,28-32 | Ambas coinciden. Santa María de la Rosa (ACI). |
| 16 | Lc 7,19-23 | Ambas coinciden. Santa Adelaida (ACI). Lecturas del día prevalece sobre el resumen Lc 7,18b-23. Unicidad de la ficha de Lucas no certificada. |
| 17 | Mt 1,1-17 | Sin día. Evangelio y un santo encontrados; faltaba otra opción de ACI. |
| 18 | Mt 1,18-24 | Sin día. Una identidad relacionada por resolver y una opción faltante. |
| 19 | Lc 1,5-25 | Sin día. Presencia sin unicidad del evangelio. |
| 20 | Lc 1,26-38 | Sin día. Varias coincidencias para el evangelio. |

## 2026-12-13: Ordo y cotejo de asignaciones en solo lectura

- [x] Extracción automática local del Ordo oficial: siete citas del 14 al 20. Para el 16, `Lc 7,19-23` en «Lecturas del día → Evangelio»; `Lc 7,18b-23` se conserva como referencia del resumen de la Misa. No se enviaron las citas locales al runner.
- [x] [Corrida real en Actions](https://github.com/gpersal/diocese-automation/actions/runs/49132278497): leyó el panel para las siete fechas. El día 14 tenía un evangelio y un santo; el santo no coincide con los dos candidatos de ACI y el evangelio no se pudo cotejar. Del 15 al 20 no existía el registro del día; eso no implica que falten las fichas.
- [x] ACI verificó las siete fechas. El catálogo mostró 453 evangelios (identidades no reconciliadas en parte del inventario) y 400 santos (cobertura verificada); varias búsquedas quedaron sin acreditar. [CI sin credenciales](https://github.com/gpersal/diocese-automation/actions/runs/49132268162) pasó. Sin correo, escrituras en el panel, publicación de contenido ni cambios a `main`.
- En esta prueba inicial Cloudflare detuvo el acceso del runner al Ordo antes de la primera fecha (0/7). No se ejecutó el respaldo secundario ni se sustituyeron citas. La entrega automática se acreditó después con el productor web.

### 2026-12-12: consulta pública sin canal directo

- [x] Automatizar el [respaldo público de Recemos hoy](fuentes/ORDO_TABLA_ANUAL.md#alternativas-públicas-automáticas). En [Actions](https://github.com/gpersal/diocese-automation/actions/runs/48995116378) se recibieron seis citas atribuidas al Ordo sin ingresar datos a mano. El 16 se dejó sin verificar por discrepancia: Lc 7,18b-23 en las indicaciones atribuidas al Ordo y Lc 7,19-23 en la lectura. El Ordo directo sigue bloqueado desde el runner. No sustituir por calendarios de otros países, un RSS sin cobertura anticipada ni citas históricas.
- [x] Registrar los fallos del panel por etapa y preservar evidencia parcial sin mover estados editoriales. ACI mantuvo siete fechas y doce candidatos. El 14 se leyeron ambas asignaciones; para el 15–19 el calendario indicó que el día no existía.
- [x] Diagnosticar [timeout del panel](https://github.com/gpersal/diocese-automation/actions/runs/48995357548) antes de abrir el formulario de acceso. Se añadió reintento acotado del GET inicial (no del envío de credenciales) y pruebas de 503 recuperable y 403 sin reintento.
- [x] En la [corrida posterior](https://github.com/gpersal/diocese-automation/actions/runs/48995915677) se verificó el estado de asignaciones de las siete fechas: un evangelio y un santo leídos para el 13 y el 14; ausencia del registro del día para el 15–19. Leer una asociación no prueba que su identidad coincida con las fuentes. El informe conserva las discrepancias y no escribe en el panel.
- En esta prueba seguía pendiente la discrepancia del 16, resuelta después con la vista del Evangelio del Ordo. El respaldo secundario no se presenta como acceso oficial ni activa publicaciones.

## 2026-12-12: entrega del Ordo y asignaciones

- [x] El exportador local del Ordo produjo y validó 7/7 citas del 13 al 19. El [piloto en Actions](https://github.com/gpersal/diocese-automation/actions/runs/48989789760) produjo las siete filas, pero Cloudflare bloqueó 7/7 antes de escoger fecha. No se intentó eludirlo ni se subieron las citas.
- [x] ACI verificó las siete fechas y devolvió 12 candidatos en el listado mensual original. La migración de marca a EWTN no impidió esta consulta, pero no valida su nuevo santoral ni las biografías.
- [x] Se corrigió el alcance del selector de asignaciones, la conservación de evidencia parcial y la duplicación de fechas tras fallos. El [diagnóstico aislado](https://github.com/gpersal/diocese-automation/actions/runs/48991324362) confirmó el 13: evangelio observado y santo asignado por el control de quitar, identidad no acreditada; el 14: una cita y un santo observados. En el piloto, del 15 al 19 no existía el día. Esto no prueba ausencia de fichas.
- [Canal de entrega del Ordo](fuentes/ORDO_TABLA_ANUAL.md#canal-de-entrega-para-actions): entonces se consideró configurar `ORDO_REFERENCIAS_URL`. El productor web posterior no requiere esa variable. No se escribió en el panel ni se enviaron correos.

## 2026-12-11: fase 2 operativa, alarma editorial

- [x] Recibir el encargo de Planeación. El PR #1 implementa la alarma, no el video ni la creación de fichas o días.
- [x] Sustituir el piloto de tres días e input manual por siete fechas móviles en Bogotá, adquisición directa del Ordo y catálogo y asignaciones separados. La corrida no envía correos, no escribe ni tiene horario.
- [x] Verificar el lector automático en local para el 12 al 18 de diciembre: el Ordo aportó siete citas (incluida la regla de Guadalupe) y ACI aportó 12 candidatos. Esta prueba no acredita el acceso desde GitHub.
- [x] La [CI inicial en Linux](https://github.com/gpersal/diocese-automation/actions/runs/48903853199) pasó 100 pruebas de Python y 6 de Node. El aviso se probó con transporte simulado, incluso sin pendientes y con fallos parciales.
- [x] Aceptación técnica acreditada el 14 de diciembre: siete citas automáticas y lectura real de catálogo y asignaciones en GitHub Actions, en modo solo resumen. Ver la entrada del 14.
- [x] Ejecutar el [piloto real en GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/48903876228) en `solo_resumen`, calculando el 12–18 de diciembre en Bogotá. El informe preservó las siete fechas. ACI verificó las siete (12 candidatos); el Ordo quedó 0/7 por desafío de Cloudflare antes de abrir las fechas, en un intento y sin eludirlo. Ambos secrets permitieron la lectura del panel: 453 evangelios observados con identidades no reconciliadas y 400 santos con cobertura de inventario verificada. No se declararon fichas faltantes ni días listos.

| Fecha (diciembre de 2026) | Ordo en Actions | Candidatos ACI | Día y asignaciones en el panel |
| --- | --- | --- | --- |
| 12 | Sin verificar | 1 | Sin verificar |
| 13 | Sin verificar | 1 | Sin verificar |
| 14 | Sin verificar | 2 | Sin verificar |
| 15 | Sin verificar | 1 | Registro del día ausente |
| 16 | Sin verificar | 2 | Registro del día ausente |
| 17 | Sin verificar | 2 | Registro del día ausente |
| 18 | Sin verificar | 3 | Registro del día ausente |

La ausencia del día no equivale a una ficha faltante. Para completar la prueba, hace falta un canal autorizado del Ordo para el runner (o un productor autorizado que entregue citas automáticamente) y acreditar las asignaciones y las búsquedas no concluyentes. La entrada temporal del piloto se retira de la rama del PR; no se cambia `main`. No se guardó ni publicó nada en el panel y no se envió correo.

## Now (en progreso)

- [ ] Implementar PoC Playwright para Ordo UI (para reemplazar/robustecer Selenium cuando sea posible).

## Next (siguiente)

- [ ] Integrar el scraper de CEC como fallback en la implementación real de Fase 2 (cuando exista la Fase 2 real).
- [ ] Definir e incorporar `assets/branding/escudo-diocesis-neiva.png` (insumo bloqueante para generación de imágenes).
- [ ] Definir estrategia final de imágenes (plantillas vs IA vs reutilización de CEC) y criterios de aprobación editorial/legal.

## Blocked (bloqueado)

- [ ] Confirmar de dónde proviene el escudo/logo oficial en formato usable (PNG con transparencia) y si puede versionarse en el repo.

## Done (completado)

- [x] Documentar Ordo UI como fuente para texto completo (con limitación ±3 días).
- [x] Confirmar `node/npm/npx` instalados para habilitar Playwright.
- [x] Documentar CEC como segunda fuente de verdad y Vatican News como respaldo.
- [x] Implementar scraper CEC “Evangelio diario” (RSS -> artículo -> extracción de cita + texto): `scripts/cec_evangelio_scraper.py`

## Títulos por rango: corrección editorial posterior a a62916a

- [x] Implementar la sección 2.0 de la guía de títulos y probar las ocho fechas de 2026/27, el domingo variable, la Sagrada Familia el 30 y las memorias. No sobrescribir la corrección manual del 26 ni modificar el buscador. La regla anterior de excluir siempre el nombre del santo queda superada.

- [x] Pruebas locales: 216 casos, 213 aprobados, 3 omitidos. Sagrada Familia en 2021, 2022, 2023, 2025, 2026 y 2030; San Juan en día laborable, San José, San Bartolomé, Semana Santa y memorias. Sin Browser Run ni escrituras en el panel.
- [x] [Orden del lunes 28/12/2026](https://github.com/gpersal/diocese-automation/actions/runs/51619352862) del 24/12 a las 10:57 (Bogotá): HTTP 200 sin indicador concluyente. Relectura encontró el día; coincidieron Evangelio, santo, título, color y autor. Falló la comparación del texto de la reflexión antes del formato. El usuario confirmó visibilidad pública. No reenviar.
- [ ] Distinguir en la interfaz día ausente de día encontrado con discrepancia. Diagnosticar diferencias de reflexión sin guardar el texto: no atribuirlas al formato ni asumir que HTTP 200 confirma por sí solo.

## Selector de variantes tras volver a verificar

- [x] Reproducir la preferencia por sufijo y el bloqueo de alternativas. Implementar en local el selector, miniatura inferior y confirmación de la ficha escogida.
- [x] Validar con datos simulados: otra elección pese al sufijo, dos sin sufijo sin confirmar por defecto, comparación fija y rechazo de versiones obsoletas. 29 pruebas aprobadas. [Lecciones](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md) y [guía](runbook/REVISION_PRIVADA.md).
- [x] Publicar el lector en GitHub y la bandeja diaria en Cloudflare (versión da763322-26f3-4d50-b41e-94d2acae599c). Sin ejecutar la alarma ni tocar el panel.
- [ ] Comprobar en la próxima verificación real de una fecha libre con varias variantes. Una comparación guardada antes del cambio requiere volver a verificar para obtener las alternativas.
- [x] Reverificar fechas existentes desde la bandeja vigente. Prueba de regresión del jueves 31: doble lectura, ausencia posterior y rechazo de creación. Suite local de 30 pruebas aprobada sin órdenes reales.
- [x] Corregir días existentes: permisos, contraste con el estado actual, confirmación explícita y relectura. No incluido en el selector.

## Verificación contra la creación confirmada
- [x] Guardar por fecha y cuenta la selección aplicada tras «Creado y verificado». No sustituirla por una lectura ni por el correo. Sin selector en días existentes. Pruebas locales: diferencia repetida, lectura parcial, coincidencia posterior, cambio de bandeja y falta de referencia.
- [x] Modo Corregir separado: releer estado y catálogo, editar solo campos elegidos, presentar diferencias, cancelar sin envío, exigir confirmación y comprobar persistencia antes de actualizar la referencia. No recrear días ni modificar videos.

## Correcciones en Dios Hoy: alcance y comprobación
- [x] Separar título/color, autor/reflexión, santo y evangelio. Confirmar solo una operación y cotejar los campos publicados. Ver [guía](runbook/REVISION_PRIVADA.md#corregir-un-día-registrado-fase-2).
- [x] Ensayos desconectados del [editor](https://github.com/gpersal/diocese-automation/actions/runs/51642140111) y de la [identidad de la asociación](https://github.com/gpersal/diocese-automation/actions/runs/51642654024). No equivalen a guardados.
- [x] [Ensayo real del 1 de diciembre](https://github.com/gpersal/diocese-automation/actions/runs/51645697065): seis envíos con relectura. Autor y reflexión modificados y restaurados; San Carlos de Foucauld sustituido por San Agustín de Hipona y restaurado directamente. Lucas 1, 57-66 agregado junto a Mateo 8, 5-11 y retirado por identificador. Coincidencia final completa, incluido formato y video. Sin Browser Run. Retirado el flujo temporal.
- [ ] Validar en una fecha apta el reemplazo completo de evangelio sin video. No confundir con la prueba de segunda asociación.
- [ ] Mantener fuera del cambio automático los evangelios con video o reflexión no estándar y los días con varias asociaciones. Resolver el traslado sin pérdida antes de ampliarlo.
- [ ] Fase 3 separada: validar otra plantilla de Pascua con borde y espaciado correctos; no usar las descartadas.

- [x] [Preparación real del jueves 31](https://github.com/gpersal/diocese-automation/actions/runs/51643728006): 2 min 26 s, sin relevo. La interfaz desplegada mostró título, color, autor, reflexión, San Silvestre y las dos variantes de Juan. Al elegir la otra se mostró la diferencia. Se volvió a la publicada y se comprobó «No hay cambios», sin confirmar ni escribir.
