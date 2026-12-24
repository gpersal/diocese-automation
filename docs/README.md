# Documentación

## Índice

- [Revisión privada y confirmación por fecha](runbook/REVISION_PRIVADA.md). Selección de variantes, acceso, pruebas y límites de la aprobación.

- [Ruta B: Cloudflare entrega el Ordo a GitHub](runbook/ENTREGA_ORDO_CLOUDFLARE.md). Permisos, validación, piloto con correo opcional y parada.
- [Caso de estudio: la alarma editorial de Dios Hoy](casos/ALARMA_EDITORIAL_CLOUDFLARE_GITHUB.md). Recorrido de las alternativas, pruebas y lecciones.
- [Fase 2 operativa: alarma editorial](fases/FASE_2_ALARMA_EDITORIAL.md), [límites de Cloudflare y criterio de parada](PLAN_ALARMA_EDITORIAL.md#límites-de-cloudflare-y-criterio-de-parada) y [guía de prueba](runbook/PILOTO_ALARMA_EDITORIAL.md). Los archivos numerados del diseño inicial se conservan como referencia.
- `docs/PLAN_AUTOMATIZACION.md`: plan maestro, alcance, arquitectura y preguntas abiertas.
- `docs/liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md`: especificación de tiempos litúrgicos, colores y reglas para el **“Título del día”**.
- `docs/liturgia/FUENTES_OFICIALES_VATICANO.md`: fuentes oficiales para resolver dudas de colores litúrgicos.
- `docs/fases/FASE_0_VIDEO.md`: lo que ya está en producción (video desde YouTube).
- `docs/fases/FASE_1_SANTOS.md`: especificación Fase 1 (santos).
- `docs/fases/FASE_2_EVANGELIO.md`: especificación Fase 2 (evangelio).
- `docs/fases/FASE_3_PUBLICACION.md`: fase 3: fichas e imágenes; incluye el plan histórico del armado.
- `docs/fuentes/ORDO_COLOMBIANO.md`: fuente Ordo Colombiano (campos y estrategia de consumo).
- `docs/fuentes/ACIPRENSA.md`: fuente ACI Prensa (santoral).
- `docs/fuentes/LECTURAS_OFICIALES_ALTERNAS.md`: fuentes alternas oficiales/confiables para texto completo de lecturas.
- `docs/runbook/OPERACION_DIARIA.md`: operación y control de calidad diario.
- `docs/runbook/TROUBLESHOOTING.md`: problemas frecuentes y diagnóstico.
- `docs/skills/SKILLS_RECOMENDADOS.md`: skills recomendados (skills.sh) para acelerar el desarrollo/mantenimiento.
- `docs/branding/IMAGENES_GENERACION.md`: especificación para generar imágenes requeridas por santos/evangelio.
- `scripts/ordo_lecturas_selenium.py`: PoC para extraer lecturas del Ordo desde la UI (requerido para el texto completo del evangelio).
- `scripts/cec_evangelio_scraper.py`: PoC para extraer evangelio (cita + texto completo) desde CEC (RSS + artículo).
