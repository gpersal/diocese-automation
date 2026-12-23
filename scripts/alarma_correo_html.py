"""Static Gmail view, built only from the projected public report."""
from datetime import date, timedelta
from html import escape

MONTHS = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
DAYS = "Lunes Martes Miércoles Jueves Viernes Sábado Domingo".split()
INK, GREEN, GOLD = "#183a34", "#115949", "#855414"
COLORS = {"Verde": "#237253", "Morado": "#784584", "Rojo": "#a43229", "Rosado": "#c26a88",
          "Negro": "#1b1c21", "Azul": "#32689b", "Blanco": "#fffef9"}
STATES = {
    "ya_asignado": "Asignaciones correctas", "listo_para_armar": "Listo para confirmar",
    "pendiente_editorial": "Revisión editorial", "ambiguo": "Revisar coincidencias",
    "sin_verificar": "Por verificar", "presente_sin_unicidad": "Ficha localizada, cobertura incompleta",
    "encontrado": "Ficha encontrada", "faltante": "Falta ficha", "coincide": "Coincide",
    "no_coincide": "No coincide", "multiple": "Más de una asignación", "sin_asignar": "Sin asignar",
}
CALENDAR = {"presente": "Día registrado", "faltante": "Día sin registro", "ambiguo": "Revisar registro"}
TABLE = 'role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse"'


def e(text):
    return escape(str(text or ""))


def state(key):
    return STATES.get(key, "Por verificar")


def gospel_state(key):
    return "Varias fichas compatibles" if key == "ambiguo" else state(key)


