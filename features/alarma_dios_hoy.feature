Feature: Revision editorial anticipada

  Scenario: El panel contiene los registros esperados
    Given el Ordo y ACI aportan las identidades de la fecha
    And el catalogo tiene un evangelio con la cita exacta y cada santo esperado
    When se genera el reporte
    Then los registros figuran como encontrados

  Scenario: El catalogo solo se pudo leer parcialmente
    Given la lectura no acredita cobertura completa del listado
    When la identidad esperada no aparece
    Then el registro figura sin verificar

  Scenario: Dos fichas coinciden con el santo esperado
    Given dos IDs tienen el mismo nombre normalizado
    When se genera el reporte
    Then el santo figura ambiguo y los IDs aparecen como posibles duplicados

  Scenario: La ejecucion se repite despues del envio
    Given el correo ya fue aceptado y existe su comprobante
    When se repite la misma etapa de seguimiento
    Then no se reenvia el mismo aviso

  Scenario: Piloto operativo sin insumos manuales
    Given la corrida solo_resumen obtiene las citas del calendario anual del Ordo vigente
    When el reloj local está en Bogotá y comienza una nueva corrida
    Then el informe incluye de mañana a D+7 aunque una fuente o un mes no responda
    And una variante sin resolver conserva el estado sin_verificar de su fecha
    And una ficha encontrada solo se declara lista para armar si se comprueba que no está asignada
    And el aviso simulado distingue faltantes confirmados, días listos y fallos técnicos

  Scenario: Una sola ejecución remota sin equipo personal
    Given un disparo en Actions sin fechas, citas, sesión ni archivos del operador
    When Browser Run consulta el calendario del Ordo para la semana calculada en Bogotá
    Then se validan las siete fechas y la vigencia dentro de esa ejecución
    And el navegador del Ordo no recibe secretos del panel ni se reintenta un desafío

  Scenario: Una feria privilegiada no señala número de semana
    Given un domingo acreditado en la misma edición y una serie continua del mismo tiempo
    When se prepara el título del portal
    Then se registra la fecha y encabezado del domingo sin heredar sus colores
    And sin evidencia suficiente se conserva la cita pero se bloquea el armado

  Scenario: Una coincidencia con cobertura incompleta no demuestra un duplicado
    Given una ficha coincide con la cita y otra del mismo evangelista no tiene cita legible
    When se genera el reporte
    Then el evangelio figura presente_sin_unicidad y no se elige automáticamente

  Scenario: La búsqueda por pasaje conserva las citas literales
    Given dos fichas con las citas "Lucas 1,5-25" y "Lucas 1, 5-25"
    When el Ordo indica "Lc 1,5-25"
    Then se muestran ambas fichas con su espaciado original en la revisión privada
    And no se declara un duplicado ni se propone una ficha nueva

  Scenario: La ilustración de la Anunciación depende del tiempo litúrgico
    Given las fichas "Lucas 1, 26-38 - Adviento" y "Lucas 1, 26-38 - Cuaresma"
    When el Ordo indica "Lc 1,26-38" para el IV domingo de Adviento
    Then se propone "Lucas 1, 26-38 - Adviento" conservando los espacios y el sufijo
    And se conserva la de Cuaresma sin modificarla

  Scenario: Ambos tramos del tiempo ordinario comparten el mismo sufijo
    Given las fichas "Mateo 5, 17-19 - Tiempo Ordinario" y "Mateo 5, 17-19 - Cuaresma"
    When el Ordo indica "Mt 5,17-19" en el I o el II Tiempo Ordinario
    Then se propone "Mateo 5, 17-19 - Tiempo Ordinario" sin crear ni modificar el día

  Scenario: No se conoce la relación entre la ficha y su ilustración
    Given varias fichas del mismo pasaje sin identificar la variante de la fecha
    When se prepara la vista previa
    Then se muestran las opciones y sus imágenes sin seleccionar la primera por defecto
    And no se permite confirmar hasta identificar la ficha correcta

  Scenario: El logo anterior no impide revisar el día
    Given dos fichas verificadas cuyas imágenes llevan un logo anterior
    When se presenta la propuesta de creación
    Then se muestran las imágenes disponibles sin exigir su sustitución
    And sigue siendo necesaria la confirmación de la persona responsable

  Scenario: La revisión no autoriza la creación del día
    Given ambas fichas verificadas, los campos completos y el día ausente
    When se prepara la revisión
    Then se muestra qué existe y qué se guardaría en cada campo
    And ni el silencio ni abrir el correo ni rechazar la propuesta permiten guardar

  Scenario: La autorización es para una fecha y una propuesta concretas
    Given una persona autorizada confirma la propuesta de una fecha
    When cambia una ficha o un campo antes del guardado
    Then se requiere una nueva revisión y confirmación sin guardar los cambios
    And la aprobación anterior no permite crear otro día

  Scenario: El día aparece entre la confirmación y el guardado
    Given una propuesta confirmada para un día ausente
    When la relectura detecta que ya existe el día
    Then se informa el estado actual sin duplicarlo ni sobrescribir la reflexión o el video

  Scenario: Solo se notifica el armado que se pudo releer
    Given dos fichas exactas, campos completos y un día ausente confirmado
    And la persona responsable aprobó esa fecha y la propuesta sigue vigente
    When el panel simulado guarda el día y se compara cada campo y asociación
    Then el aviso simulado incluye solo los valores releídos de cada alta confirmada
    And un guardado incierto se informa por separado sin duplicarlo ni sobrescribir
    And no se puede reutilizar la misma aprobación para volver a guardar

  Scenario: La fuente principal no está disponible
    Given un desafío de acceso al Ordo y un santoral de ACI disponible
    When se comparan las asignaciones
    Then la consulta al Ordo se detiene sin cambiar de origen
    And la comparación de ACI es provisional y no se anuncia como discrepancia

  Scenario: Varios santos y un solo campo para la fecha
    Given una feria sin santo indicado en el Ordo y dos candidatos de ACI
    And hay una ficha única del evangelio y de uno de los santos y falta la otra
    When se comprueba que todavía no existe el día
    Then se informa listo_para_armar sin armar el día
    And la ficha alternativa se informa por separado

  Scenario: La sesión de lectura no se pudo iniciar
    Given que la semana ya se recibió y el formulario del panel no responde
    When se agotan los tres GET permitidos contando la comprobación sin credenciales
    Then se informa la etapa y el número de intentos para catálogo y asignaciones
    And se conservan las siete citas sin anunciar ausencias de fichas ni días listos

  Scenario: Falla una etapa del panel tras la autenticación
    Given una única sesión temporal del panel en modo de solo lectura
    When una etapa termina antes de completar la semana
    Then se conservan los resultados ya comprobados y se intenta la otra lectura independiente
    And no se vuelve a enviar el formulario de acceso
