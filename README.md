# Automations: Diócesis de Neiva (Dios Hoy)

Repositorio para automatizar, por fases, la publicación diaria de contenido en el módulo **“Dios Hoy”** del panel de administración de la Diócesis de Neiva.

## Estado actual

La numeración operativa es **1. Video, 2. Alarma y armado con fichas existentes, 3. Creación de fichas**.
El [piloto de la alarma en Cloudflare](docs/runbook/ALARMA_CLOUDFLARE.md) se ejecuta en modo de lectura
con inicio manual. En esta ruta GitHub conserva el código, no ejecuta la alarma.
El video permanece en su flujo existente. Los números de los componentes históricos se conservan a continuación.

- ✅ **Fase 0 (implementada):** inserta/actualiza el **video de YouTube** dentro del editor WYSIWYG de la **reflexión del día** (en la fecha actual).
  - Workflow: `.github/workflows/diocesis-schedule.yml`
  - Script: `import os.py`

## Componentes históricos

- **Fase 1:** Crear/actualizar “Santos del día” (siguiente ventana de días).
- **Fase 2:** Crear/actualizar “Evangelio del día” (siguiente ventana de días).
- **Fase 3:** Publicar “Dios Hoy” (crear el día y asociar Evangelio + Santo + color + autor + texto base de reflexión).

La documentación (plan + especificaciones) está en `docs/`.

## Documentación

- Índice: `docs/README.md`
- Plan maestro: `docs/PLAN_AUTOMATIZACION.md`
- Liturgia (títulos, fechas, colores): `docs/liturgia/TIEMPOS_LITURGICOS_Y_TITULOS.md`
- Fases: `docs/fases/`
- Fuentes: `docs/fuentes/`
- Runbook operación: `docs/runbook/`

