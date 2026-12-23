# Troubleshooting: Dios Hoy Automation

## Guardar: clic interceptado (23 de diciembre de 2026)

Las ejecuciones #880 a #883 en a147441 llegaron a `guardar_una_vez` y fallaron
con `ElementClickInterceptedException` en y=1215 o 1225 (ventana 1400x900).
La lectura ya estaba publicada, pero no el video. El cambio b36bab5 del
22 de diciembre sustituyó el centrado previo por un clic directo al introducir
la verificación del guardado único.

Reproducción local en Chrome 159: situar el centro de un botón en y=1225
con espacio debajo y aplicar `body,html{scroll-behavior:smooth}`, regla presente
en el CSS del panel. El clic directo falla en y=1225; sin esa regla funciona.
Es la causa más probable, no una captura del DOM al fallar en producción.

En `preparar_guardado`, el script centra el botón sin animación y espera hasta
5 segundos a que esté visible, habilitado y reciba el clic en su centro.
Después revalida contenido, fecha y formulario. Solo hace un clic nativo.
Si falla la preparación, revisar superposiciones, diálogos y estado del botón.
Si falla después del clic, comprobar el editor del día y la página pública
antes de reintentar. No forzar el envío con JavaScript.

## Login falla / Timeout en login

Síntomas:
- Error “No se pudo iniciar sesión…”

Posibles causas:
- CAPTCHA / reCAPTCHA.
- Cambió el formulario o IDs (`email`, `password`).
- Latencia del panel.

Acciones:
- Revisar artifacts `debug-login_timeout-*.png/html`.
- Confirmar manualmente si aparece CAPTCHA.
- Ajustar `DIOCESIS_LOGIN_TIMEOUT` y `DIOCESIS_PAGE_LOAD_TIMEOUT`.

## No se abre “Evangelio y santo”

Síntomas:
- Se cae en `/espiritualidad/evangelios` (listado global) en vez de la vista del día.

Acciones:
- Revisar logs `pagina_incorrecta_evangelios_listado`.
- Revisar artifacts del label `open_evangelio_santo`.
- Ajustar heurísticas de `infer_evangelio_url()` si cambió el DOM.

## No encuentra editor WYSIWYG

Síntomas:
- Timeout esperando `div[contenteditable='true']`.

Acciones:
- Revisar si el botón “Editar reflexión” cambió.
- Aumentar `EVANGELIO_TIMEOUT`.
- Guardar artifacts antes y después de click.

## Video no se inserta / se duplica

Síntomas:
- No aparece iframe o aparecen varios.

Acciones:
- Revisar si el editor cambió la clase del iframe (`iframe.ql-video`).
- Revisar el selector `DIOCESIS_VIDEO_URL_SELECTOR`.
- Verificar `DIOCESIS_VIDEO_TITLE_REQUIRE/FORBID/REGEX` (selección de video).

## Cambios del panel (UI/DOM)

Acción recomendada:
- Evitar selectores por posición.
- Preferir:
  - texto visible exacto (cuando es estable)
  - atributos `href` con subrutas
  - roles (`role=dialog`) y ancestros de formularios

