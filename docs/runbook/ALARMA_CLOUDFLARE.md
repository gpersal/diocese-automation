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

El [plan gratuito de Browser Run](https://developers.cloudflare.com/browser-run/pricing/) incluye 10 minutos diarios de navegador compartidos por cuenta. [Workflows Free](https://developers.cloudflare.com/workflows/reference/limits/) también limita la CPU activa por paso. El tiempo de espera de red no es la CPU. No hay evidencia todavía del coste total con panel.

- Ordo: navegador aislado con [script de Browser Run](https://developers.cloudflare.com/browser-run/script/), 90 segundos de tope del script, cierre explícito. El lector reintenta fallos transitorios de fecha, no desafíos. La cita del 16 de diciembre de 2026 requiere la sección del texto.
- ACI: HTML mensual público, fechas verificadas por mes, hasta diez páginas por mes y sin descargar biografías. No es el resumen de noticias de EWTN. Sin sesión de navegador adicional.
- Panel: navegador propio y tope programado de cierre a los 285 segundos desde el lanzamiento, sin reintentar la autenticación. El consumo efectivo incluye apertura, inactividad y otras cargas de la cuenta. No contratar planes ni dar por validado el margen hasta medir una corrida completa.
- Reloj: `scheduled()` está preparado para iniciar el Workflow con un identificador por fecha de Bogotá. No hay cron activo. Antes de activarlo, acordar hora, comprobar la ejecución completa dentro de cuota, simular el aviso y probar deduplicación y recuperación. Configurar **un solo** disparador en el código, no otro en GitHub ni en el Mac. Medir inicio esperado, inicio efectivo y fin.
- Producción: autorizar por separado programación, correo, guardado de «Dios Hoy» y verificación posterior de sus campos. Crear fichas faltantes corresponde a fase 3. Ninguna de estas acciones se habilita al introducir los dos secretos.

## Pruebas de desarrollo

Con Node 24, desde `cloudflare/alarma`, usar `npm ci` y `npm run check` para pruebas aisladas y empaquetado sin publicar. Para los lectores compartidos, desde la raíz con las dependencias de desarrollo instaladas, `node --test tests/*.test.mjs`. Son pruebas de software, no la ejecución diaria de la alarma.
