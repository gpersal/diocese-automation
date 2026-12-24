# Fase 3: fichas e imágenes

El día y sus asociaciones pertenecen a la fase 2. La fase 3 prepara fichas inexistentes y nuevas imágenes de Evangelios y santos, incluidas sustituciones sobre fichas compartidas. No publica el día ni cambia sus asociaciones.

## Diseño por capas

Usar los diseños publicados como referencia, sin depender de Canva. Para crear o corregir, conservar el original por capas y exportar una copia estática. Prever APNG adicional; la animación sutil se evaluará después. Ver [especificación de capas y aceptación](../specs/revision_anticipada_dios_hoy.spec.md#fase-3-originales-editables-por-capas).

Pascua: sin plantilla aprobada. Las páginas 24, 25 y 28 de Canva quedan excluidas por espaciado y borde, independientemente de su nombre o escudo. Consultar el [mapa de plantillas](../specs/revision_anticipada_dios_hoy.spec.md#mapa-de-canva-verificado-evangelio-y-santo-1200--700).

## Plazos acordados para fichas faltantes

Días calendario desde la fecha de la bandeja en Bogotá. En días libres, distinguir falta comprobada de consulta incompleta. Si el faltante se descubre tarde se aplica directamente el tramo correspondiente.

- 7 o 6 días: notificar el faltante.
- 5 o 4 días: presentar propuesta para revisión.
- 3 días o menos dentro de la semana futura: mantener la propuesta y destacar «Decisión obligatoria». La falta de respuesta nunca autoriza publicar.

El modelo local prepara datos para un borrador, todavía sin interfaz conectada. Pendientes el diseño visual, la aprobación específica y el alta o cambio de imagen. Para nuevas fichas mostrar borrador completo; en las existentes comparar la imagen anterior con la propuesta y advertir si se comparte. Conservar plantilla, escudo oficial sin regenerar, cita literal y frase. Los formularios piden menos de 2 MB y el de santos 1200 × 700. No confundir aprobar una ficha con publicar un día.

## Propuestas corregibles desde el inicio

El prototipo aislado en `cloudflare/revision/fase3/propuestas.mjs` no se importa desde el Worker. Se prueba con `node --test cloudflare/revision/fase3/propuestas.test.mjs`.

1. Confirmar la ausencia; distinguir un fallo de lectura. Conservar la cita literal y su sufijo o el nombre de santo. Si cambia la identidad, repetir la búsqueda y preparar otro borrador.
2. Preparar texto completo, fuente, frase e imagen de una ficha nueva. Para sustituir una imagen, proteger la ficha original y advertir que afecta a otras fechas.
3. Mostrar la propuesta y permitir corregirla. Toda edición invalida la imagen y la aprobación anteriores; sustituir la vista previa también exige una nueva confirmación.
4. Releer antes de aprobar. Si aparece la ficha o cambia la versión del catálogo, detenerse. La aprobación no es un envío. Repetir el cotejo justo antes de escribir y releer después.

El modelo valida metadatos simulados; faltan el render con plantilla oficial, la comprobación del archivo real, persistencia con control de versiones en servidor, interfaz, autorización del editor, conexión al catálogo y guardado verificado. Ninguna propuesta activa una escritura.

## Anexo histórico: armado de días (hoy fase 2)

La numeración y ventana de 15 días del plan original de abajo están superadas. Para operación actual consultar la [guía de revisión](../runbook/REVISION_PRIVADA.md).

## Objetivo

Automatizar la creación (o actualización) de entradas del módulo **“Dios Hoy”** para una ventana de fechas (p.ej. próximos 15 días), llenando el formulario del panel con la información estandarizada:

- Título del día (según liturgia)
- Fecha
- Evangelio del día (selección)
- Santo del día (selección opcional)
- Color del día
- Autor (Obispo)
- Reflexión del día (texto base con marcador para el video)

## Entradas

- `start_date`: fecha base (por defecto: hoy en `America/Bogota`).
- `days_ahead`: ventana (por defecto: 15).
- `author_name`: texto exacto del autor (configurable).
- Mapeos creados por fases previas:
  - `date -> evangelio_id_panel` (Fase 2)
  - `date -> santo_id_panel` (Fase 1, opcional)
- `dry_run`

## Fuente de verdad

- Ordo Colombiano: tiempo litúrgico, color y construcción del “Título del día”.
- Panel de la Diócesis: formulario de “Agregar día” en “Dios Hoy”.

Reglas litúrgicas: `docs/liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md`.

## URL del módulo (confirmado)

- `https://admin.diocesisdeneiva.org/espiritualidad/dios-hoy`

## Salida esperada

- En el panel:
  - Día creado para la fecha si no existe.
  - Día actualizado si existe (según política de “reparación”).

## Idempotencia (no duplicar)

Claves recomendadas (pendiente confirmar con UI):
- Por **fecha** del “día” (ideal).
- O por `title + fecha` (fallback).

Política recomendada:
- Si el día ya existe:
  - Verificar si están completos `evangelio`, `color`, `autor`.
  - Completar faltantes sin borrar contenido manual (especialmente la reflexión).

## Pasos detallados (flujo UI)

1. Login al panel con credenciales (GitHub Secrets).
2. Navegar a `Dios Hoy`.
3. Seleccionar el día en el calendario (por fecha objetivo, no solo “hoy”).
4. Determinar si el día ya existe:
   - Si la celda del calendario está en blanco: probablemente no existe.
   - Si la celda está en un color diferente a blanco (p.ej. azul o rojo): probablemente existe.
   - Confirmación al hacer click:
     - Si existe: el modal muestra el “Título del día” y botones `Editar día` y `Evangelio y santo`.
     - Si no existe: el modal muestra `Día sin registros` y botón `Agregar día`.
5. Clic en **`Agregar día`** (si no existe) o **`Editar día`** (si existe).
5. Completar formulario:

### 5.1. Campos del formulario

#### Título del día (Requerido)
- Formato y reglas: `docs/liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md`.
- Notas clave:
  - La **semana** en números romanos.
  - En tiempo ordinario: siempre `del tiempo ordinario` (sin I/II).
  - En Semana Santa: títulos por **día** (Domingo de Ramos, Lunes Santo, etc.).
  - En Octava de Pascua: `… de la Octava de Pascua`.

#### Fecha (Requerido)
- Debe coincidir con la fecha seleccionada en el calendario.

#### Evangelio del día (Requerido)
- Debe seleccionarse el evangelio correcto.
- Fuente para determinar cuál corresponde:
  - Ordo Colombiano (referencia bíblica).
- Dependencia:
  - Idealmente ya existe el evangelio (Fase 2). Si no existe, definir comportamiento:
    - Error (bloquea publicación) o
    - Crear en caliente (acopla Fase 2 dentro de Fase 3).

#### Santo del día (Opcional)
- Seleccionar según ACI Prensa (Fase 1).
- Si no existe en el panel: puede dejarse en blanco (según tu proceso actual).
- Si existen varios santos del día (Fase 1 crea varios):
  - Seleccionar **uno** usando selección “aleatoria determinística” por fecha para mantener idempotencia.
  - Recomendación: ordenar por `aci_id` ascendente y elegir `index = hash(YYYY-MM-DD) % n`.

#### Color del día
- Derivar del Ordo Colombiano.
- Valores exactos del select (confirmado):
  - `Verde`, `Morado`, `Rojo`, `Rosado`, `Negro`, `Azul`, `Blanco`.
- Nota del portal (confirmado):
  - Si no se selecciona un color, el portal usa el color por defecto del tiempo/celebración y puede sobrescribirlo por fiestas/memorias/martirios, etc.
- Política recomendada:
  - Si el Ordo indica 1 color: seleccionar ese color.
  - Si el Ordo indica alternativas (p.ej. “Verde o Blanco”): dejar sin seleccionar o aplicar criterio editorial definido.

#### Autor (Requerido)
- Obispo actual en formato:
  - `Monseñor [NOMBRE_COMPLETO]`
- Recomendación: variable `DIOCESIS_AUTHOR_NAME` para evitar cambios de código cuando cambie el obispo.

#### Reflexión del día (Requerido)
- Insertar el texto base: `Reflexión del día:`
- Importante:
  - Existe un workflow (Fase 0) que inserta el video de YouTube **después** de este marcador.
  - No cambiar el marcador sin actualizar Fase 0.

6. Guardar/Publicar.
7. Validar que el registro quedó creado:
  - Se ve en el listado del día.
  - Los selects quedaron con los valores correctos.

## Validaciones post-ejecución (automáticas y humanas)

### Automáticas (recomendadas)
- Releer el día creado y validar:
  - `title` no vacío y coincide con patrón esperado.
  - `color` coincide con Ordo.
  - `author` coincide con config.
  - `reflexion` contiene el marcador.

### Revisión humana (checklist)
Ver `docs/runbook/OPERACION_DIARIA.md`.

## Errores esperados y mitigación

- El calendario del panel no permite seleccionar fechas futuras:
  - Bloqueante: requiere cambio de estrategia (navegación por URL o paginación).
- Selects con valores dinámicos:
  - Mitigación: seleccionar por texto visible + normalización.
- Contenido WYSIWYG cambia:
  - Mitigación: insertar como HTML mínimo y validar.

## Criterios de aceptación

- Dado un rango de 15 días, el sistema:
  - Crea/actualiza cada día sin duplicar.
  - Asigna evangelio (requerido) y color correctamente.
  - Deja el marcador `Reflexión del día:` en el editor.

## Preguntas abiertas (bloqueantes)

1. ¿Qué pasa si el evangelio no existe aún? ¿Se permite publicar sin evangelio? (parece que no)
2. ¿Hay un estado “borrador” o todo queda visible al guardar?
