# Generación de imágenes (Santo del día / Evangelio del día)

La fase 2 reutiliza las imágenes de las fichas de **Santo del día** y **Evangelio del día**.
Un logo antiguo no convierte la ficha en faltante ni impide proponerla para revisión.
Las especificaciones de generación se aplican a las imágenes nuevas de la fase 3.

## Auditoría futura del logo

**Decisión editorial del 21/12/2026: revisión visual, sin detector automático.**
El editor confirmó como única referencia vigente el escudo de la Diócesis de
Neiva entregado ese día. Los archivos locales original y transparente son dos
presentaciones de la misma marca. Se admiten diferencias leves de tamaño,
resolución y ubicación (dos posiciones habituales en santos y otras dos en
evangelios). No considerar vigente otra versión del escudo.

Revisar la miniatura y, si no se distingue, abrir «Ver ficha en el panel».
No bloquear el armado por una imagen antigua, no inferir ausencia si la foto
no carga, ni solicitar consultas adicionales para clasificarla. La confirmación
de la referencia visual no constituye permiso para publicar los PNG originales.

El logo no valida la identidad del santo, el pasaje ni la ilustración que corresponde
al tiempo litúrgico. Ver las [reglas de variantes](../specs/revision_anticipada_dios_hoy.spec.md#citas-y-variantes-editoriales).

## 1) Especificación (confirmada)

### Formato
- Tamaño: **1200 x 700**
- Tipo: **PNG o JPG**
- Peso recomendado: **< 600 KB**

### Contenido requerido (Santo del día)
- Escena representativa del santo.
- Espacio para una frase corta.
- Texto: `Santo del día`.
- Logo: escudo de la Diócesis de Neiva.
- Fecha.
- Nombre del santo.

### Contenido requerido (Evangelio del día)
- Escena representativa del evangelio.
- Espacio para frase corta (título).
- Texto: `Evangelio del día`.
- Cita bíblica completa con nombre del libro abreviado.
- Logo: escudo de la Diócesis de Neiva.

## 2) Dependencias (assets)

Requerido:
- `assets/branding/escudo-diocesis-neiva.png` (ideal: PNG con transparencia).

## 3) Recomendación técnica (para la automatización)

Para evitar generar imágenes “desde cero” cada vez:

- Mantener 2 plantillas base (fondos) en `assets/branding/templates/`:
  - `santo_base.png`
  - `evangelio_base.png`
- Renderizar overlays de texto (fecha, nombre, cita) con una fuente definida.
- Para “escena”:
  - Opción A (más simple): usar una imagen ilustrativa por santo/evangelio (requiere fuente/licencia).
  - Opción B: generar imagen por IA (solo si se define proveedor, costos y licencias) y luego componer overlays.

Nota: antes de implementar generación automática por IA, hay que definir política de derechos de autor y estilo.

## 4) Validación automática (recomendado)

En CI (o local) validar:
- Dimensiones exactas 1200x700.
- Formato permitido.
- Tamaño de archivo (bytes) por debajo del umbral.

