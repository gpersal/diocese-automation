# TODO (Dinámico) – Diocese Automation

Este archivo se actualiza a medida que avanzamos. Mantiene el estado real del trabajo.

## 2026-12-13: Ordo y cotejo de asignaciones en solo lectura

- [x] Extracción automática local del Ordo oficial: siete citas del 14 al 20. Para el 16, `Lc 7,19-23` en «Lecturas del día → Evangelio»; `Lc 7,18b-23` se conserva como referencia del resumen de la Misa. No se enviaron las citas locales al runner.
- [x] [Corrida real en Actions](https://github.com/gpersal/diocese-automation/actions/runs/49132278497): leyó el panel para las siete fechas. El día 14 tenía un evangelio y un santo; el santo no coincide con los dos candidatos de ACI y el evangelio no se pudo cotejar. Del 15 al 20 no existía el registro del día; eso no implica que falten las fichas.
- [x] ACI verificó las siete fechas. El catálogo mostró 453 evangelios (identidades no reconciliadas en parte del inventario) y 400 santos (cobertura verificada); varias búsquedas quedaron sin acreditar. [CI sin credenciales](https://github.com/gpersal/diocese-automation/actions/runs/49132268162) pasó. Sin correo, escrituras en el panel, publicación de contenido ni cambios a `main`.
- [ ] Aceptación técnica pendiente: Cloudflare detuvo el acceso del runner al Ordo antes de la primera fecha (0/7). No se ejecutó el respaldo secundario ni se sustituyeron citas. Para acreditar el cotejo completo se requiere acceso operativo al Ordo o su entrega automática autorizada.

### 2026-12-12: consulta pública sin canal directo

- [x] Automatizar el [respaldo público de Recemos hoy](fuentes/ORDO_TABLA_ANUAL.md#alternativas-públicas-automáticas). En [Actions](https://github.com/gpersal/diocese-automation/actions/runs/48995116378) se recibieron seis citas atribuidas al Ordo sin ingresar datos a mano. El 16 se dejó sin verificar por discrepancia: Lc 7,18b-23 en las indicaciones atribuidas al Ordo y Lc 7,19-23 en la lectura. El Ordo directo sigue bloqueado desde el runner. No sustituir por calendarios de otros países, un RSS sin cobertura anticipada ni citas históricas.
- [x] Registrar los fallos del panel por etapa y preservar evidencia parcial sin mover estados editoriales. ACI mantuvo siete fechas y doce candidatos. El 14 se leyeron ambas asignaciones; para el 15–19 el calendario indicó que el día no existía.
- [x] Diagnosticar [timeout del panel](https://github.com/gpersal/diocese-automation/actions/runs/48995357548) antes de abrir el formulario de acceso. Se añadió reintento acotado del GET inicial (no del envío de credenciales) y pruebas de 503 recuperable y 403 sin reintento.
- [x] En la [corrida posterior](https://github.com/gpersal/diocese-automation/actions/runs/48995915677) se verificó el estado de asignaciones de las siete fechas: un evangelio y un santo leídos para el 13 y el 14; ausencia del registro del día para el 15–19. Leer una asociación no prueba que su identidad coincida con las fuentes. El informe conserva las discrepancias y no escribe en el panel.
- [ ] La aceptación técnica sigue pendiente: el respaldo público no se presenta como acceso oficial ni activa publicaciones; sigue faltando resolver la discrepancia para automatización plena.

## 2026-12-12: entrega del Ordo y asignaciones

- [x] El exportador local del Ordo produjo y validó 7/7 citas del 13 al 19. El [piloto en Actions](https://github.com/gpersal/diocese-automation/actions/runs/48989789760) produjo las siete filas, pero Cloudflare bloqueó 7/7 antes de escoger fecha. No se intentó eludirlo ni se subieron las citas.
- [x] ACI verificó las siete fechas y devolvió 12 candidatos en el listado mensual original. La migración de marca a EWTN no impidió esta consulta, pero no valida su nuevo santoral ni las biografías.
- [x] Se corrigió el alcance del selector de asignaciones, la conservación de evidencia parcial y la duplicación de fechas tras fallos. El [diagnóstico aislado](https://github.com/gpersal/diocese-automation/actions/runs/48991324362) confirmó el 13: evangelio observado y santo asignado por el control de quitar, identidad no acreditada; el 14: una cita y un santo observados. En el piloto, del 15 al 19 no existía el día. Esto no prueba ausencia de fichas.
- [ ] [Canal autorizado del Ordo](fuentes/ORDO_TABLA_ANUAL.md#canal-de-entrega-para-actions): acordar una fuente con la CEC o un productor autorizado, configurar `ORDO_REFERENCIAS_URL` y repetir una ventana móvil completa. Verificar la identidad del santo pendiente y cotejar catálogo y asignaciones con las citas reales. La aceptación técnica sigue abierta. No se escribió en el panel ni se enviaron correos.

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
