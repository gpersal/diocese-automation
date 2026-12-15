# Fuente: ACI Prensa (Santoral)

## Migración a EWTN News Español

**Prueba desde Cloudflare, 15 de diciembre de 2026.** Browser Run recibió HTTP 403 en el listado mensual; no reintentar el bloqueo. El Worker con lectura directa del HTML público de ACI, paginación y sin cookies personales obtuvo **11 candidatos en siete fechas (16 a 22 de diciembre)**. Esta última ruta funciona para la muestra y es la elegida en el [piloto](../runbook/ALARMA_CLOUDFLARE.md). No se extraen biografías. Una redirección, fallo de página o listado irreconocible no demuestra que falte una ficha. El [resumen de EWTN](https://www.ewtnnews.com/es/eventos/calendario-liturgico-diciembre-2026) destaca fechas, no es un índice diario completo.

EWTN [anunció el cambio de marca y plataforma](https://www.ewtnnews.com/es/mundo/aci-prensa-convierte-ewtn-news-espanol) el 12 de octubre de 2026. Sus [preguntas frecuentes](https://www.ewtnnews.com/es/faq) indican que ACI Prensa redirige a EWTN News Español, pero el 11 de diciembre de 2026 la ruta específica [`/santos/mes/12`](https://www.aciprensa.com/santos/mes/12) aún respondió HTTP 200 sin redirigir en la prueba local. No se debe asumir que todos los enlaces antiguos se comportan igual.

- **Fase 2 operativa, prueba local:** el lector existente de listado mensual, sin descargar biografías, devolvió **12 candidatos para las siete fechas del 12 al 18 de diciembre**, al menos uno por fecha y sin errores de fuente. El estado interno `incomplete` de las fichas en este modo se debe a que no se solicitó contenido completo, no a falta de candidatos. No se probó el catálogo del panel ni se acredita que la ruta mensual seguirá disponible.
- **EWTN no es un reemplazo directo.** El [calendario editorial de diciembre de EWTN](https://www.ewtnnews.com/es/eventos/calendario-liturgico-diciembre-2026) respondió HTTP 200, pero el lector de ACI no extrajo ningún candidato de su HTML. La muestra no acredita que incluya todos los candidatos ni que exista un índice estable por fecha. No sustituir el listado mensual por ese artículo o por «Santo del día» de la portada.
- **Fase 3 operativa, detalles:** dos enlaces legados de biografías ya devolvieron redirecciones; el de Guadalupe no llegó a un detalle dentro del límite de cuatro saltos de la prueba. Validar biografías y su procedencia por separado antes de crear fichas. El éxito del listado no valida los detalles.

Para la alarma, mantener el lector legado mientras la ruta mensual siga entregando listados verificables. Registrar origen y cobertura de cada mes, y detectar cambios de estructura, redirecciones a portada, paginación incompleta y resultados vacíos sin evidencia. Clasificar esas fechas como `sin_verificar`, no como `sin_santo_en_aci` ni como faltantes del panel. Preparar un adaptador de EWTN solo después de identificar una ruta pública por fecha que distinga varios santos y cotejarla con muestras semanales y un cambio de mes. Conservar las identidades ya resueltas en el panel aunque cambien los enlaces de origen.

Las rutas y los selectores que siguen describen el lector legado; no son un contrato de EWTN.

Objetivo de uso en la automatización:

- Identificar el/los **santo(s) del día** para una fecha.
- Obtener el contenido del santo (nombre, imagen, texto/biografía corta) para crear/actualizar el “Santo del día” en el panel de la Diócesis.

## 1) URLs relevantes

### 1.1. Listado general
- `https://www.aciprensa.com/santos`

### 1.2. Listado por mes (recomendado para automatización)
- `https://www.aciprensa.com/santos/mes/{mes}`
  - `{mes}` = 1..12
  - El HTML contiene una lista de `<li>` donde aparece:
    - Un link al santo: `https://www.aciprensa.com/santo/{id}/{slug}`
    - Una etiqueta textual del día/mes: p.ej. `7 febrero`
  - El listado puede estar paginado con `?page=N` y enlace `rel="next"`.

Estrategia recomendada:
- Para una ventana de días, agrupar por mes y descargar cada mes **una sola vez**, luego filtrar.

### 1.3. Detalle del santo
- `https://www.aciprensa.com/santo/{id}/{slug}`

En esta página típicamente existen:
- Título: `<h1 class="page-title">…</h1>`
- Contenido HTML: `<div class="page-content">…</div>`
- Imagen (dentro del contenido), si existe.
- Links alternos: “Biografía…”, “Oración…”, etc. (opcionales).

## 2) Consideraciones de modelado

### Varios santos el mismo día
ACI Prensa puede listar más de un santo en el mismo día.

Si el Ordo no identifica un santo aplicable, la alarma revisa todos los candidatos de ACI. La posible creación de varios y la selección de uno para «Dios Hoy» pertenecen a la fase 3; no se infiere una prioridad por el orden de aparición en ACI o EWTN. Una ficha alternativa faltante no implica que una asignación ya comprobada sea errónea.

### Equivalencias comprobadas en el piloto

- El [listado mensual de ACI](https://www.aciprensa.com/santos/mes/12?page=2) añade «Fundadora» a [Santa María de la Rosa](https://diocesisdeneiva.org/pastoral/espiritualidad/santo-del-dia?date=2026-12-15) y «Viuda» a [Santa Adelaida](https://diocesisdeneiva.org/pastoral/espiritualidad/santo-del-dia?date=2026-12-16). Se admite el título al final, separado por coma, además de «doctor de la Iglesia» y «presbítero y doctor de la Iglesia» para el [14](https://diocesisdeneiva.org/pastoral/espiritualidad/santo-del-dia?date=2026-12-14). No se eliminan calificativos arbitrarios.
- Solo al comparar candidatos de ACI del 17 de diciembre, [San Lázaro es el de Betania](https://www.aciprensa.com/noticias/53624/cada-17-de-diciembre-celebramos-a-san-lazaro-el-amigo-que-jesus-resucito-de-entre-los-muertos). El 18, [San Modesto es el de Jerusalén](https://www.aciprensa.com/santo/340/san-) y [María de la O corresponde a la advocación de la Espera](https://www.diocesisdelugo.org/nuestra-senora-de-la-esperanza/). Se cotejan nombres exactos: «San Lázaro de Betania», «San Modesto de Jerusalén» y «Nuestra Señora de la Dulce Espera». Un segundo ID en cualquiera de las grafías constituye ambigüedad, no otra coincidencia única. Los artículos de identidad no fijan el calendario ni acreditan que exista una ficha en el catálogo.

## 3) Consideraciones operativas

- El [Vaticano](https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20040516_vives_po.html) usa José y Josep Manyanet y Vives para la misma persona; se aplica al candidato de ACI del 16 de diciembre. [EWTN](https://www.ewtnnews.com/es/mundo/cada-18-de-diciembre-celebramos-a-la-virgen-de-la-o-amparo-y-proteccion-de-las-mujeres-embarazadas) identifica a la Virgen de la O y la Virgen de la Esperanza; la biografía de San Modesto de ACI confirma el título de patriarca arzobispo de Jerusalén. Solo se admiten las grafías acotadas de esas fechas.
- Comprobación del 14 de diciembre de 2026: la ruta mensual legada entregó 31 fechas de diciembre y 30 de enero (sin el 6). Una fecha sin cobertura no acredita ausencia. Si se anuncia una página siguiente con una ruta desconocida, la extracción mensual queda sin verificar.

- Respetar rate limits (p.ej. 1 request/segundo) para evitar bloqueos.
- Usar `User-Agent` estable.
- Cachear respuestas del mes si la ejecución corre con frecuencia (opcional).
- Tener tolerancia a cambios menores de HTML (parse con selectores robustos).

