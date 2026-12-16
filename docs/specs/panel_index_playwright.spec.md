# Spec SDD: Extractor Playwright Panel Index

## Objetivo

Generar `panel.index.v1` leyendo el panel de administracion en modo solo lectura.

Este corte:

- inicia sesion cuando se ejecuta contra el panel real,
- navega a listados de evangelios y santos,
- extrae IDs, titulos, citas y nombres,
- no crea, no edita, no guarda y no elimina registros.

## Entradas

| Entrada | Tipo | Requerida | Descripcion |
| --- | --- | --- | --- |
| `DIOCESIS_USERNAME` | env | Si en modo panel | Usuario del panel. |
| `DIOCESIS_PASSWORD` | env | Si en modo panel | Password del panel. |
| `fixture_evangelios_html` | archivo HTML | No | Fixture para pruebas sin credenciales. |
| `fixture_santos_html` | archivo HTML | No | Fixture para pruebas sin credenciales. |
| `max_items` | entero | No | Limite por listado. |
| `out` | archivo JSON | No | Salida. Default stdout. |

## Salida

Archivo JSON con `schema_version: "panel.index.v1"`.

Ruta recomendada:

`output/panel/index.json`

## Reglas

- En modo fixture no se abre sesion ni se toca red.
- En modo panel, si faltan credenciales, el script falla antes de abrir navegador.
- Solo se leen listados:
  - `https://admin.diocesisdeneiva.org/espiritualidad/evangelios`
  - `https://admin.diocesisdeneiva.org/espiritualidad/santos`
- Los IDs se derivan de URLs de edicion/detalle cuando existan.
- La alarma busca por pasaje y conserva la cita literal con sus espacios para seleccionar [variantes editoriales](revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales). El lector marca `reference_literal` solo si un nodo visible contiene la cita completa. Una cita reconstruida no acredita el espaciado. Con la revisión privada habilitada se puede incluir una miniatura de la imagen ya cargada. No se exportan el ID ni la URL de la ficha.
- El lector real agrega `coverage` por listado. Se considera completo cuando los IDs leidos coinciden con el total visible, o al agotar una secuencia estable de controles numerados consecutivos desde 1 sin repetir IDs entre paginas. Despues de cada clic, el lector exige la URL anunciada por el enlace cuando existe, fichas nuevas, ausencia de un indicador visible de carga y una vista estable antes de contar las fichas. Si cambia el paginador, una pagina no avanza, se alcanza el limite o no existe evidencia de cierre, conservar solo los resultados observados y no confirmar ausencias.
- `--no-debug` desactiva capturas y HTML de fallos. La alarma usa esta opcion porque el repositorio es publico.

## Criterios de aceptacion

- Con fixtures, genera `panel.index.v1` sin credenciales.
- Extrae `evangelios[].admin_id`, `title`, `reference`, `according_to`.
- Extrae `santos[].admin_id`, `name`.
- En modo panel, no hace clicks en botones de crear/guardar/eliminar.
- La salida puede alimentar `scripts/panel_id_resolver.py`.
