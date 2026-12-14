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

  Scenario: El productor web inicia la revisión desde el equipo del operador
    Given una copia actualizada del PR y una consulta pública permitida al Ordo
    When se lanza solo_resumen sin indicar fechas ni subir archivos
    Then el productor envía solo referencias y metadatos de la semana a Actions
    And el runner valida la misma revisión, la antigüedad y el día en Bogotá
    And el navegador del Ordo no recibe secretos del panel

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
