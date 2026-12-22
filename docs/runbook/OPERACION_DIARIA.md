# Runbook: Operación diaria (Dios Hoy)

## Objetivo

Describir la operación diaria recomendada (automatización + revisión humana) para minimizar errores visibles en la página de la Diócesis.

## Ejecuciones recomendadas

1. **Preparación de ventana futura (Fases 1-3)**
   - Decisión tomada: **diaria**.
   - Resultado: próximos días listos (título, color, evangelio, santo, autor, reflexión base).
   - Nota: por limitación del Ordo UI, el rango mínimo garantizado para texto completo vía Ordo es `hoy..hoy+3`.
     - Para rangos mayores, aplicar fuentes alternas con verificación de cita (ver `docs/fuentes/LECTURAS_OFICIALES_ALTERNAS.md`).

2. **Ejecución diaria del video (Fase 0)**
   - Frecuencia: varias veces al día (para tolerar retrasos en publicación del video).
   - Resultado: el día actual queda con el video embebido.

### Diagnóstico y recuperación de video

En Actions, abrir `diocesis-dios-hoy` y marcar `read_only` para comprobar sin
guardar. Fuera de main el workflow fuerza lectura. Usar el día de Bogotá y
el identificador exacto de la edición del canal, no el último video sin fecha.

- Si falla la navegación de acceso antes del formulario, no se ha guardado
  nada. Revisar conectividad del runner antes de rotar credenciales.
- Si ya existe un único reproductor correcto en el editor, no guardar.
  Si hay otros o varios, revisar manualmente. No borrar contenido ajeno.
- Cuando falta, guardar una sola vez en la reflexión del registro fechado.
  Reabrir y comparar identidad, texto y video. Si no se confirma, revisar
  en solo lectura antes de intervenir. No asumir que un timeout implica
  que el servidor no recibió la escritura.
- `panel_verificado` solo acredita persistencia. El resultado final requiere
  `video_publico=confirmado` en la fecha correcta de la página de Evangelio.
  Los reintentos de propagación solo leen la página pública. La comprobación
  no reproduce el video ni certifica disponibilidad regional de YouTube.

## Checklist de revisión humana (post-ejecución)

### Previos al día de publicación (ventana futura)
Para una muestra (o todos los días si se requiere):
- Título del día:
  - Semana en romano, tiempo correcto, nombres propios en Semana Santa/Octavas.
- Evangelio:
  - Coincide con Ordo (referencia y/o contenido).
- Santo:
  - Coincide con ACI Prensa (si aplica).
- Color:
  - Coincide con Ordo y con política en casos “Verde o Blanco”.
- Autor:
  - Es el Obispo y el texto está exactamente en el formato requerido.

### Durante el día de publicación (día actual)
- Verificar que el video se insertó correctamente:
  - Está dentro del editor de “Reflexión del día”.
  - Se visualiza en la página pública (si aplica).

## Qué hacer si falla una automatización

1. Revisar artifacts del workflow:
   - `logs/diocesis.log`
   - `debug-*.png` / `debug-*.html` (si existen)
2. Identificar fase donde falló (buscar `fase=` en logs).
3. Acción correctiva:
   - Si fue un selector roto: ajustar selectores y reintentar.
   - Si fue timeout: aumentar timeout o retries.
   - Si fue CAPTCHA: ejecutar manual o reducir frecuencia.
