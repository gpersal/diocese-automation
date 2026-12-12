Feature: Fase 1 - Santos del dia
  Como operador de Dios Hoy
  Quiero consolidar santos por fecha desde ACI Prensa
  Para preparar candidatos auditables antes de escribir en el panel

  Scenario: Listado mensual con varios santos en una fecha
    Given ACI lista dos santos para "1 junio"
    When construyo el artifact de Fase 1
    Then el item de la fecha contiene dos candidatos
    And el estado es "ready"

  Scenario: Seleccion deterministica
    Given una fecha con varios santos candidatos
    When construyo el artifact de Fase 1 dos veces
    Then el santo seleccionado es el mismo en ambas ejecuciones

  Scenario: Seleccion prefiere detalle usable
    Given una fecha con un candidato sin detalle y otro con content_text
    When construyo el artifact de Fase 1
    Then el santo seleccionado conserva content_text
    And el item queda ready

  Scenario: Fecha sin santos en ACI
    Given ACI no lista santos para una fecha solicitada
    When construyo el artifact de Fase 1
    Then el item queda "optional_missing"
    And el orquestador no debe bloquear por esa ausencia

  Scenario: Detalle del santo disponible
    Given el detalle de ACI contiene titulo, imagen y contenido
    When construyo el artifact de Fase 1 con detalles
    Then el candidato contiene content_text
    And conserva source_url
    And conserva image_url
