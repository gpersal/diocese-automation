Feature: Extractor Playwright de indice de panel
  Como operador de Dios Hoy
  Quiero leer IDs existentes del panel
  Para resolver dependencias antes de escribir

  Scenario: Extraer indice desde fixtures
    Given un fixture HTML de evangelios
    And un fixture HTML de santos
    When ejecuto el extractor en modo fixture
    Then la salida tiene schema_version "panel.index.v1"
    And contiene evangelios con admin_id y reference
    And contiene santos con admin_id y name

  Scenario: Faltan credenciales en modo panel
    Given no existe DIOCESIS_USERNAME
    When ejecuto el extractor contra el panel real
    Then el script falla antes de abrir navegador

  Scenario: Salida compatible con resolver
    Given un plan Fase 3 con gospel_reference
    And un panel.index.v1 generado por el extractor
    When ejecuto el resolver de IDs
    Then puede asignar gospel_admin_id por referencia
