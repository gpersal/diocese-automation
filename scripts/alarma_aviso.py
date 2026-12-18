"""Render the shared editorial notice without network or repository dependencies."""

from datetime import date, timedelta
import re


MODULES = {
    kind: f"https://admin.diocesisdeneiva.org/espiritualidad/{kind}"
    for kind in ("evangelios", "santos")
}
TECHNICAL_STAGES = ("Navegador", "Ordo", "Respaldo Ordo", "CEC", "ACI Prensa", "Panel", "Busqueda dirigida", "Informe")
STAGE_LABELS = {"success": "completado", "failure": "fallo", "cancelled": "cancelado",
                "skipped": "omitido", "unknown": "sin resultado"}
RETRY_REASON = re.compile(r"ok|tiempo_agotado|secrets_no_disponibles|http_[45][0-9]{2}|error_de_lectura|"
                          r"inicio_sesion_no_confirmado(?::[a-z0-9_,]+)?")
ROW_TECHNICAL_LABELS = {
    "fuente_no_verificada": "fuente sin datos verificados para la fecha",
    "cec_sin_referencia_oficial": "la cita de la CEC no tiene cotejo oficial",
    "cec_cita_discrepante": "la cita de la CEC no coincide con la referencia oficial",
    "cec_datos_no_validos": "la cita de la CEC no es valida",
    "ordo_fecha_duplicada": "el Ordo devolvio mas de una lectura para la fecha",
    "catalogo_incompleto": "catalogo sin cobertura acreditada",
    "coincidencia_observada": "ficha localizada; lectura parcial del catalogo",
    "coincidencia_por_busqueda": "ficha localizada por busqueda; lectura parcial del catalogo",
    "ficha_relacionada": "posible variante de nombre; requiere revision editorial",
    "inventario_discrepante": "la busqueda encontro una ficha que no aparece en el inventario",
}
CATALOG_TECHNICAL_LABELS = {
    "lectura_sin_resultado": "sin resultado de lectura",
    "cobertura_no_acreditada": "cobertura no acreditada",
    "total_no_reconciliado": "el total no coincide con el inventario",
    "lectura_con_errores": "lectura con errores",
    "identidades_no_validas": "identidades no validas",
    "identificadores_ilegibles": "citas o nombres sin leer; no confirman ausencias",
}
PUBLIC_PANEL_DIAGNOSTIC = re.compile(r"http_[45][0-9]{2}|request_timeout|unexpected_view|read_failed|"
                                    r"total_changed_during_read|no_new_records|pagination_did_not_advance|total_not_verified|"
                                    r"numbered_page_bound_changed|numbered_page_missing|repeated_catalogue_records|"
                                    r"exportacion_desactualizada")


def technical_lines(technical, as_of):
    stages = technical.get("stages", {})
    lines = ["La revision quedo incompleta. Los registros sin verificar no se declaran faltantes."]
    base = date.fromisoformat(as_of)
    days = technical.get("days")
    window = [(base + timedelta(days=i)).isoformat()
              for i in range(1, (days if type(days) is int and 1 <= days <= 7 else 3) + 1)]
    lines.append(f"Ventana solicitada (Bogota): {window[0]} a {window[-1]}.")
    for stage in TECHNICAL_STAGES:
        result = stages.get(stage, {})
        if not isinstance(result, dict):
            result = {"outcome": result}
        outcome = result.get("outcome")
        label = STAGE_LABELS.get(outcome, "sin resultado") if isinstance(outcome, str) else "sin resultado"
        reason = result.get("reason", "")
        attempts = result.get("attempts")
        detail = ""
        if type(attempts) is int and 1 <= attempts <= 3 and isinstance(reason, str) and RETRY_REASON.fullmatch(reason):
            # Login signals can carry environment-specific detail; do not put it in mail.
            detail = f" ({attempts}/3 intentos; {reason.split(':', 1)[0]})"
        candidate_days = result.get("candidate_days")
        if stage == "CEC" and outcome == "success" and type(candidate_days) is int and 0 <= candidate_days <= len(window):
            detail += f"; {candidate_days} de {len(window)} fechas con cita candidata (requiere cotejo)"
        lines.append(f"- {stage}: {label}{detail}")
    details = technical.get("details") or {}
    if details.get("window") == window:
        for kind, data in details.get("catalogues", {}).items():
            label = CATALOG_TECHNICAL_LABELS.get(data.get("reason")) if kind in MODULES else None
            if label:
                diagnostic = data.get("diagnostic", "")
                extra = f" ({diagnostic})" if isinstance(diagnostic, str) and PUBLIC_PANEL_DIAGNOSTIC.fullmatch(diagnostic) else ""
                lines.append(f"- Catalogo de {kind}: {label}{extra}.")
        for row in details.get("unresolved", []):
            row_date, kind, count = row.get("date"), row.get("kind"), row.get("count")
            label = ROW_TECHNICAL_LABELS.get(row.get("reason"))
            if row_date in window and kind in MODULES and type(count) is int and count > 0 and label:
                lines.append(f"- {row_date} | {kind}: {count} por revisar ({label}).")
    else:
        lines.append("No se pudo validar el detalle por fecha; esta corrida no permite confirmar ausencias.")
    run_url = technical.get("run_url", "")
    if re.fullmatch(r"https://github\.com/[\w.-]+/[\w.-]+/actions/runs/[0-9]+", run_url):
        lines.append(f"Resumen y motivos: {run_url}")
    return lines


def render_notice(as_of, pending, technical=None, clear_days=None):
    send_diagnostic = technical is not None
    send_clear = clear_days is not None
    lines = []
    for row in pending:
        label = row["identity"] or "Identidad pendiente de confirmar"
        lines.append(f"{row['date']} (D-{row['days_before']}) | {row['kind']} | {row['status']} | {label}\n"
                     f"Fecha de seguimiento: {row['deadline']} (Bogota) | {row['module_url']}")
    if send_diagnostic:
        lines.insert(0, "\n".join(technical_lines(technical, as_of)))
    subject = "Revision incompleta" if send_diagnostic else "Revision editorial"
    if send_clear:
        base = date.fromisoformat(as_of)
        first, last = base + timedelta(days=1), base + timedelta(days=clear_days)
        subject = "Revision sin pendientes"
        lines.append(f"Ventana verificada (Bogota): {first.isoformat()} a {last.isoformat()}.\n"
                     "No se confirmaron faltantes ni coincidencias ambiguas en esa ventana.")
    return f"Dios Hoy | {subject} del {as_of}", "\n\n".join(lines)
