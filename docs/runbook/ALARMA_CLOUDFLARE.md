# Alarma editorial: piloto nativo en Cloudflare

**Vigente desde el 15 de diciembre de 2026.** Sustituye la propuesta de que GitHub Actions llame a Cloudflare para la alarma. No migra el video. Estado y evidencia: [ToDo](../TODO.md). Código: [Worker y pruebas](../../cloudflare/alarma/).

## Qué está desplegado

| Componente | Función |
| --- | --- |
| GitHub, rama `codex/alarma-cloudflare` | Código fuente e historial. Sin trabajos de Actions para ejecutar esta ruta. No se fusionó en `main`. |
| Worker `diocesis-alarma` | Versión ejecutable en la cuenta de Cloudflare, sin ruta pública, sin previews y con `triggers.crons` vacío. La versión se ve en **Deployments**. |
| Workflow `diocesis-alarma-lectura` | Ejecución privada manual en Cloudflare. Calcula D+1 a D+7 usando la fecha de inicio de Bogotá, sin parámetros, citas cargadas o tareas en el Mac. |
| Browser Run | El enlace interno `BROWSER` permite consultar el Ordo sin un token en GitHub. La sesión para el panel es distinta. |
| Informe | Salida privada de la instancia, con fechas, fuentes, estado del catálogo y de las asignaciones. No se guarda HTML del panel ni se envía correo. |

**Ejecución y despliegue son diferentes.** La primera publicación se hizo por Wrangler con autorización de la cuenta. Cloudflare guarda la [versión ejecutable](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/). La conexión opcional de Builds solo la actualiza cuando cambia el código. El programa no descarga el repositorio al ejecutarse. El piloto no solicita un token personal de GitHub ni un token de Cloudflare en GitHub.

## Paso necesario para comprobar el panel