def card(day):
    target = date.fromisoformat(day["date"])
    status = day["status"]
    color = GREEN if status in ("ya_asignado", "listo_para_armar") else GOLD
    liturgy = " o ".join(f'<span style="background:{COLORS.get(c, "#ddd")};border:1px solid #bbb">'
                         f'&nbsp;&nbsp;&nbsp;</span> {e(c)}' for c in day["colors"])
    season = e(day["season"])
    week = day["week"]
    if type(week) is int and 1 <= week <= 34:
        tens, ones = divmod(week, 10)
        numeral = "X" * tens + ("", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX")[ones]
        season += f" · Semana {numeral}"
    season = " &nbsp; / &nbsp; ".join(part for part in (season, liturgy) if part)
    calendar = CALENDAR.get(day["calendar"], "Calendario sin verificar")
    template = day.get("template")
    template_line = ""
    saint_label = "Santoral"
    if template:
        label = e(template["label"]) or "Tiempo por verificar"
        template_title = template.get("title", "Plantilla dominical")
        saint_label = ("Santoral de referencia (no asignar)" if template_title == "Plantilla de Navidad"
                       else "Solo para otros años (no asignar)")
        template_line = (f'<div style="margin-top:5px"><b>{e(template_title)}</b> &nbsp; {label} · '
                         f'{state(template["status"])}</div>')
    if day["calendar"] == "presente":
        comp = day["comparison"]
        field = "Plantilla" if template else "Santo"
        calendar += f' · Evangelio: {state(comp.get("evangelio"))} · {field}: {state(comp.get("santo"))}'
    gospel = e(day["citation"]) or "Cita sin confirmar"
    if day.get("long_form"):
        gospel += " (forma larga)"
    if day["variant"]:
        gospel += " · " + e(day["season"])
    saints = []
    has_saint = any(result == "encontrado" for _, result, _ in day["saints"])
    for name, result, ordo in day["saints"]:
        tag = f' <b style="color:{GOLD}">(Ordo)</b>' if ordo else ""
        label = state(result) if result else "Otra opción de ACI, sin cotejo"
        if result == "faltante" and has_saint and not template:
            label = "Falta esta alternativa"
        saints.append(f'{e(name)}{tag} <span style="color:#536660">· {label}</span>')
    names = "<br>".join(saints) or "Sin nombre confirmado"
    title = e(day["title"]) or "Celebración sin confirmar"
    return f"""
    <tr><td style="padding:18px 0;border-top:1px solid #dbdfd5">
      <b style="color:{color}">{DAYS[target.weekday()]} {target.day} · {state(status)}</b>
      <div style="font:21px/1.3 Georgia,serif;margin:5px 0">{title}</div>
      <div style="color:#536660;font-size:14px">{season}</div>
      <div style="margin-top:10px"><b>Evangelio</b> &nbsp; {gospel} · {gospel_state(day["gospel"])}</div>
      {template_line}
      <div style="margin-top:5px"><b>{saint_label}</b> &nbsp; {names}</div>
      <div style="margin-top:7px;color:{color};font-size:14px">{calendar}</div>
    </td></tr>"""


def render(week, base, link, complete, verified=None, *, review=""):
    start = date.fromisoformat(base)
    days = week["days"]
    if [day["date"] for day in days] != [(start + timedelta(days=i)).isoformat() for i in range(1, 8)]:
        raise ValueError("semana incorrecta")

    def short(i):
        day = start + timedelta(days=i)
        return f"{day.day} de {MONTHS[day.month - 1]}"

    assigned, ready = [sum(day["status"] == key for day in days)
                       for key in ("ya_asignado", "listo_para_armar")]
    totals = "".join(f'<td width="33%" style="padding:12px 4px;text-align:center;vertical-align:top">'
                     f'<b style="font:28px Georgia,serif">{count}</b><br>{label}</td>'
                     for count, label in [(assigned, "Asignados"), (ready, "Listos"), (7-assigned-ready, "Por revisar")])
    diagnostic = "".join(
        f'<p><b>{e(item["stage"]).capitalize()}</b> · {e(item["reason"]).replace("_", " ")}'
        f' · intentos: {e(str(item["attempts"]))}<br>{e(", ".join(item["dates"]))}</p>'
        for item in week["issues"])
    notes = '<h3>Incidencias y comprobaciones pendientes</h3>' + diagnostic if diagnostic else ""
    warning = "" if complete else '<p style="color:#902d24"><b>Lectura incompleta.</b> Lo no verificado no se considera faltante.</p>'
    if verified is not None:
        pending = [d["date"] for d in days if d["date"] not in verified]
        detail = " Sin verificar: " + ", ".join(pending) + "." if pending else ""
        warning = f'<p><b>Fechas verificadas: {len(verified)}/7.</b>{e(detail)}</p>' + warning
    counts = week["counts"]
    button = ""
    if review:
        button = f"""
    <p><a href="{e(review)}" style="display:inline-block;background:{GREEN};color:#fff;
          border-radius:6px;padding:12px 18px;font-weight:bold;text-decoration:none">Revisar y seleccionar días</a></p>
          <p style="font-size:14px;color:#536660">Revisión privada hasta medianoche de Bogotá.
          Seleccionar fechas no crea días en el panel. Solo «Confirmar y crear» solicita la publicación.</p>"""
    span = (str((start + timedelta(days=1)).day) if (start + timedelta(days=1)).month ==
            (start + timedelta(days=7)).month else short(1))
    if week.get("time_warning"):
        warning += f'<p style="background:#fff1cf;padding:12px">{e(week["time_warning"])}</p>'
    return f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f6f5ed">
<div style="max-width:660px;margin:auto;color:{INK};background:#fffef9;font:16px/1.5 'Trebuchet MS',sans-serif;overflow-wrap:anywhere">
  <div style="background:{INK};padding:21px 22px;color:#fffdf0;border-bottom:3px solid #bc9455">
    <span style="font:30px Georgia,serif">Dios Hoy</span> &nbsp; <span style="color:#f2e1b7">Diócesis de Neiva</span>
  </div>
  <div style="padding:22px">
    <b style="font-size:12px;letter-spacing:1px;color:{GOLD}">REVISIÓN EDITORIAL · {e(base)}</b>
    <h1 style="font:26px/1.25 Georgia,serif;margin:6px 0 16px">Del {span} al {short(7)}</h1>
    <table {TABLE} bgcolor="#f0f1e8"><tr>{totals}</tr></table>
    {warning}<p style="font-size:14px">Solo lectura. Los días listos requieren confirmación. No se creó ni editó ningún día.</p>{button}
    <table {TABLE}>{"".join(card(day) for day in days)}</table>
    <div style="background:#f0f1e8;padding:15px;font-size:14px">
      <b>Inventario observado</b> · {e(str(counts["evangelios"]))} evangelios y {e(str(counts["santos"]))} santos
      {notes}
      <p><a style="color:{GREEN}" href="{e(link)}">Ver resumen técnico en GitHub</a></p>
    </div>
  </div>
</div></body></html>"""
