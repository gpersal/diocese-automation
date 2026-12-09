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
