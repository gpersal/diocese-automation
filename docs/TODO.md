# TODO (Dinámico) – Diocese Automation

Este archivo se actualiza a medida que avanzamos. Mantiene el estado real del trabajo.

## 2026-12-11: fase 2 operativa, alarma editorial

- [x] Recibir el encargo de Planeación. El PR #1 implementa la alarma, no el video ni la creación de fichas o días.
- [x] Sustituir el piloto de tres días e input manual por siete fechas móviles en Bogotá, adquisición directa del Ordo y catálogo y asignaciones separados. La corrida no envía correos, no escribe ni tiene horario.
- [x] Verificar el lector automático en local para el 12 al 18 de diciembre: el Ordo aportó siete citas (incluida la regla de Guadalupe) y ACI aportó 12 candidatos. Esta prueba no acredita el acceso desde GitHub.
- [x] La [CI inicial en Linux](https://github.com/gpersal/diocese-automation/actions/runs/48903853199) pasó 100 pruebas de Python y 6 de Node. El aviso se probó con transporte simulado, incluso sin pendientes y con fallos parciales.
- [ ] Aceptación técnica: acreditar siete citas automáticas y lectura real de catálogo y asignaciones en GitHub Actions, en modo solo resumen. Mantener el PR en borrador mientras falte esa evidencia.
- [x] Ejecutar el [piloto real en GitHub Actions](https://github.com/gpersal/diocese-automation/actions/runs/48903876228) en `solo_resumen`, calculando el 12–18 de diciembre en Bogotá. El informe preservó las siete fechas. ACI verificó las siete (12 candidatos); el Ordo quedó 0/7 por desafío de Cloudflare antes de abrir las fechas, en un intento y sin eludirlo. Ambos secrets permitieron la lectura del panel: 453 evangelios observados con identidades no reconciliadas y 400 santos con cobertura de inventario verificada. No se declararon fichas faltantes ni días listos.

| Fecha (diciembre de 2026) | Ordo en Actions | Candidatos ACI | Día y asignaciones en el panel |
| --- | --- | --- | --- |
| 12 | Sin verificar | 1 | Sin verificar |
| 13 | Sin verificar | 1 | Sin verificar |
| 14 | Sin verificar | 2 | Sin verificar |
| 15 | Sin verificar | 1 | Registro del día ausente |
| 16 | Sin verificar | 2 | Registro del día ausente |
| 17 | Sin verificar | 2 | Registro del día ausente |
| 18 | Sin verificar | 3 | Registro del día ausente |

La ausencia del día no equivale a una ficha faltante. Para completar la prueba, hace falta un canal autorizado del Ordo para el runner (o un productor autorizado que entregue citas automáticamente) y acreditar las asignaciones y las búsquedas no concluyentes. La entrada temporal del piloto se retira de la rama del PR; no se cambia `main`. No se guardó ni publicó nada en el panel y no se envió correo.

## Now (en progreso)

- [ ] Implementar PoC Playwright para Ordo UI (para reemplazar/robustecer Selenium cuando sea posible).

## Next (siguiente)

- [ ] Integrar el scraper de CEC como fallback en la implementación real de Fase 2 (cuando exista la Fase 2 real).
- [ ] Definir e incorporar `assets/branding/escudo-diocesis-neiva.png` (insumo bloqueante para generación de imágenes).
- [ ] Definir estrategia final de imágenes (plantillas vs IA vs reutilización de CEC) y criterios de aprobación editorial/legal.

## Blocked (bloqueado)

- [ ] Confirmar de dónde proviene el escudo/logo oficial en formato usable (PNG con transparencia) y si puede versionarse en el repo.

## Done (completado)

- [x] Documentar Ordo UI como fuente para texto completo (con limitación ±3 días).
- [x] Confirmar `node/npm/npx` instalados para habilitar Playwright.
- [x] Documentar CEC como segunda fuente de verdad y Vatican News como respaldo.
- [x] Implementar scraper CEC “Evangelio diario” (RSS -> artículo -> extracción de cita + texto): `scripts/cec_evangelio_scraper.py`
