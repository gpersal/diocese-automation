# Generación de imágenes (Santo del día / Evangelio del día)

La fase 2 reutiliza las imágenes de las fichas de **Santo del día** y **Evangelio del día**.
Un logo antiguo no convierte la ficha en faltante ni impide proponerla para revisión.
Las especificaciones de generación se aplican a las imágenes nuevas de la fase 3.

## Auditoría futura del logo

**Pendiente, independiente de la alarma.** El objetivo es preparar una lista privada
de imágenes por actualizar en ambos catálogos, no sustituirlas automáticamente.

**Revisión técnica del 21/12/2026.** Hay dos PNG locales de 1509 x 1600
(original y derivado transparente), no dos generaciones del logo. Confirmar
que representan el vigente y registrar permisos antes de distribuirlos. La
miniatura JPEG de detalle mide como máximo 320 x 200. Comparar en el navegador
de GitHub sobre la foto ya cargada antes de reducirla, no sobre la cabecera.
Usar varias escalas y una máscara de transparencia. Calibrar con ejemplos
etiquetados de ambos catálogos y medir falsos positivos y negativos en imágenes
distintas a las de calibración. No confundir escudo histórico con ausencia
sin una referencia histórica. Solo mostrar una advertencia privada; no
añadir consultas al Ordo ni bloquear el armado.

1. Obtener el escudo vigente aprobado por la Diócesis y ejemplos de versiones anteriores.
   Probar con imágenes conocidas con y sin escudo, a distintos tamaños, posiciones y niveles
   de compresión. Incluir recortes y fondos que dificulten el reconocimiento.
2. Comparar cada imagen con esas referencias. Registrar «vigente», «anterior» o
   «no detectado». Si no se pudo leer la imagen o la coincidencia es dudosa, usar
   «sin verificar». No detectar el logo no demuestra que esté ausente.
3. Reutilizar el resultado por huella de la imagen y versión de las referencias.
   Volver a evaluar si cambia cualquiera de ellas. Mostrar las fichas afectadas para
   revisión humana, sin modificar el panel.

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