1. Entrar en el [panel de Cloudflare](https://dash.cloudflare.com/) con la cuenta propietaria. Abrir **Workers & Pages → diocesis-alarma**, no el Worker del video.
2. En **Settings → Variables and Secrets → Add**, elegir el tipo **Secret**. Crear los dos valores siguientes como secretos de **ejecución**, no de compilación. Usar preferentemente una cuenta del panel con permiso solo de lectura.

| Nombre exacto | Qué ingresar |
| --- | --- |
| `DIOCESIS_USERNAME` | Usuario o correo con el que se inicia sesión en el administrador de la Diócesis. |
| `DIOCESIS_PASSWORD` | Contraseña de esa misma cuenta del administrador. No la de Gmail, GitHub o Cloudflare. |

3. Guardar ambos y pulsar **Deploy** si se solicita. No incluir los valores en mensajes, commits, capturas, logs, parámetros del Workflow ni archivos. No intentar extraer secretos de GitHub. [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/).
4. Confirmar que la versión vigente incluye ambos **nombres** y que los disparadores siguen vacíos. Para repetir la prueba, basta comunicar que ya están configurados. No iniciar una segunda corrida en paralelo.

## Prueba de aceptación de solo lectura

1. En Cloudflare, abrir **Workflows → diocesis-alarma-lectura → Instances**. La muestra correcta es `piloto-20261215-aci-html`. Ver **Output**. El estado de la instancia `complete` solo significa que se produjo la salida: mirar también `status`, `counts`, `panelReason` e `items`.
2. Para una nueva prueba autorizada, comprobar que se propagó la última versión del Workflow, no solo la del Worker. En Workflows iniciar una instancia nueva sin entradas (si exige JSON: `{}`). Si ya la inició el encargado, consultar esa instancia; no repetirla. Si la plataforma no confirma el inicio, consultar primero la lista por ID antes de reintentar.
3. Confirmar siete fechas consecutivas de Bogotá desde mañana, citas y candidatos, semana y color cuando haya evidencia. En cada fila distinguir `panel.status` (día), `cards` (catálogo) y `assignment` (relación). No hay que tener siete días publicados para aprobar la lectura.
4. Una ficha ausente exige inventario completo, identidades reconciliadas y búsqueda dirigida acreditada. Una coincidencia con cobertura parcial no prueba unicidad. Un fallo de fuente, bloqueo, ambigüedad o permiso insuficiente no se convierte en faltante. Las consultas de fechas con santo propio del Ordo no dependen de ACI.
5. Validar manualmente una muestra de días con y sin registro, comparar con el informe y anotar cuota real y errores. El programa permite solo el POST de autenticación en las rutas autorizadas del panel durante el inicio de sesión; después, solo GET y HEAD al mismo origen. Bloquea WebSockets y service workers. No abre formularios para guardar ni tiene transporte de correo.
6. Si falta alguno de los secretos, el flujo no abre el panel. Si se rechaza la autenticación, no repetir el envío de credenciales. Comprobar permisos y etapa. Un corte técnico o un rechazo del sitio no justifica eludir controles. El resultado del piloto es intermedio: antes de producción faltan comprobar la equivalencia con el contrato operativo, el caso de informe parcial, los reintentos acotados y el aviso simulado.

## Semana por buscadores sin dividir la ejecución

El modo manual `{"mode":"solo_busquedas"}` ejecuta **un único paso de Workflows**, «Semana por
buscadores», sin reintento del paso. No se necesita una tabla previa. Obtiene el Ordo en una sesión
aislada, consulta el santoral público de ACI cuando corresponde y abre una sola sesión autenticada
para ambos buscadores y las siete fechas de Dios Hoy. No lee el inventario completo ni abre las
fichas para editarlas. Se reutiliza el calendario después de un día vacío, comprobando la fecha de
nuevo. No es el modo por defecto de `{}`, ni se ha programado. No lanzar en paralelo con otro piloto.

- Antes y después, `{"mode":"cuota"}` consulta únicamente los contadores de la cuenta mediante
  [Browser Run](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/).
  No abre navegadores ni usa el acceso al panel. Verificar que responde con `seconds` y `active`
  antes de iniciar la lectura: la versión recién desplegada puede no estar disponible todavía.
- El piloto exige cero sesiones activas y al menos 150 s de saldo al inicio. Después del Ordo
  vuelve a medir, reserva 20 s para el cierre y permite de 60 a 180 s para el panel, con margen
  para cada buscador y para el calendario. Son límites locales de precaución, no cuotas de CPU.
  El consumo de cuenta se puede actualizar después del cierre. Contrastar con el contador final.
- `searches` muestra por módulo el control positivo, objetivos, objetivos consultados, filtros
  intentados (incluido el control), confirmados, con tarjetas y con errores. Los términos se
  deduplican y se da prioridad a la primera búsqueda de cada candidato antes de probar variantes.
  Verificar por separado la cobertura de consultas y las fichas identificadas.
- Evangelio: el filtro localiza candidatos por versículos y variantes de espaciado; se compara
  **libro, capítulo, versículos y segmentos** completos. Para santos se buscan palabras distintivas,
  sin depender del tratamiento, mayúsculas, fechas biográficas ni títulos. La comparación utiliza
  la identidad normalizada y las equivalencias acotadas por fecha de [calendar.mjs](../../cloudflare/alarma/calendar.mjs),
  por ejemplo José/Josep Manyanet el 16 y Lázaro de Betania el 17 de diciembre.
- Dos identificadores para la misma identidad son `ambiguo`. Una identidad encontrada es
  `presente_sin_unicidad`, no una autorización de alta. Un nombre parcial o reordenado puede ser
  `posible_coincidencia`, nunca una asociación automática. Un filtro vacío, una consulta sin
  acreditar o un error no certifican un faltante. El día sí puede figurar como `faltante` si el
  calendario acredita esa fecha y su enlace de alta. `assignment` describe las relaciones del
  día, no la disponibilidad de fichas. No se conservan identificadores ni texto privado.
- Un corte de CPU puede dejar sin resultado **toda la semana**. Revisar el error del intento,
  no solo el estado global de la instancia. No repetir el inicio de sesión para recuperar datos.

## Diagnóstico del acceso

**Prueba independiente, solo con autorización.** En el mismo Workflow, usar únicamente
`{"mode":"solo_acceso"}` como entrada de una instancia manual. No incluir datos de acceso, fechas ni URLs.
El Worker obtiene ambos secretos en tiempo de ejecución, omite las fuentes y el inventario, e inicia
un navegador nuevo con la misma protección de solo lectura. Se usa un llenado por campo en lugar de
enviar una secuencia de teclas al navegador remoto. Al terminar se cierra el navegador. No repetir
si la instancia está en curso o si el resultado no está claro.

El éxito requiere `mode: solo_acceso`, `status: verificado` y `calendar: true`. Se comprueban el envío
autorizado y su respuesta, la llegada al área administrativa y un GET de Dios Hoy que conserve la URL
exacta, responda correctamente y muestre un único calendario sin campo de contraseña. No se pulsa
ninguna fecha. El estado `complete` de Workflows por sí solo no acredita el acceso. El [ToDo](../TODO.md)
registra la comparación con una sesión anónima y la respuesta intermedia 404 observada el 15 de diciembre.
Esto acredita acceso al calendario, no permisos de escritura ni lectura completa de los catálogos.

El campo `login` de la salida distingue la apertura del formulario, la disponibilidad de los controles,
el llenado, la validación, el envío y la confirmación de la sesión. `formRequests` cuenta aperturas del
formulario, no envíos de credenciales. `signals` conserva etiquetas de una lista cerrada, sin URL, texto
de errores, valores de campos, cookies, imágenes ni respuestas. No guardar los datos de la cuenta en la documentación.

| Evidencia | Interpretación y acción |
| --- | --- |
| `panel_sin_credenciales` | Falta configuración de ejecución. No se abre el panel. |
| `formulario_http_200` | Se obtuvo la página inicial; esto no confirma que haya una sesión. |
| `formulario_invalido` | Los controles no estaban listos o no superaron la validación local. No se pulsó enviar. |
| `post_autorizado` | La protección dejó pasar una petición de acceso, no necesariamente aceptada por el servidor. |
| `http_...`, `respuesta_entregada` | Hubo respuesta al formulario. Incluso una respuesta 200 no prueba acceso al catálogo. |
| `redireccion_bloqueada`, `post_repetido_bloqueado` | No seguir una redirección insegura ni repetir el acceso. |
| `esperar_sesion` | Aún no se observó el destino de sesión. Revisar la respuesta y posibles cierres sin inferir una clave incorrecta. |
| `sesion_confirmada` | Se llegó al área de administración. Verificar por separado la cobertura de catálogos y las asignaciones. |

La versión del Worker usa la navegación de Chromium para el único POST de inicio de sesión. Controla
también las respuestas de acceso y bloquea redirecciones que puedan repetir el envío o salir del panel.
Si no está disponible ese control no se inicia el acceso. El límite de inactividad del navegador es de
60 s, superior a los 45 s de espera de sesión. No hay reintentos automáticos del paso autenticado.

**Corte de plataforma.** Si el Worker se interrumpe, la traza local no se devuelve. Abrir el paso
**Panel solo lectura** de la instancia y consultar el motivo del intento. La prueba del 15 de diciembre
de 2026 registró `Worker exceeded CPU time limit.` aunque el informe general se completó. No atribuirlo
a la clave o a un cierre por inactividad. La nueva clasificación es `panel_limite_cpu` si la plataforma
conserva ese mensaje al devolver el error al Workflow; en otro caso se mantiene `panel_paso_fallido`.
No basta con ampliar la espera del navegador: [Workflows Free](https://developers.cloudflare.com/workflows/reference/limits/)
limita el procesamiento activo por paso a 10 ms, independientemente de la espera de red. El modo de acceso
aislado no mide el coste del inventario. La alternativa sin inventario se evalúa con
`solo_busquedas`; ver [resultados y decisiones](../TODO.md).

## Opcional: enlazar GitHub para futuras versiones

1. Revisar la rama que se va a autorizar y limitar quién puede publicarla. El repositorio es público. No desplegar contribuciones de terceros, ramas de prueba ni cambios sin revisión con acceso a secretos. Si la rama no está protegida o no se desea el despliegue automático, omitir la conexión; la versión desplegada seguirá funcionando.
2. Abrir el Worker existente en **Workers & Pages → diocesis-alarma → Settings → Builds → Connect**. Elegir GitHub, autorizar la aplicación oficial de Cloudflare y, en **Only select repositories**, elegir únicamente `gpersal/diocese-automation`. No crear un segundo Worker. [Conexión de un Worker existente](https://developers.cloudflare.com/workers/ci-cd/builds/) y [autorización de GitHub](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/).
3. Revisar estos valores antes de confirmar:

| Campo | Valor |
| --- | --- |
| Worker | `diocesis-alarma` |
| Production branch | `codex/alarma-cloudflare` solo si está revisada y protegida. No elegir `main` mientras no contenga esta implementación. |
| Root directory | `cloudflare/alarma` |
| Build command | `npm ci && npm run check` |
| Deploy command | `npx wrangler deploy` |
| Builds de otras ramas, previews y despliegues de PR | Desactivados |
| Build variables and secrets | Sin secretos del panel, correo o GitHub |

4. No limitar las rutas de actualización solo al subdirectorio: también se importan lectores de `scripts/`. Workers Builds utiliza una autorización de despliegue propia; por defecto genera un token de compilación en Cloudflare. No es un token para la ejecución diaria y no se copia en GitHub. [Configuración de Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
5. Verificar en **Deployments** que la versión corresponde al commit revisado y comprobar la versión de Workflows antes de otra prueba. No activar una programación como parte de la conexión. Si se necesita revertir, seleccionar la versión válida anterior y revisar otra vez los enlaces y disparadores. No modificar el video.

## Presupuesto y activación posterior

El [plan gratuito de Browser Run](https://developers.cloudflare.com/browser-run/limits/) incluye 10 minutos diarios de navegador compartidos por cuenta. [Workflows Free](https://developers.cloudflare.com/workflows/reference/limits/) también limita la CPU activa por paso. El tiempo de espera de red no es la CPU. El 15 de diciembre de 2026 el contador de la cuenta aumentó 147,444 s en la prueba interrumpida por CPU. El saldo puede tardar en reflejar el cierre de una sesión. No hay evidencia todavía del coste de una corrida completa con panel.

- Ordo: navegador aislado con [script de Browser Run](https://developers.cloudflare.com/browser-run/script/), 90 segundos de tope del script, cierre explícito. El lector reintenta fallos transitorios de fecha, no desafíos. La cita del 16 de diciembre de 2026 requiere la sección del texto.
- ACI: HTML mensual público, fechas verificadas por mes, hasta diez páginas por mes y sin descargar biografías. No es el resumen de noticias de EWTN. Sin sesión de navegador adicional.
- Panel: navegador propio y tope programado de cierre a los 285 segundos desde el lanzamiento, sin reintentar la autenticación. El consumo efectivo incluye apertura, inactividad y otras cargas de la cuenta. No contratar planes ni dar por validado el margen hasta medir una corrida completa.
- Reloj: `scheduled()` está preparado para iniciar el Workflow con un identificador por fecha de Bogotá. No hay cron activo. Antes de activarlo, acordar hora, comprobar la ejecución completa dentro de cuota, simular el aviso y probar deduplicación y recuperación. Configurar **un solo** disparador en el código, no otro en GitHub ni en el Mac. Medir inicio esperado, inicio efectivo y fin.
- Producción: autorizar por separado programación, correo, guardado de «Dios Hoy» y verificación posterior de sus campos. Crear fichas faltantes corresponde a fase 3. Ninguna de estas acciones se habilita al introducir los dos secretos.

## Pruebas de desarrollo

Con Node 24, desde `cloudflare/alarma`, usar `npm ci` y `npm run check` para pruebas aisladas y empaquetado sin publicar. Para los lectores compartidos, desde la raíz con las dependencias de desarrollo instaladas, `node --test tests/*.test.mjs`. Son pruebas de software, no la ejecución diaria de la alarma.
