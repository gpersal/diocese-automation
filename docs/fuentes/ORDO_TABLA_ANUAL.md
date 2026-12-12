# Tabla anual de citas del Ordo Colombiano

Estado al 10 de diciembre de 2026: propuesta documentada. La muestra confirma la estructura por fecha del impreso; aún no se ha aprobado ni incorporado una tabla anual a la alarma.

## Evidencia

- **Edición vigente identificada:** *Ordo 2027*, Departamento de Liturgia de la Conferencia Episcopal de Colombia. La portada y la muestra interior figuran en la [ficha de DistriCatólicas](https://www.districatolicas.com/tienda/productos/detalle/15045/ordo-2022), referencia comercial `7700800090005`. Otra [ficha colombiana](https://www.almacenliturgico.com/producto/ordo-liturgico-agenda-2027/) corrobora el título y el año. La vigencia operativa se tomará de los límites impresos del año litúrgico, no del 1 de enero al 31 de diciembre.
- **Impreso, verificación directa de la muestra:** la segunda fotografía de DistriCatólicas muestra las páginas 146–147, con entradas del 6 al 10 de junio de 2027. La sección «Misa» trae la cita del Evangelio al final del bloque de lecturas. Ejemplos: domingo 6, `Mc 3, 20-35` (p. 146); martes 8, `Mt 5, 13-16` (p. 147). También aparecen notas locales de distinta jerarquía; no se deben confundir con la celebración nacional del día ni aplicarlas a Neiva por defecto.
- **Solemnidad, verificación directa en el [Ordo digital oficial](https://web-ordo-colombiano.cec.org.co/inicio):** al abrir «Lecturas del día» del martes 8 de diciembre de 2026, el encabezado indicó «Solemnidad, Blanco» y la sección Evangelio mostró `Lc 1, 26-38` (Inmaculada Concepción). Como control, el mismo recorrido mostró `Mt 11, 11-15` el jueves 10, feria o memoria libre de Adviento. La [CEC describe la cobertura digital](https://cec.org.co/index.php/sistema-informativo/actualidad/episcopado-presenta-nueva-version-del-aplicativo-ordo-colombiano) para misas feriales, dominicales y festivas.
- **Lo que falta probar en el impreso:** no se encontró una vista pública legible de sus páginas de solemnidades. La verificación digital no sustituye esa evidencia ni acredita la cobertura completa del libro. No se incorporan lecturas de otros países, calendarios religiosos particulares, el RSS diario ni registros de años anteriores.

## Prueba de viabilidad con el ejemplar

1. Revisar portada, página legal y límites de la edición. Registrar editor, año litúrgico, páginas y, cuando exista, versión o fe de erratas.
2. Cotejar una feria, un domingo, la Inmaculada Concepción (8 de diciembre de 2026) y la Natividad (24–25 de diciembre de 2026). Ver si el impreso da la cita explícita, remite al Leccionario o distingue varias misas. Una muestra de la Natividad debe conservar la vigilia, la noche, la aurora y el día como variantes distintas si el ejemplar las indica. El [calendario de la Santa Sede](https://press.vatican.va/content/salastampa/es/bollettino/pubblico/2026/11/24/241126b.html) ilustra la distinción de misas de noche y día; no se usa para fijar las citas de Colombia.
3. Añadir una solemnidad móvil o trasladada, una fecha del Triduo y un caso de calendario propio aplicable a Neiva. [La Instrucción General del Misal Romano, nn. 353 y 357](https://www.vatican.va/content/dam/wss/roman_curia/congregations/ccdds/documents/rc_con_ccdds_doc_20030317_ordinamento-messale_sp.html), distingue el calendario aplicable y las lecturas de las solemnidades. Si el impreso solo remite al Leccionario, resolver con la edición autorizada para Colombia y conservar la doble procedencia; si no se puede resolver inequívocamente, dejar pendiente.

## Verificación en el navegador integrado

La ruta pública [«T. Litúrgico»](https://web-ordo-colombiano.cec.org.co/liturgico) → tiempo → «Celebraciones» → fecha permite consultar más allá de la ventana de Inicio. El detalle muestra las citas entre las lecturas de cada celebración. Se llegó de diciembre de 2026 a marzo y junio de 2027, sin cambiar la fecha del equipo ni usar el panel.

| Fecha | Lo que mostró el Ordo digital | Qué debe conservar la tabla |
| --- | --- | --- |
| 24 dic. 2026 | Vigilia: `Mt 1,1-25` o `Mt 1,18-25`; medianoche: `Lc 2,1-14`. | Dos misas; formas larga y breve de la vigilia. Fecha tal como aparece en el Ordo digital. |
| 25 dic. 2026 | Aurora: `Lc 2,15-20`; día: `Jn 1,1-18` o `Jn 1,1-5.9-14`. | Dos misas; las dos formas del día. La abreviada conserva el salto entre versículos. |
| 26 mar. 2027 | Celebración de la Pasión del Señor: `Jn 18,1 - 19,42`. | Rito distinto de la misa y cita que atraviesa capítulos. |
| 6 y 8 jun. 2027 | `Mc 3,20-35` y `Mt 5,13-16` respectivamente. | Coinciden con el domingo y la feria impresos en las páginas 146 y 147. |

El [CSV de muestra](../examples/ordo_2027_tabla_anual.example.csv) conserva las nueve variantes y registros comprobados. Todos están `pendiente`: todavía no son un catálogo operativo. Para Navidad y el Triduo la fuente registrada es digital y no se asigna una página impresa por suposición.

**Inventario del año completo.** Las siete listas públicas del navegador integrado mostraron 370 entradas: Adviento 26, Navidad 19, primer Tiempo Ordinario 30, Cuaresma 44, Triduo 5, Pascua 51 y segundo Tiempo Ordinario 195. Al unirlas por fecha civil, el índice cubre los 364 días del 29 de noviembre de 2026 al 27 de noviembre de 2027 sin huecos. Se comprobó la cita en ferias alejadas: 14 de abril (`Jn 6,35-40`), 8 de junio (`Mt 5,13-16`) y 27 de noviembre (`Lc 21,34-36`). Por tanto, el índice no se limita a solemnidades ni a las siguientes fechas. No se abrieron los 370 detalles para certificar todas las citas.

**Límite del texto completo.** En esas tres ferias el detalle lejano muestra las referencias pero no el bloque de texto bíblico ni el acceso «Lecturas del día». En la ventana cercana del 11 al 13 de diciembre sí se recuperó el texto en la vista diaria. No se acreditó que el Ordo publique el texto de todo el año por anticipado ni un límite exacto de días; el alcance de las flechas no prueba el alcance de los datos. La ruta anual sirve para preparar citas por bloques y compararlas con el impreso, no para prometer la creación automática de fichas. Tampoco se verificó el acceso anual desde GitHub Actions.

## Cómo armar la tabla

**Cita y texto para la ventana operativa.** La alarma revisa los siete días siguientes, de D+1 a D+7 en `America/Bogota`. La tabla guarda la referencia para buscar fichas y no sustituye el texto. Si falta una ficha, la futura fase de creación debe obtener la sección «Evangelio» de «Lecturas del día» del Ordo o usar un texto litúrgico colombiano aprobado, con la misma cita completa y la variante que fijó el Ordo. El [plan de fuentes de texto](LECTURAS_OFICIALES_ALTERNAS.md#decisión-vigente-por-fase) separa el archivo de la CEC y el Leccionario del calendario de la alarma. No reconstruir el texto desde una Biblia genérica ni tomar el RSS de la CEC como fuente anticipada. Si no hay texto autorizado para esa cita exacta, no crear la ficha automáticamente.

**Regla acordada de cotejo.** Para la fecha y la celebración correctas, la cita adjunta al texto litúrgico tiene más peso que un resumen que enumera lecturas. Comparar las dos vistas del Ordo y la CEC cuando exista una publicación aplicable; guardar fuente, fecha, alcance y motivo de la decisión. Una entrada histórica de la CEC puede corroborar el rango, pero no acredita por sí sola una fecha futura ni reemplaza al Ordo. Cuando dos fuentes aplicables con texto discrepen, o la evidencia no permita identificar la variante, dejar `sin_verificar` y escalar a revisión editorial. No usar un rango como equivalente de otro.

**Guadalupe, 12 de diciembre de 2026: cita confirmada, no pendiente.** Se adopta `Lc 1,39-47`: la sección «Lecturas del día → Evangelio» del Ordo vigente muestra esa cita junto al texto, y coincide con el cotejo indicado por el responsable. El [artículo de la CEC que se pudo abrir](https://www.cec.org.co/index.php/node/15164) corrobora el rango y el texto, pero fue publicado en 2025 y no fija la fecha de 2026. Se conserva `Lc 1,39-48` como discrepancia del resumen de la Misa, no como alternativa ni como pendiente de cita. Confirmar la cita no acredita la existencia de la ficha.

| Fecha | Resumen de la Misa | Lecturas del día → Evangelio | Resultado |
| --- | --- | --- | --- |
| 11 dic. 2026 | `Mt 11,16-19` | `Mt 11,16-19` | Coinciden. |
| 12 dic. 2026 | `Lc 1,39-48` | `Lc 1,39-47` | Usar la cita adjunta al texto; conservar la discrepancia. |
| 13 dic. 2026 | `Jn 1,6-8.19-28` | `Jn 1,6-8.19-28` | Coinciden, incluidos los versículos discontinuos. |

El resumen se verificó en el navegador integrado y las tres secciones con texto se recuperaron con el extractor local, sin archivar contenido íntegro en el repositorio. La prueba cubre tres fechas, no acredita que no haya otras diferencias durante el año, ni vuelve a consultar el panel.

1. **Captura automática.** Leer las referencias del Ordo digital vigente por una vía autorizada. Si Actions no puede consultar la fuente, probar un productor autorizado que genere y entregue el archivo sin cargas humanas por corrida. El impreso y los ejemplos sirven para cotejar el formato y reglas editoriales, no como procedimiento semanal de transcripción. No publicar el libro ni los textos completos.
2. **Registro por fecha civil y variante.** El productor puede generar CSV UTF-8 o emitir directamente un JSON versionado para Actions. Guardar fecha, celebración, rango litúrgico, rito, variante de misa, forma, cita original, edición, fuente, página cuando corresponda, ámbito (Colombia o Neiva) y estado de verificación. Añadir la cita normalizada sin reemplazar la original. Registrar la referencia del Leccionario si hubo remisión y la procedencia de toda excepción editorial. No escoger la primera fila cuando hay varias.
3. **Validación y excepciones.** Aceptar automáticamente las referencias inequívocas de la fecha y edición correctas. Cotejar muestras al probar el extractor y resolver aparte las solemnidades o variantes que no queden claras; esto no exige una revisión de cada cita antes de ejecutar la alarma. Incorporar excepciones locales solo con respaldo verificable, sin sobrescribir la versión nacional. Una variante sin resolver no acredita una cita única.
4. **Validación técnica.** Comprobar cobertura de la ventana solicitada, fechas válidas, unicidad de la clave fecha + ámbito + celebración + rito + variante + forma, sintaxis íntegra de las citas y procedencia de cada fila aceptada. Registrar explícitamente los días sin misa y los ritos que sí incluyen Evangelio; no tratar ninguno como ficha faltante por defecto. Dejar como `sin_verificar` fechas fuera de vigencia, filas sin evidencia, alternativas no resueltas y discrepancias no resueltas. No extrapolar ciclos.
5. **Piloto en GitHub Actions.** Ejecutar un cruce de siete fechas móviles con citas adquiridas o entregadas automáticamente. No hace falta producir todo el año para validar la primera semana. Solo lectura del panel y sin correo. Probar también una fecha sin cobertura y una con más de una opción. No declarar ausencia cuando la cita esté sin verificar.
6. **Cambio de edición.** Detectar y validar automáticamente la vigencia de la nueva edición y probar una ventana que cruce el cambio de Adviento. Si la siguiente edición aún no está disponible por el canal autorizado, reportar las fechas afectadas sin reutilizar filas de un año anterior. Versionar las correcciones y excepciones editoriales con evidencia.

Para la fase 2, lo inmediato es probar la entrega automática a GitHub de siete citas consecutivas del Ordo vigente. No cargar un bloque a mano para dar por aprobada esa prueba. No se compró el libro, no se enviaron correos y no se activaron avisos.

## Canal de entrega para Actions

El [Departamento de Liturgia de la CEC](https://www.cec.org.co/sites/default/files/2023-02/Notas%20ACTUALIDAD%20LIT%C3%9ARGICA%20No.%2083_0.pdf#page=52) dirige el Ordo. Solicitar a `liturgia@cec.org.co` un canal HTTPS documentado para recibir citas anticipadas del Ordo vigente, o autorización para ejecutar y alojar un productor diocesano. Pedir solo fecha, ámbito, celebración, variante, edición, vigencia y referencia; no textos completos. El boletín de octubre de 2026 menciona una API de la plataforma, pero no documenta acceso para integraciones externas. No descubrir rutas internas ni resolver desafíos para usarla. No se ha enviado ninguna solicitud.

Actions consume `ordo.referencias.v1` cuando existe la variable de repositorio `ORDO_REFERENCIAS_URL`. Debe apuntar a una URL HTTPS aprobada en el dominio de la CEC o de la Diócesis, sin autenticación embebida, sin parámetros ni redirección. El productor puede ser la CEC o un servicio diocesano previamente autorizado; el informe guarda la procedencia del Ordo y marca el modo de adquisición. La variable es configuración única, no un argumento editorial por ejecución.

El JSON contiene `schema_version`, `generated_at` (ISO 8601 con zona) e `items`. Cada fila contiene `date`, `citation`, `scope` (`Colombia`), `edition` (p. ej. `Ordo 2027`), `valid_from`, `valid_to`, `celebration`, `variant` (`misa_unica` o `pasion_del_senor`), `extracted_at` (con zona), `source` (vista anual) y `detail` (vista de la fecha). Una extracción sin evidencia puede entregar `status: sin_verificar` y `reason`, sin simular una referencia. El consumidor rechaza un archivo de más de ocho días, una fila duplicada o fuera de vigencia, o una cita incompleta. Las demás fechas se conservan.

Cuando el titular autorice la extracción y el alojamiento, el productor diocesano puede generar este esquema de forma atómica con:

```bash
read -r -a fechas <<< "$(python3 scripts/alarma_operativa.py --dates)"
node scripts/alarma_ordo_calendario.mjs /ruta/autorizada/ordo-referencias.json --export "${fechas[@]}"
```

El comando no despliega servicios, no crea horarios ni configura GitHub. No usarlo como relevo para esquivar Cloudflare. Falta que la CEC o la Diócesis confirmen el origen autorizado y cómo alojar la salida. Hasta configurar y probar la URL real, una prueba local o con fixture no acredita la aceptación.

## Alternativas públicas automáticas

- [Recemos hoy](https://recemoshoy.com/fuentes) publica lecturas por fecha para Colombia y atribuye referencias y celebraciones al Ordo de la CEC. El adaptador solo lee páginas HTML públicas, no llama a su API ni conserva textos. Comprueba URL canónica, fecha civil, país, atribución y variante; coteja la cita del bloque Evangelio con las indicaciones de Misa. Una coincidencia permite cotejo provisional, no aceptación técnica ni declaratoria editorial de faltante. Del 13 al 19 de diciembre, seis referencias coincidieron con el Ordo consultado en local. El 16 mostró Lc 7,19-23 junto al texto y Lc 7,18b-23 en las indicaciones atribuidas al Ordo; este último rango coincidió con la consulta directa, pero el adaptador conserva el conflicto y no lo resuelve por defecto.
- [LiturCal](https://liturcal.org/es/week/2026-12-13/) ofrece referencias anticipadas, pero sigue el calendario de Estados Unidos. El [calendario de la Conferencia Episcopal Española](https://www.conferenciaepiscopal.es/wp-content/uploads/2026/11/Calendario%20Liturgico%202026-2027.pdf) usa Lc 7,19-23 para el 16. Son fuentes de contraste, no reemplazos para las variantes de Colombia.
- [Corazón de Paúl](https://www.corazondepaul.org/lectio/categoria/lecturas/lista/?tribe-bar-date=2026-12-14) publica un listado anticipado por fecha. Su [entrada del 16](https://www.corazondepaul.org/lectio/evangelio-del-miercoles-16-de-diciembre-de-2026-lc-718b-23/) coincide con Lc 7,18b-23, pero remite al Leccionario aprobado y no acredita por sí sola el Ordo colombiano vigente. Sirve como contraste; no se cuenta como una segunda fuente del Ordo.
- La [CEC publica el Evangelio diario](https://www.cec.org.co/index.php/categorias-articulos/evangelio-diario) y algunas lecturas dominicales por anticipado. No se comprobó que sus páginas o RSS cubran de forma estable los siete días futuros; no se activa como sustituto del calendario. Las citas históricas no se reutilizan por similitud de fecha o ciclo.
