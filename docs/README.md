# Documentación

## Índice

- **Fase 1:** [video en producción](fases/FASE_0_VIDEO.md), sin cambios.
- **Fase 2:** [alarma y armado](fases/FASE_2_ALARMA_EDITORIAL.md), [ejecución en Cloudflare](runbook/ALARMA_CLOUDFLARE.md) y [evidencia](TODO.md). El piloto solo lee.
- **Fase 3:** creación de [santos](fases/FASE_1_SANTOS.md) y [evangelios](fases/FASE_2_EVANGELIO.md) faltantes. La numeración de archivos antiguos no marca el orden operativo.

### Referencias y componentes históricos

- `docs/PLAN_AUTOMATIZACION.md`: plan maestro, alcance, arquitectura y preguntas abiertas.
- `docs/liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md`: especificación de tiempos litúrgicos, colores y reglas para el **“Título del día”**.
- `docs/liturgia/FUENTES_OFICIALES_VATICANO.md`: fuentes oficiales para resolver dudas de colores litúrgicos.
- `docs/fases/FASE_0_VIDEO.md`: lo que ya está en producción (video desde YouTube).
- `docs/fases/FASE_1_SANTOS.md`: especificación Fase 1 (santos).
- `docs/fases/FASE_2_EVANGELIO.md`: especificación Fase 2 (evangelio).
- `docs/fases/FASE_3_PUBLICACION.md`: especificación Fase 3 (publicación Dios Hoy).
- `docs/fuentes/ORDO_COLOMBIANO.md`: fuente Ordo Colombiano (campos y estrategia de consumo).
- `docs/fuentes/ACIPRENSA.md`: fuente ACI Prensa (santoral).
- `docs/fuentes/LECTURAS_OFICIALES_ALTERNAS.md`: fuentes alternas oficiales/confiables para texto completo de lecturas.
- `docs/runbook/OPERACION_DIARIA.md`: operación y control de calidad diario.
- `docs/runbook/TROUBLESHOOTING.md`: problemas frecuentes y diagnóstico.
- `docs/skills/SKILLS_RECOMENDADOS.md`: skills recomendados (skills.sh) para acelerar el desarrollo/mantenimiento.
- `docs/branding/IMAGENES_GENERACION.md`: especificación para generar imágenes requeridas por santos/evangelio.
- `scripts/ordo_lecturas_selenium.py`: PoC para extraer lecturas del Ordo desde la UI (requerido para el texto completo del evangelio).
- `scripts/cec_evangelio_scraper.py`: PoC para extraer evangelio (cita + texto completo) desde CEC (RSS + artículo).
