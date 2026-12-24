# Caso de estudio: la alarma editorial de Dios Hoy

**Diócesis de Neiva · Fase 2 · Corte: 15 de diciembre de 2026, hora de Bogotá.**
Este documento explica las decisiones. El [plan de la alarma](../PLAN_ALARMA_EDITORIAL.md)
fija los límites y el [ToDo](../TODO.md) registra el estado operativo. Ningún escenario
descrito aquí autoriza una ejecución, un cambio de permisos ni una publicación.

## 23 de diciembre: un HTTP 200 no demuestra persistencia

En las altas del sábado 26 y domingo 27 hubo respuesta HTTP 200 al POST,
pero la relectura no encontró el día. No se conservó la respuesta de aplicación.
En adelante distinguir HTML, redirección, error o éxito declarado de la acción
y respuesta no concluyente. No volcar mensajes ni datos del panel. Solo la
relectura coincidente permite confirmar el alta. Una orden de verificación
con resultado «sin cambios» no es una publicación.

La [prueba del 26](https://github.com/gpersal/diocese-automation/actions/runs/51371697368)
no dio indicador de aplicación. En un servidor local se reprodujo un HTTP 200
con un rechazo ficticio: el escritor conservaba el acuse HTTP positivo. Un error
explícito del formulario o de la acción invalida ahora ese acuse; se conserva
la relectura sin repetir el envío. No atribuir al panel el error simulado.

## 23 de diciembre: cobertura no equivale a coincidencia

El [informe](https://github.com/gpersal/diocese-automation/actions/runs/51321504382)
registró dos fechas sin selección y ninguna ficha seleccionada sin imagen.
Antes de investigar la descarga, comprobar el nombre literal. En vez de añadir
una variante por ficha, distinguir el rango de la celebración («Solemnidad»)
de su identidad («Natividad del Señor»). Para el 29 buscar por apellido
Becket y no confundir «Arzobispo y Mártir» con un apellido. La prueba
local con «Santo Tomás Becket» no demuestra el nombre almacenado en el panel.

## 22 de diciembre: intentar guardar no significa haber creado

Las órdenes posteriores del [25](https://github.com/gpersal/diocese-automation/actions/runs/51132762150)
y [26](https://github.com/gpersal/diocese-automation/actions/runs/51132788711)
llegaron al intento de envío. El HTTP 200 inicial era del acceso, no del alta.
El registro antiguo no distinguía falta de acuse, rechazo o fallo de relectura.
Dos consultas posteriores por fecha mostraron ambas libres. No inferir que
la red falló ni que bastaría con repetir el POST. Registrar el estado HTTP y
la categoría del fallo sin exponer la respuesta. Verificar en una pestaña
limpia para no competir con la navegación del formulario.

En dcfbd26, un clic interceptado antes de generar el POST habría dado
«no_verificado». Ambas órdenes dieron «guardado_no_confirmado»: el indicador
se activaba después de validar el POST pero antes de enviarlo al servidor.
La [comprobación posterior](https://github.com/gpersal/diocese-automation/actions/runs/51135433027)
no encontró las fechas. No confundir un intento local con recepción en destino.

El 27 mostró otro riesgo: la ficha elegida puede cambiar de uso mientras
aparece una variante nueva. Volver a buscar el pasaje completo, conservar los
espacios en el identificador literal y comparar el enlace además de los textos
e imágenes. Una coincidencia por nombre no acredita el diseño de la imagen.

## 22 de diciembre: no verificado no significa existente

Las órdenes del 25 y el 26 llegaron a GitHub. Los sondeos agotaron 15 003
y 15 011 ms en conexión TCP sin respuesta HTTP. La navegación posterior
terminó en acceso sin acreditar sesión; no se registró el subpaso. El calendario
no se consultó y no hubo alta. Las métricas de ambos Workers no mostraron
errores de ejecución; la telemetría detallada no estaba disponible (403).
No inferir un rechazo de contraseña ni una IP bloqueada.

El relevo cambia de máquina, no de aprobación: conservar ejecución, selección,
modo de solo verificación y vencimiento. La primera máquina cede el lote
completo antes de usar credenciales; la segunda lo toma una sola vez.
Un resultado parcial, una respuesta incierta al guardar o un fallo posterior
al acceso nunca justifican reiniciar el lote. Ver [procedimiento](../runbook/REVISION_PRIVADA.md).

## 22 de diciembre: el clic no es la publicación

El proceso de video de las 08:15 terminó en verde después del clic en
Guardar. La ficha pública mostraba el Evangelio y la cabecera de la
reflexión sin el reproductor. El log antiguo no demuestra si persistió el
cambio. Separar fecha del registro, contenido reabierto y página pública.
Volver a localizar la sección tras la carga dinámica; una referencia al
DOM inicial puede caducar. El 20 sirvió como control positivo y el 22 como
control negativo inicial. A las 09:24 el mismo video ya estaba presente una
sola vez en el editor y en la web, confirmado después desde el Mac. No se
volvió a guardar. No hay evidencia para distinguir propagación tardía de una
intervención externa. Ver [operación diaria](../runbook/OPERACION_DIARIA.md).

## 22 de diciembre: el encabezado no es la cita

La entrega del 29 parecía incompleta aunque el Evangelio estaba en la fuente.
El filtro rechazó ° (U+00B0) en vez de º (U+00BA). Validar el ordinal numérico
sin alterar la evidencia original y comprobar que coincide con el día de la
Octava. En las ferias del 29 al 31 se observaron tanto «Octava» como «de la
Octava». No aplicar esta regla a domingos ni a fiestas. El texto literal
«null» no identifica una celebración; se usa el encabezado fechado. Un error
estructural de lectura sigue siendo un error, no una feria.

Si se pierde la lectura, cotejar las referencias disponibles de ACI como
información, sin atribuirlas al Ordo ni permitir el armado. Si tampoco hay
acceso al panel, conservar los nombres sin afirmar que faltan fichas.
La regresión debe comprobar tanto el dato recuperado como el permiso que
no debe concederse. No confundir éxito del transporte con resultado editorial.

## Incidente posterior: 21 de diciembre

La propuesta de las 10:27 observó una fecha libre. La orden de las 10:33
informó no_verificado tras 15,83 s de script. Es compatible con el sondeo de
15 s, no una prueba del motivo: el registro anterior no distinguía las etapas.
A las 10:42 y 10:44 el martes ya estaba presente y las dos fichas coincidían.
Un estado de la orden no es un estado actual del calendario ni una prueba de
autoría. Conservar el bloqueo y releer antes de cualquier nueva acción.
Ver [evidencia](../TODO.md#2026-12-21-cobertura-real-y-creación-con-aprobación-expresa).

## Verificación antes de publicar (21/12)

El [primer ejecutor](https://github.com/gpersal/diocese-automation/actions/runs/50845735109)
no pudo acceder. En [la siguiente lectura](https://github.com/gpersal/diocese-automation/actions/runs/50846213632)
los tres registros tenían los seis campos y sus seis imágenes coincidían, pero
variaron tres huellas de texto calculadas sobre toda la página. Acotar el texto
al bloque editorial y probar ambos casos: interfaz dinámica sin cambio editorial
y cambio editorial con la misma foto. Una coincidencia de imagen no sustituye
la comprobación del texto. El calendario ya ocupado no debe llegar al alta.

## El caso en un minuto

Necesitábamos saber con una semana de anticipación qué evangelios, santos y días estaban
preparados. GitHub pudo leer el panel, pero recibió una verificación de acceso antes de
llegar al calendario del Ordo. Cloudflare pudo leer el Ordo y entrar al panel por separado,
pero agotó la CPU al intentar resolver toda la semana en un solo paso. Cambiar de reloj
no corregía el acceso, y ampliar el tiempo de espera no corregía el consumo de CPU.

Por eso separamos dos trabajos: obtener la referencia litúrgica y verificar el contenido
diocesano. Se eligió que Cloudflare programe, lea y entregue; GitHub compara e informa.
El [ensayo real](https://github.com/gpersal/diocese-automation/actions/runs/49688210427) probó la
entrega y el correo de diagnóstico, no el cotejo completo: seis citas y un timeout al abrir
el panel. Un aviso aceptado y un resultado técnico fallido pueden coexistir. Consultar la
[guía de la ruta B](../runbook/ENTREGA_ORDO_CLOUDFLARE.md) antes de cualquier activación.

## Qué significa revisar un día

Para cada fecha de mañana a D+7, ambas incluidas, responder tres preguntas distintas:

1. ¿Qué celebración, cita, semana, color y santo corresponden según el Ordo colombiano?
   Consultar ACI Prensa para todas las fechas. Si el Ordo confirma un santo propio, marcarlo
   primero y mantener los demás nombres en el aviso sin sustituirlo. Un fallo del Ordo
   no demuestra que no haya santo propio. No calcular la cita a partir de otro año.
2. ¿Existen las fichas correctas en el catálogo? Buscar variantes del nombre y validar la
   identidad. En el evangelio comparar libro, capítulo, versículos, segmentos y variante.
3. ¿Existe el registro del día y tiene esas fichas asignadas? Una ficha disponible no
   implica que el día se haya creado ni que sea la ficha que se publicó.

**Ejemplo real del [piloto del 14](https://github.com/gpersal/diocese-automation/actions/runs/49311923591):**
para el 17 se encontraron Mt 1,1-17 y San Lázaro, pero no había registro del día. Se podía
proponer el armado y señalar que faltaba otra opción de santo. Para el 20 había varias
fichas de Lc 1,26-38. No se podía escoger una automáticamente. No se guardó ningún día.
Estos ejemplos describen la observación de entonces, no el estado actual del panel.

## Escenarios explorados

| Escenario | Evidencia | Decisión y condición para retomarlo |
| --- | --- | --- |
| GitHub programa y hace todo | [Consulta directa](https://github.com/gpersal/diocese-automation/actions/runs/48664420199): desafío HTTP 403 antes de elegir fecha. El [horario de Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) también admite retrasos. | No basar el servicio en esta combinación. Son dos problemas independientes. Se desconoce qué regla causó el desafío. No eludirlo. |
| Mac lee; GitHub contrasta | El 14 de diciembre se verificaron 7 citas, 11 candidatos, 453 evangelios, 400 santos y 7 estados del calendario con una sesión de lectura. Quedaron ambigüedades editoriales. | Útil para diagnosticar. Descartado para operar: debe funcionar con el Mac apagado. Un horario local, una sesión abierta o un equipo personal dedicado mantienen esa dependencia. |
| Tabla anual, archivo móvil o fuente alternativa | La [muestra del Ordo](../fuentes/ORDO_TABLA_ANUAL.md) contiene ferias, solemnidades y variantes. No acredita texto completo anual. El histórico de la CEC permite contrastar textos, no seleccionar por anticipado el evangelio de una fecha futura. | Reserva, no carga manual diaria. Reconsiderar si hay suministro oficial autorizado, renovación automática, vigencia y cobertura por fecha y misa. No se acreditó una API oficial para terceros. |
| Cloudflare hace todo en un paso | El [registro de la rama experimental](https://github.com/gpersal/diocese-automation/blob/7de79d08add7757c1462feebdcab7f9fb8abddbc/docs/TODO.md) confirma acceso aislado al calendario. El inventario y después la variante con buscadores encontraron cortes de CPU. | No repetir sin rediseño. Reducir la cantidad de fichas descargadas no bastó. Un corte técnico no es rechazo de la contraseña. |
| Cloudflare por pasos | Prototipo local: reserva, un inicio de sesión, reconexión por candidato y por fecha, cierre e informe. Se probaron fallos y conservación de resultados, no la semana autenticada en la nube. | Conservar sin desplegar. Comparar con búsquedas agrupadas por fecha en una misma sesión. Exigir controles de solo lectura, resultados por fecha y medición real antes de elegir. |
| Híbrido A: GitHub pide el Ordo | El [flujo implementado](../../.github/workflows/diocesis-alarma.yml) llama a Browser Run y luego ejecuta el cotejo. El [ensayo sin permiso configurado](https://github.com/gpersal/diocese-automation/actions/runs/49388762373) hizo cero llamadas al servicio. | Piloto manual actual. Necesita acceso de GitHub a Browser Run. No confundir configuración ausente con fallo del Ordo. |
| Híbrido B: Cloudflare entrega el Ordo | Elegido el 15 de diciembre. El lote de prueba ocupó 5.668 bytes, dentro de los [límites de entradas de GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch). | Implementado sin activar. Elimina la llamada de regreso a Cloudflare y el horario de GitHub, no la cola de GitHub. |

## Cómo funcionaría el híbrido B

```mermaid
flowchart TD
    A["Un horario en Cloudflare"] --> B["Fijar fecha de Bogotá y comprobar cuota"]
    B -->|Disponible| C["Browser Run: leer el Ordo y cerrar la sesión"]
    B -->|Sin margen| D["Preparar entrega parcial con diagnóstico"]
    C -->|Incidencia| D
    C -->|Lectura completa| E["Entregar la semana al iniciar GitHub Actions"]
    D --> E
    E -->|Aceptada| F["Validar lote, consultar ACI y leer el panel"]
    E -->|Sin confirmación| G["Conciliar antes de repetir y avisar por una vía independiente"]
    F --> H["Resumen por fecha y, solo si se autoriza, correo"]
    H --> I["Comprobar finalización y cobertura"]
```

Un [único horario](https://developers.cloudflare.com/workflows/build/trigger-workflows/)
puede iniciar un flujo de varios pasos. Cada paso devuelve datos recuperables. Un reinicio
no conserva por sí solo el navegador, la sesión ni una operación externa pendiente de confirmar.
Las [reglas de Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/)
recomiendan aislar operaciones externas y evitar concentrar la CPU en un paso.

**Entrega propuesta.** Una sola solicitud de inicio con datos públicos, sin URL pública nueva
ni archivo preparado por el operador. Incluir versión del formato, fecha base de Bogotá,
hora de captura, clave de corrida y una fila por fecha con procedencia, edición, vigencia,
celebración, semana y su evidencia, colores posibles, variante, cita, santo aplicable o motivo
de falta de verificación. No enviar texto bíblico completo, datos del panel, cookies o secretos.
Validar el tamaño del mensaje final, no solo el de esta muestra. No truncar ni ejecutar las entradas.

**Permisos.** El [enlace interno de Browser Run](https://developers.cloudflare.com/browser-run/script/)
permite que el Worker lea el Ordo sin dar un token de Cloudflare a Actions. El sentido contrario
requiere [autorización de escritura en Actions](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event)
para el repositorio. Ese permiso no está restringido a un único flujo: limitar el destino en el
emisor y validar la identidad y rama esperadas en el receptor. No reutilizar por defecto los
permisos del video. Las credenciales del panel y del futuro correo corresponden a GitHub.
No extraerlas al Mac. La conexión de compilación de Cloudflare no concede permiso de ejecución.

**Receptor integrado en main.** El [receptor](../../.github/workflows/diocesis-alarma-entrega.yml)
debe validar autorización, fecha base, D+1 a D+7 sin duplicados, edición, antigüedad y
procedencia antes de comparar. Reutilizar [la validación de citas](../../scripts/alarma_lanzar.py)
y [el cotejo](../../scripts/alarma_solo_resumen.sh), sin volver a consultar el Ordo desde GitHub.
El registro temporal es interno a esa corrida. No publicar el lote bruto ni datos privados.

## Lecciones que evitaron diagnósticos equivocados

**Actualización del 18 de diciembre de 2026.** La fecha civil identifica el informe
del día, no necesariamente una celebración. El 24 aparecen dos jueves: la feria
privilegiada y la entrada de Navidad. El 25 una sola tarjeta remite a varias misas
y la del día ofrece dos formas. En cambio, el identificador de la ficha del panel
es la cita literal o el nombre literal. No confundir ninguna de estas situaciones
con un duplicado del catálogo. Una consulta sin resolver no prueba ausencia.

Para la reflexión se prefiere **siempre la forma larga** si la misa elegida permite
ambas. El 25 se coteja Juan 1, 1-18 y una plantilla de Navidad. Se verifican los
rótulos y las dos referencias, no el primer rango encontrado. El 18, que el envío
terminara correctamente solo significó que Gmail aceptó el informe con los tres
días cercanos verificados; no que el Ordo hubiera aportado las siete citas.

En el [calendario del Ordo](https://web-ordo-colombiano.cec.org.co/liturgico) se
comprobaron también dos patrones para Semana Santa de 2027: el 25 de marzo está en
Cuaresma y en el Triduo; el 27 figura dos veces dentro del Triduo. Agrupar solamente
por fecha y tiempo perdería la segunda entrada. Antes de elegir, distinguir
celebración, rito, misa y forma. No decidir por posición, color o la primera cita.
Ver [prueba de regresión](../../tests/alarma_lectores.test.mjs) y
[acciones pendientes](../PLAN_ALARMA_EDITORIAL.md#registro-de-incidencias-y-prevención).

| Observación | Interpretación y regla para el futuro |
| --- | --- |
| El lector no ve mañana entre las próximas celebraciones. | En UTC puede ser ya el día actual. Revisar solo la tarjeta activa y contrastar los encabezados del detalle y la lectura antes de aceptar una cita. |
| Una máquina no conecta y otra sí. | [La prueba aislada](https://github.com/gpersal/diocese-automation/actions/runs/49705605559) recuperó 7/7 con un relevo antes de autenticar. No prueba la causa de red ni justifica repetir credenciales o ignorar rechazos. |
| La portada abre o el formulario responde. | No demuestra acceso autenticado. Confirmar una página privada y luego la cobertura del calendario. Una navegación intermedia fallida no prueba que la contraseña sea incorrecta. |
| La vista previa del Ordo difiere de la lectura. | Comparar fecha, celebración y variante con la cita que acompaña al texto. Para Guadalupe se adoptó Lc 1,39-47, no 48; para el 16 de diciembre de 2026, Lc 7,19-23, no 18b-23. No generalizar una excepción a todas las fechas. |
| Una búsqueda no devuelve filas. | Confirmar que el filtro funcionó con un control positivo y que hay cobertura. Una traducción, un tratamiento o un nombre abreviado puede ocultar una coincidencia. Un nombre parecido no prueba identidad. |
| El portal o el santoral cambia. | Revisar el [cambio de ACI a EWTN](../fuentes/ACIPRENSA.md). Una ruta que ya no entrega candidatos verificables es un fallo de fuente, no un día sin santos. |
| La tarea aparece terminada. | Separar aceptación del disparo, inicio del trabajo, finalización técnica y cobertura editorial. Un resultado parcial puede conservar información útil sin declarar faltantes. |
| Falló una compilación en Cloudflare. | La configuración apuntaba a la raíz y el proyecto experimental está en `cloudflare/alarma`. El empaquetado local solo pasó en la subcarpeta. Sin registro remoto completo, es una causa probable. No confundir desplegar una versión con ejecutar la alarma o publicar video. |
| El correo de prueba llegó. | Demuestra el transporte de un mensaje ficticio, no que se haya revisado la semana. La entrega diaria y la escritura requieren autorizaciones distintas. |

## Qué se midió realmente

Consultar siempre los [límites y criterios de parada](../PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada)
antes de una prueba. Las cifras siguientes son históricas, no un saldo vigente ni garantías.

| Medición del 15 de diciembre | Resultado | Qué no demuestra |
| --- | --- | --- |
| Ordo real, 16 al 22 de diciembre, en Cloudflare | 31,082 y 38,383 s de reloj; 7/7 citas. | No es CPU ni consumo final del navegador. |
| Ordo real, misma semana, en Chromium del Mac | 25,246 s iniciales y 13,661 s reutilizando el listado tras validar encabezados. 7/7 iguales. | Dos muestras no predicen la latencia remota. |
| Validación local de la semana | 2,056 ms de CPU del hilo de Node en la primera pasada. ACI devolvió 11 candidatos reales. | No incluye CPU de la navegación, del análisis HTML externo o del acceso al panel. |
| Reconectar Playwright a una pestaña en blanco | 4 de 26 ciclos locales superaron 10 ms de CPU. | Señal de riesgo, no una prueba autenticada ni una reproducción exacta del límite de Cloudflare. |
| Semana por buscadores en un solo paso | Corte por CPU tras 83,285 s de reloj. El contador de cuenta pasó de 416,449 a 563,893 s después del cierre. | Los 147,444 s de diferencia no equivalen al coste de una semana completada. Un navegador desconectado puede seguir consumiendo cuota. |
| Pruebas de software | [188 en GitHub](https://github.com/gpersal/diocese-automation/actions/runs/49611424862) sobre el híbrido A; 52 locales en la rama experimental. | Son conjuntos diferentes. No sumarlos como una prueba de producción ni mezclar ventanas o corridas. |

## Cómo retomar el caso

1. Leer el [estado de fase 2](../fases/FASE_2_ALARMA_EDITORIAL.md) y elegir **una sola** ruta.
   El piloto A está en `codex/alarma-editorial`. El prototipo nativo se conserva en
   `codex/alarma-cloudflare`: `183d35b` separa pasos y `93915e2` optimiza el lector y añade
   el medidor local. Estos dos cambios eran locales al corte; no suponerlos desplegados ni
   disponibles en otro equipo. El receptor B requiere estar en `main` antes de iniciar la prueba.
2. Probar primero el intercambio sin credenciales ni navegador remoto: semana completa, parcial,
   vacía, caducada, repetida, fuera de ventana y con variantes. Rechazar una entrega no autorizada.
   Comprobar que ninguna entrada inicia correo, escritura ni una segunda lectura del Ordo.
3. Si falla el Ordo, entregar las fechas afectadas con motivo explícito. Si GitHub no confirma
   recepción, buscar la ejecución por su clave antes de repetir. Registrar el identificador si
   se recibió. Probar cola, cancelación, caída del emisor y falta de informe. Elegir una vía de
   alerta que no dependa del mismo proceso fallido; todavía no está habilitada.
4. Solo con autorización y cuota, realizar un ensayo remoto de lectura sin Mac: un acceso
   al panel, siete estados, referencias y santoral, cobertura y motivos por fecha, cierre y un
   resumen. Registrar hora prevista, disparo, inicio, fin y consumo estabilizado. Verificar el
   horario después y por separado. No declarar autonomía con resultados de corridas distintas.
5. Si la variante nueva no cumple, detener su disparador y conservar la anterior sin activar
   ambas. Mantener intacto el video. La creación de fichas faltantes corresponde a fase 3.

**Para documentar el próximo ensayo:** fecha y zona, variante y revisión del código, hipótesis,
ventana, entorno, pasos con CPU o reloj claramente etiquetados, consumo antes y después,
cobertura, fallo observado, enlace a evidencia sin secretos, decisión y condición para reconsiderarla.

## 23 de diciembre de 2026: calendario incompleto y formato

El alta manual reveló que no había tiempo litúrgico posterior al 24. El año
litúrgico no coincide con el civil: diciembre de 2026 desde Adviento pertenece
al ciclo 2027. Tras completar los períodos se verificó la selección y se creó
solo el 26 (Actions 51391600279). Un HTTP 200, un aviso sin clasificar o un
calendario abierto antes del guardado no prueban persistencia. Releer en una
página nueva y no reenviar si la respuesta es incierta.

El nuevo control comprueba intervalos inclusivos por ciclo. Un hueco, dos
períodos para la misma fecha o una lectura incompleta impiden el alta de esa
fecha. No se infiere el color de la fiesta a partir del período: San Esteban
es rojo dentro de Navidad. Avisar sobre la primera incidencia de los próximos
14 días sin impedir la salida del correo. Comunicar categorías, nunca el
contenido privado del aviso del servidor.

La versión usada el 26 cotejaba texto plano: un resultado positivo no probaba
la maquetación. Exigir encabezado 1, centrado, negrita y cursiva en el Delta
del formulario y del POST, y comprobar el DOM persistido. No corregir registros
existentes mediante otra alta. En la confirmación individual o múltiple se
edita el título por fecha, no la fuente ni las fichas. Mantener la propuesta
original para el cotejo de la Sagrada Familia. La Octava de Navidad no es Pascua.

Corrección: el campo interno del editor no equivale al Delta enviado. Antes del envío
validar el formato visible del encabezado; al interceptar la orden, comprobar el Delta.
Criterio histórico superado: para el 26/12/2026 corresponde «Fiesta de San Esteban,
protomártir». Véase [precedencia y títulos](../liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md).

## Jueves 31/12/2026: una variante apareció después del correo

El correo mostraba la ficha de la solemnidad (Juan 1, 1-18). Al verificar,
el catálogo también ofrecía la variante con sufijo Navidad. El lector devolvía
solo la preferida; la bandeja restringía la aprobación a la clave anterior.
No era un fallo de Gmail ni una cita duplicada. Recomendación, identidad de
ficha y decisión editorial deben tratarse por separado.

Cambio local: cotejar el pasaje, conservar referencias literales e identificadores
de las opciones vigentes, comprobar la versión y respetar la elección al preparar
la orden. La comparación histórica no debe cambiar al alternar la vista previa.
Si no hay evidencia suficiente no se debe inferir que falta la ficha.

Pruebas: ejecutar las de interfaz desde su carpeta, no desde la raíz (el simulador
resuelve allí sus dependencias). 29 pruebas locales aprobadas con Chromium,
catálogo, bandeja y órdenes simuladas. Sin escrituras reales ni Browser Run.
No demuestra rendimiento en producción. Ver [guía](../runbook/REVISION_PRIVADA.md).

### Jueves 31: faltaba verificar después de «Ya existe»

La [lectura del 24 a las 11:27 de Bogotá](https://github.com/gpersal/diocese-automation/actions/runs/51624567153)
encontró el día existente. La interfaz ocultaba toda la barra y el servidor rechazaba
otra decisión. Las pruebas del selector acababan antes de esta segunda consulta.
Lección: comprobar la transición siguiente desde estados persistidos, no solo el
primer resultado. La orden de relectura no contiene propuesta de alta y no puede
pasar a creación aunque el registro desaparezca. Se probó en local, no sobre el panel.

### No convertir una lectura en aprobación

Comparar con la última lectura ocultaría en la segunda consulta un cambio no
aprobado. Comparar con el correo ignoraría el título editado o la variante elegida.
La referencia solo nace al acreditar el alta confirmada. La prueba reemplaza la
bandeja y mantiene esa referencia. La relectura no ofrece variantes ni edita.

## Lección: consultar, corregir y reasignar son operaciones distintas

El jueves 31 mostró que recibir «Ya existe» no acredita quién creó el día ni autoriza reemplazarlo. El formulario Editar día contiene título, fecha y color; el prototipo deja fija la fecha. El panel administra aparte las asociaciones y la reflexión pertenece al Evangelio asignado. Agregar y eliminar no constituyen un reemplazo seguro. Tampoco equivale a cambiar la imagen compartida en el catálogo.

Pruebas locales: cancelar sin nueva orden, comparar variantes sin enviarlas, rechazar campos ajenos y registros distintos, detenerse por cambios concurrentes y no considerar suficiente el acuse sin relectura. No se ha validado una escritura real. Los avisos 7/5/3 no convierten una lectura fallida en ausencia ni sustituyen el consentimiento.

### Ensayo de edición sin conexión: San Agustín de Hipona y miércoles 23

El simulador asumía un campo oculto para el color y un identificador de día opcional. El formulario real contradijo ambos supuestos. Se comprobaron los siete colores interceptando envíos sin conexión. Un título con paréntesis no generó petición. Se ajustó la validación y se añadieron casos negativos.

En el santo se eligió un PNG local de 1200 × 700. La petición bloqueada contenía el identificador, nombre, biografía Quill y archivo. Coincidieron los bytes, el texto y la alineación justificada. Comparar el Delta, no el HTML del editor. El validador local exige esos datos y no habilita cargas. Ocho envíos bloqueados, sin evidencia de persistencia ni cambios públicos. No extrapolar al formulario de Evangelios.

### Guardado manual autorizado sin cambios

Se pulsó una sola vez Editar día para el miércoles 23 de diciembre de 2026 sin tocar los campos. El botón se deshabilitó y el panel regresó al calendario. Tras recargar y abrir el mismo registro se conservaron fecha, título «Miércoles de la IV semana de Adviento», morado, Lucas 1, 57-66, San Juan Cancio, autor, texto visible de reflexión y enlace del video. Sin reintento ni Browser Run. Esto acredita la conservación de los datos observados, no que el servidor haya escrito en la base ni que una corrección con valores distintos funcione desde la automatización.

### Corrección real reversible del 1 de diciembre de 2026

Con autorización explícita, el ejecutor local cambió solo «Diciembre» a «diciembre» y releyó el valor nuevo en el mismo registro. Restauró la mayúscula con una segunda orden y comprobó el resultado. Una lectura independiente confirmó identificador, título, color, Evangelio, santo, autor, texto e indicador de formato de la reflexión, y la misma URL del video. No se probó reproducción ni se modificaron asociaciones. No se ejecutó la cadena remota de GitHub y Cloudflare.

Los avisos de respuesta no aportaron un indicador explícito de éxito. La evidencia fue el acuse junto a la relectura de un valor realmente distinto y luego su restauración. El texto «alta» en el registro del envío procede del diagnóstico compartido, no de una creación.

### Plantillas: distinguir tema y diseño
La página 16 coincide visualmente con la ficha de Domingo del Tiempo Ordinario. En cambio, tres composiciones rotuladas como Pascua difieren en borde y espaciado. Una coincidencia de título o escudo no acredita el diseño: mantener la plantilla pendiente antes que sugerir una descartada.

### La cita publicada puede ser el error
Limitar las variantes al pasaje publicado excluía el pasaje esperado si eran distintos. La prueba local conserva ambas referencias y no confunde los nombres de santos por prefijo. Comparar no autoriza sustituir. En el ensayo de reflexión el texto visible no demuestra que siga el video: se compara el documento estructurado y se bloquea la petición. La prueba pasa en un formulario simulado, no acredita aún el formulario real.

### Fase 2: identidad de las asociaciones
El primer ensayo combinado se interrumpió sin confirmar el paso; se separó la lectura de la interacción desconectada y se añadieron marcas de etapa. El identificador de la reflexión no es el de la relación día-evangelio. El ensayo desconectado 51642654024 cotejó el de la ruta con el del formulario para retirar la asociación. No inferirlo del título ni del identificador del catálogo.
El editor envía el documento entero, incluido video. Cotejar el contenido estructurado, no solo el texto visible. Un cambio de ficha no es una edición del catálogo. No retirar una asociación hasta comprobar ambas. Un fallo intermedio requiere revisión, nunca reenvío automático. Pruebas con guardado real de título y restauración no acreditan guardados de otros formularios.

El ensayo 51643145997 falló antes de enviar: hay dos entradas de texto en Agregar Evangelio. Seleccionar por dailyItemReflectionAuthor, no por posición. En 51643382624 coincidieron los cinco controles del envío bloqueado. El ensayo nunca cambia el panel.

### Guardados históricos reales y restauración (24/12/2026)
[Acciones y relecturas](https://github.com/gpersal/diocese-automation/actions/runs/51645697065). El panel respondió sin indicador explícito en las seis operaciones; verificar siempre por lectura independiente. Agregar Santo sustituye la relación sin eliminarla antes. Agregar Evangelio conserva la previa: verificar ambos antes de retirar únicamente la temporal. En el registro del 1 de diciembre la asociación original conservó su identificador y el documento con video coincidió íntegramente al finalizar. No se hizo un reemplazo destructivo ni se editó el catálogo.
La lectura del 1 al 22 no encontró un marcador estándar trasladable. No asumir la ortografía actual en el histórico: la grafía del apellido y los dos puntos del encabezado difieren. Una comprobación previa detuvo el ensayo sin escribir por ese motivo. Validar el YAML antes de publicar: una línea duplicada impidió iniciar el primer flujo de escritura. Retirar la herramienta temporal tras el ensayo.
