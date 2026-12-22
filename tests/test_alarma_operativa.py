import json
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest.mock import Mock
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_operativa import build, deliver_notice, github_summary, notice, window
from alarma_armado import FixturePanel, simulate
from alarma_ordo import ORIGIN, reading
from alarma_ordo_fuente import SCHEMA, acquire, download
from alarma_ordo_publico import parse as parse_public
from alarma_aci import collect, read_month
from validate_artifacts import validate_value


def ordo(day, citation="Mt 5,13-16"):
    return dict(date=day, celebration="Feria", variant="misa_unica", scope="Colombia",
                citation=citation, source=ORIGIN + "/liturgico", detail=ORIGIN + "/detalle-dia-liturgico",
                extracted_at="2026-12-11T19:00:00-05:00",
                edition="Ordo 2027", valid_from="2026-11-29", valid_to="2027-11-27")


def sixteenth():
    return dict(ordo("2026-12-16", "Lc 7,19-23"), celebration="Feria de Adviento",
                reading_view=ORIGIN + "/lectura-dia", summary_citation="Lc 7,18b-23")


class AlarmBehavior(unittest.TestCase):
    def test_public_backup_checks_date_heading_and_two_citations(self):
        html = """<link rel="canonical" href="https://recemoshoy.com/2026-12-13/lecturas">
        <meta property="og:locale" content="es_CO"><h1>Adviento</h1>
        <header><h3>Salmo responsorial</h3><p class="mass-reading-citation">Lc 1,46b-48</p></header>
        <header><h3>Evangelio</h3><p class="mass-reading-citation">Jn 1,6-8.19-28</p></header>
        <p>Fuente: Ordo Colombiano · Conferencia Episcopal de Colombia</p>
        <details><summary>Indicaciones de la misa</summary><p>Misa / Sal 1 / Jn 1,6-8.19-28.</p></details>
        <div class="day-source-content"><p>13 de diciembre, domingo. Adviento</p>
        <p>Fuente: Conferencia Episcopal de Colombia</p></div>"""
        result = parse_public(html, "2026-12-13")
        self.assertEqual(result["citation"], "Jn 1,6-8.19-28")
        for value, replacement, reason in (
                ("13 de diciembre", "14 de diciembre", "publico_atribucion_o_fecha_no_confirmada"),
                ("es_CO", "es_ES", "publico_fecha_o_pais_no_confirmado"),
                ("Jn 1,6-8.19-28.", "Jn 1,6-8.", "publico_citas_en_conflicto")):
            with self.assertRaisesRegex(ValueError, reason):
                parse_public(html.replace(value, replacement), "2026-12-13")

    def test_secondary_citation_is_not_used_for_assignment_comparison(self):
        _, aci, index, assignments = self.inputs()
        day = "2026-12-12"
        source = {"items": [dict(ordo(day), source=f"https://recemoshoy.com/{day}/lecturas")]}
        assignments["items"][0]["saint"] = ["San Pedro"]
        report = build("2026-12-11", source, aci, index, assignments)
        self.assertEqual(report["days"][0]["ordo"]["status"], "sin_verificar")
        self.assertEqual(report["days"][0]["assignment"]["comparison"],
                         {"evangelio": "sin_verificar", "santo": "sin_verificar"})
        self.assertEqual(report["days"][0]["saint_selection"]["aci_provisional"], "no_coincide")
        self.assertNotIn("asignacion de santo", notice(report))
        self.assertEqual(report["verification_status"], "incomplete")

    def test_sixteenth_requires_the_dated_gospel_view_and_keeps_summary_separate(self):
        row = sixteenth()
        self.assertEqual(reading([row], row["date"])[0], "Lc 7,19-23")
        self.assertEqual(reading([row], row["date"])[2]["summary_citation"], "Lc 7,18b-23")
        self.assertFalse(reading([dict(row, reading_view="")], row["date"])[0])
        self.assertFalse(reading([dict(row, citation="Lc 7,18b-23")], row["date"])[0])
        ordo_data, aci, index, assignments = self.inputs()
        ordo_data["items"][4] = row
        assignments["items"][4]["gospel"] = ["Lucas 7,18b-23"]
        report = build("2026-12-11", ordo_data, aci, index, assignments)
        self.assertEqual(report["days"][4]["assignment"]["comparison"],
                         {"evangelio": "no_coincide", "santo": "coincide"})

    def test_doctor_title_does_not_obscure_the_saint_identity(self):
        _, aci, index, assignments = self.inputs()
        day = "2026-12-14"
        aci["items"][2]["candidates"] = [
            {"name": "SAN JUAN DE LA CRUZ"},
            {"name": "San Nimattullah Kassab Al-Hardini (1808-1858)"},
        ]
        self.assertEqual(assignments["items"][2]["date"], day)
        for name, expected in (
            ("San Juan de la Cruz, doctor de la Iglesia", "coincide"),
            ("San Juan de la Cruz, presb\u00edtero y doctor de la Iglesia", "coincide"),
            ("San Juan, evangelista", "no_coincide"),
        ):
            assignments["items"][2]["saint"] = [name]
            report = build("2026-12-11", {"items": [ordo(day, "")]}, aci, index, assignments)
            self.assertEqual(report["days"][2]["assignment"]["comparison"],
                             {"evangelio": "sin_verificar", "santo": expected})

    def test_ordo_precedes_aci_and_ignores_unrelated_saints(self):
        source, aci, panel, assignments = self.inputs()
        row = source["items"][2]
        row.update(celebration="San Juan de la Cruz, presb\u00edtero y doctor de la Iglesia",
                   heading="14 diciembre, lunes. 3\u00aa Sem. de Adviento, Memoria obligatoria, Blanco")
        assignments["items"][2]["saint"] = ["San Juan de la Cruz, doctor de la Iglesia"]
        aci["items"][2]["candidates"].append({"name": "San Nimattullah Kassab Al-Hardini"})
        report = build("2026-12-11", source, aci, panel, assignments)
        day = report["days"][2]
        self.assertEqual(day["saint_selection"]["source"], "ordo")
        self.assertEqual(day["status"], "ya_asignado")
        self.assertEqual([i["key"] for i in day["catalogue"] if i["kind"] == "santos"], ["san juan de la cruz"])
        self.assertEqual(report["days"][3]["saint_selection"]["source"], "aci")
        del aci["items"][2]
        row["citation"] = ""
        report = build("2026-12-11", source, aci, panel, assignments)
        self.assertEqual(report["days"][2]["assignment"]["comparison"]["santo"], "coincide")
        self.assertNotIn("aci", [item["stage"] for item in report["issues"]])

    def test_aci_titles_and_date_scoped_identities(self):
        source, aci, panel, assignments = self.inputs()
        for i, short, public in (
            (3, "SANTA MARIA DE LA ROSA, Fundadora", "Santa Mar\u00eda de la Rosa"),
            (4, "SANTA ADELAIDA, Viuda", "Santa Adelaida"),
            (5, "SAN LAZARO", "San L\u00e1zaro de Betania"),
            (6, "SAN MODESTO", "San Modesto de Jerusal\u00e9n"),
            (6, "Santa Mar\u00eda de la O", "Nuestra Se\u00f1ora de la Dulce Espera"),
        ):
            with self.subTest(short=short):
                aci["items"][i]["candidates"] = [{"name": short}]
                panel["santos"][0]["name"] = public
                assignments["items"][i]["saint"] = [public]
                day = build("2026-12-11", source, aci, panel, assignments)["days"][i]
                self.assertEqual(day["status"], "ya_asignado")
                self.assertEqual(day["catalogue"][-1]["status"], "encontrado")
        aci["items"][0]["candidates"] = [{"name": "San L\u00e1zaro"}]
        assignments["items"][0]["saint"] = ["San L\u00e1zaro de Betania"]
        day = build("2026-12-11", source, aci, panel, assignments)["days"][0]
        self.assertNotEqual(day["status"], "ya_asignado")

    def test_unresolved_ordo_selection_never_picks_first_or_promotes_provisional_aci(self):
        source, aci, panel, assignments = self.inputs()
        row = source["items"][2]
        for celebration, status in (("San Juan o San Pedro", "ambiguo"),
                                    ("Aniversario de San Juan", "sin_verificar"),
                                    ("San Pedro en la di\u00f3cesis de Cali", "sin_verificar")):
            row.update(celebration=celebration, heading="14 diciembre, lunes. Memoria libre, Blanco")
            report = build("2026-12-11", source, aci, panel, assignments)
            day = report["days"][2]
            self.assertEqual(day["saint_selection"]["status"], status)
            self.assertEqual(day["assignment"]["comparison"]["santo"], "sin_verificar")
            self.assertNotIn("santos", [item["kind"] for item in day["catalogue"]])
            self.assertNotIn("Sin pendientes", notice(report))
        report = build("2026-12-11", {}, aci, panel, assignments)
        self.assertIn("provisional", github_summary(report))
        self.assertEqual(report["days"][2]["saint_selection"]["aci_provisional"], "coincide")
        day = report["days"][2]
        self.assertEqual(day["saint_selection"]["source"], "aci")
        self.assertEqual(day["saint_selection"]["status"], "sin_verificar")
        self.assertEqual([(i["kind"], i["status"]) for i in day["catalogue"]], [("santos", "encontrado")])
        self.assertEqual(day["status"], "sin_verificar")
        self.assertNotIn("asignacion de santo", notice(report))

    def test_authorized_file_can_supply_a_window_without_editorial_input(self):
        now = datetime(2026, 12, 12, 1, tzinfo=timezone.utc)
        dates = window("2026-12-11")
        rows = [sixteenth() if day == "2026-12-16" else ordo(day) for day in dates]
        rows[2]["text"] = "not forwarded"
        fetch = Mock(return_value={"schema_version": SCHEMA, "generated_at": now.isoformat(), "items": rows})
        acquired = acquire("https://example.fake", dates, get=fetch, now=now)
        self.assertEqual([item["date"] for item in acquired], dates)
        self.assertTrue(all(row["acquisition"] == "archivo_autorizado" for row in acquired))
        self.assertNotIn("text", acquired[2])
        self.assertEqual(reading([acquired[4]], dates[4])[0], "Lc 7,19-23")
        fetch.return_value["items"] += [rows[2]]
        self.assertEqual(acquire("https://example.fake", dates, get=fetch, now=now)[2]["reason"], "ordo_fecha_duplicada")

    def test_authorized_file_rejects_untrusted_origins_stale_payload_and_nontransient_errors(self):
        now = datetime(2026, 12, 12, 1, tzinfo=timezone.utc)
        dates = window("2026-12-11")
        for url in ("https://cec.org.co.example.com/feed", "http://cec.org.co/feed",
                    "https://token@cec.org.co/feed", "https://cec.org.co/feed?token=x"):
            with self.assertRaisesRegex(ValueError, "ordo_canal_no_autorizado"):
                download(url)
        old = {"schema_version": SCHEMA, "generated_at": "2026-10-10T00:00:00Z", "items": []}
        self.assertEqual(acquire("https://example.fake", dates, get=lambda _: old, now=now)[0]["reason"],
                         "ordo_canal_archivo_fuera_de_vigencia")
        reject = Mock(side_effect=HTTPError(None, 403, "Forbidden", {}, None))
        self.assertEqual(acquire("https://example.fake", dates, get=reject, now=now)[0]["reason"],
                         "ordo_canal_http_403")
        self.assertEqual(reject.call_count, 1)

    def test_authorized_file_retries_only_transient_failures(self):
        now = datetime(2026, 12, 12, 1, tzinfo=timezone.utc)
        dates = window("2026-12-11")
        valid = {"schema_version": SCHEMA, "generated_at": now.isoformat(),
                 "items": [sixteenth() if day == "2026-12-16" else ordo(day) for day in dates]}
        fetch = Mock(side_effect=[HTTPError(None, 503, "Unavailable", {}, None), valid])
        wait = Mock()
        rows = acquire("https://example.fake", dates, get=fetch, now=now, sleep=wait)
        wait.assert_called_once_with(2)
        self.assertEqual(fetch.call_count, 2)
        self.assertTrue(all(row.get("citation") and row["attempts"] == 2 for row in rows))
    def test_rolling_week_and_change_of_edition(self):
        self.assertEqual(window("2026-12-28"), ["2026-12-29", "2026-12-30", "2026-12-31",
                                              "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"])
        old = dict(ordo("2026-11-28"), edition="Ordo 2026",
                   valid_from="2025-11-30", valid_to="2026-11-28")
        self.assertEqual(reading([old], old["date"])[0], "Mt 5,13-16")
        self.assertEqual(reading([ordo("2026-11-29")], "2026-11-29")[0], "Mt 5,13-16")
        self.assertFalse(reading([ordo("2026-11-28")], "2026-11-28")[0])

    def test_reference_must_be_dated_unique_and_complete(self):
        day = "2026-12-13"
        for rows in ([], [ordo(day)] * 2, [ordo(day, "Mt 5,13-16 o Jn 1,1-5")],
                     [dict(ordo(day), variant="")], [dict(ordo(day), scope="otro")]):
            self.assertFalse(reading(rows, day)[0])
        self.assertEqual(reading([ordo(day, "Jn 1,6-8.19-28")], day)[0], "Jn 1,6-8.19-28")
        self.assertEqual(reading([ordo(day, "Jn 18,1 - 19,42")], day)[0], "Jn 18,1 - 19,42")
        guadalupe = dict(ordo("2026-12-12", "Lc 1,39-48"), celebration="Nuestra Señora de Guadalupe")
        result = reading([guadalupe], guadalupe["date"])
        self.assertEqual(result[0], "Lc 1,39-47")
        self.assertIn("1,39-48", result[2]["observation"])

    def test_month_failure_does_not_erase_the_other_month(self):
        dates = ["2026-12-31", "2027-01-01"]
        def fetch(first):
            if first.month == 1:
                raise ValueError("formato")
            return {31: [{"name": "San Silvestre", "source": "https://www.aciprensa.com/santo/1/a"}]}
        results = collect(dates, fetch=fetch)
        self.assertEqual(results[0]["status"], "verificado")
        self.assertEqual(results[1]["status"], "sin_verificar")

    def test_missing_day_in_aci_is_not_an_empty_saint_list(self):
        results = collect(["2027-01-05", "2027-01-06", "2027-01-07"], fetch=lambda _: {
            5: [{"name": "San Ejemplo"}], 7: [{"name": "Santa Ejemplo"}]})
        self.assertEqual([row["status"] for row in results], ["verificado", "sin_verificar", "verificado"])
        self.assertEqual(results[1]["reason"], "aci_fecha_sin_cobertura")
        base = "https://www.aciprensa.com/santos/mes/12"
        broken = '<li><a href="/santo/10/ejemplo">San Ejemplo</a> 12 diciembre</li>'
        with self.assertRaisesRegex(ValueError, "aci_paginacion_incompleta"):
            read_month(date(2026, 12, 1), get=lambda _: broken + f'<a rel="next" href="{base}/p/2">2</a>')

    def test_aci_does_not_turn_unknown_format_or_incomplete_pages_into_absence(self):
        december = date(2026, 12, 1)
        fixture = '<li><a href="/santo/10/ejemplo">San Ejemplo</a> 12 diciembre</li>'
        base = "https://www.aciprensa.com/santos/mes/12"
        for html in ('<main>Portada EWTN</main>', fixture + f'<a href="{base}?page=3">3</a>'):
            with self.assertRaises(ValueError):
                read_month(december, get=lambda _: html)
        with self.assertRaises(ValueError):
            read_month(december, get=lambda url: fixture + f'<a href="{base}?page=2">2</a>' if url == base else "")
        blocked = Mock(side_effect=HTTPError(base, 403, "Forbidden", {}, None))
        result = collect(["2026-12-12", "2026-12-13"], fetch=blocked)
        self.assertEqual(blocked.call_count, 1)
        self.assertEqual([row["reason"] for row in result], ["http_403", "http_403"])

    def inputs(self, day_exists=True):
        dates = window("2026-12-11")
        index = {"evangelios": [{"admin_id": "A", "reference": "Mt 5,13-16"}],
                 "santos": [{"admin_id": "B", "name": "San Juan de la Cruz"}],
                 "coverage": {k: {"complete": True, "expected_total": 1} for k in ("santos", "evangelios")}}
        rows = [sixteenth() if day == "2026-12-16" else ordo(day) for day in dates]
        heading = "13 diciembre, domingo. 3ª Sem. de Adviento, Morado"
        rows[1].update(heading=heading, celebration=heading, season="Tiempo de Adviento")
        return ({"items": rows},
                {"items": [dict(date=day, status="verificado", candidates=[{"name": "San Juan de la Cruz"}])
                           for day in dates]}, index,
                {"items": [dict(date=day, status="presente" if day_exists else "faltante",
                                gospel=["Lucas 7,19-23" if day == "2026-12-16" else "Mateo 5,13-16"] if day_exists else [],
                                saint=["San Juan de la Cruz"] if day_exists else []) for day in dates]})

    def test_ya_asignado_and_all_clear_notification(self):
        inputs = self.inputs()
        self.with_sunday(inputs[2], inputs[3])
        inputs[2]["evangelios"].append({"admin_id": "C", "reference": "Lc 7,19-23"})
        inputs[2]["coverage"]["evangelios"]["expected_total"] = 2
        report = build("2026-12-11", *inputs)
        self.assertEqual({row["status"] for row in report["days"]}, {"ya_asignado"})
        transport = Mock()
        deliver_notice(report, transport)
        self.assertIn("Sin pendientes", transport.call_args.args[0])

    def with_sunday(self, panel, assignments):
        panel["santos"].append(dict(name="III Domingo de Adviento", admin_id="D"))
        panel["coverage"]["santos"]["expected_total"] = len(panel["santos"])
        assignments["items"][1]["saint"] = ["III Domingo de Adviento"]

    def test_remote_check_preserves_the_report_but_fails_on_unavailable_inputs(self):
        script = Path(__file__).resolve().parents[1] / "scripts" / "alarma_operativa.py"
        source, aci, panel, assignments = self.inputs()
        panel["source"] = "panel-readonly-playwright"
        self.with_sunday(panel, assignments)
        for row in source["items"]:
            row["acquisition"] = "browser_run"
        with TemporaryDirectory() as folder:
            def check(ok):
                for key, data in (("ordo", source), ("aci", aci), ("catalogue", panel), ("assignments", assignments)):
                    Path(folder, key + ".json").write_text(json.dumps(data))
                result = subprocess.run([sys.executable, str(script), "--directory", folder,
                                         "--as-of", "2026-12-11", "--check-remote"], capture_output=True, text=True)
                self.assertEqual(result.returncode, 0 if ok else 1, result.stderr)
                self.assertEqual(sum(line.startswith("| 2026-12-") for line in result.stdout.splitlines()), 7)
                self.assertEqual("::error::" in result.stderr, not ok)
            check(True)  # Editorial issues alone do not mean the reader failed.
            panel["coverage"]["santos"]["complete"] = False
            check(False)
            panel["coverage"]["santos"]["complete"] = True
            aci["items"][2]["status"] = "sin_verificar"
            check(False)
            aci["items"][2]["status"] = "verificado"
            aci["items"][1]["status"] = "sin_verificar"
            check(True)  # Sunday's archival lookup does not invalidate a verified template.
            aci["items"][1]["status"] = "verificado"
            source["items"][0]["acquisition"] = "archivo_autorizado"
            check(False)
            source["items"][0]["acquisition"] = "browser_run"
            assignments["items"].pop()
            check(True)
            assignments["items"] = assignments["items"][:3]
            check(True)
            assignments["items"].pop()
            check(False)
            source["items"] = []
            check(False)

    def test_ready_when_absent_but_not_when_interrupted(self):
        inputs = self.inputs(False)
        self.prepare_fields(inputs)
        inputs[3]["items"][1]["status"] = "sin_verificar"
        report = build("2026-12-11", *inputs, author="Monseñor Juan Ejemplo")
        self.assertEqual(report["days"][0]["status"], "listo_para_armar")
        self.assertEqual(report["days"][1]["status"], "sin_verificar")
        transport = Mock()
        deliver_notice(report, transport)
        self.assertIn("Listos para armar", transport.call_args.args[0])
        self.assertIn("Fallos técnicos", transport.call_args.args[0])

    def test_one_verified_saint_suffices_but_missing_alternatives_are_reported(self):
        source, aci, panel, assignments = self.inputs(False)
        self.prepare_fields((source, aci, panel, assignments))
        aci["items"][0]["candidates"].append({"name": "San Alternativo"})
        searches = {"completed_identities": {"santos": ["san alternativo"]}}
        report = build("2026-12-11", source, aci, panel, assignments, searches, author="Monseñor Juan Ejemplo")
        self.assertEqual(report["days"][0]["status"], "listo_para_armar")
        self.assertIn("San Alternativo", notice(report))
        panel["santos"].append({"admin_id": "Z", "name": "San Juan de la Cruz"})
        panel["coverage"]["santos"]["expected_total"] = 2
        report = build("2026-12-11", source, aci, panel, assignments, searches, author="Monseñor Juan Ejemplo")
        self.assertNotEqual(report["days"][0]["status"], "listo_para_armar")

    def prepare_fields(self, inputs):
        source, _, panel, _ = inputs
        heading = "12 diciembre, sábado. 2ª Sem. de Adviento, Feria, Morado"
        source["items"][0].update(heading=heading, celebration=heading, season="Tiempo de Adviento",
                                  acquisition="browser_run")
        panel["evangelios"][0].update(title="Luz del mundo", variant="misa_unica")

    def test_assembly_requires_author_correct_variant_both_records_and_no_existing_day(self):
        for problem in ("autor", "variante", "dia_existente", "sin_santo", "sin_tiempo", "contradiccion"):
            with self.subTest(problem=problem):
                inputs = self.inputs(False)
                self.prepare_fields(inputs)
                source, aci, panel, assignments = inputs
                author = "" if problem == "autor" else "Monseñor Juan Ejemplo"
                if problem == "variante":
                    panel["evangelios"][0]["variant"] = "otra"
                if problem == "dia_existente":
                    assignments["items"][0]["status"] = "presente"
                if problem == "sin_santo":
                    aci["items"][0].update(status="sin_santo_en_aci", candidates=[])
                if problem == "sin_tiempo":
                    del source["items"][0]["season"]
                if problem == "contradiccion":
                    assignments["items"][0]["day_observed"] = True
                report = build("2026-12-11", *inputs, author=author)
                first = report["days"][0]
                self.assertNotIn("proposal", first)
                self.assertNotEqual(first["status"], "listo_para_armar")
                self.assertEqual(first["ordo"]["status"], "verificado")
                self.assertIn("2026-12-12", notice(report))

    def test_full_chain_with_mock_notice_and_no_private_fields_in_actions(self):
        inputs = self.inputs(False)
        self.prepare_fields(inputs)
        inputs[2]["evangelios"][0]["admin_id"] = "id-privado"
        report = build("2026-12-11", *inputs, author="Monseñor Juan Ejemplo")
        day = report["days"][0]
        self.assertEqual(day["proposal"]["title"], "Sábado de la II semana de Adviento")
        panel = FixturePanel(as_of=report["as_of"], catalogue=inputs[2], absent={day["date"]})
        result = simulate(report, panel)
        self.assertEqual(result["days"][0]["status"], "dia_creado")
        mail = Mock()
        deliver_notice(result, mail)
        self.assertIn("Días creados y verificados", mail.call_args.args[0])
        self.assertIn("Luz del mundo (Mt 5,13-16)", mail.call_args.args[0])
        self.assertNotIn("id-privado", mail.call_args.args[0])
        for output in (github_summary(report), github_summary(result)):
            self.assertIn("Browser Run", output)
            self.assertNotIn("id-privado", output)
            self.assertNotIn("Juan Ejemplo", output)
        again = simulate(report, panel)
        self.assertNotIn("Días creados y verificados", notice(again))

    def test_unreadable_identifiers_do_not_invalidate_other_cards_or_prove_absence(self):
        source, aci, panel, assignments = self.inputs(False)
        self.prepare_fields((source, aci, panel, assignments))
        panel["source"] = "panel-readonly-playwright"
        panel["evangelios"].append({"admin_id": "Z", "reference": "", "declared_book": "mateo"})
        panel["coverage"]["evangelios"]["expected_total"] = 2
        panel["santos"][0]["name"] = "San Juan de la Cruz, presbítero"
        panel["santos"].append({"admin_id": "Y", "name": ""})
        panel["coverage"]["santos"]["expected_total"] = 2
        report = build("2026-12-11", source, aci, panel, assignments, author="Monseñor Juan Ejemplo")
        day = report["days"][0]
        self.assertEqual([item["status"] for item in day["catalogue"]], ["encontrado", "encontrado"])
        self.assertEqual(day["status"], "listo_para_armar")
        self.assertEqual(day["proposal"]["saint"], "San Juan de la Cruz, presbítero")
        self.assertFalse(any(day["date"] in issue["dates"] for issue in report["issues"]))
        fixture = FixturePanel("2026-12-11", panel, {day["date"]})
        self.assertEqual(simulate(report, fixture)["days"][0]["status"], "dia_creado")

        source["items"][0]["citation"] = "Mt 5,17-19"
        aci["items"][0]["candidates"] = [{"name": "San Ejemplo"}]
        search = {"completed_identities": {"evangelios": ["mt5,17-19"], "santos": ["san ejemplo"]}}
        day = build("2026-12-11", source, aci, panel, assignments, search)["days"][0]
        self.assertEqual([item["status"] for item in day["catalogue"]], ["sin_verificar", "sin_verificar"])
        self.assertNotIn("proposal", day)

    def test_related_identity_mentions_public_candidate_but_no_private_label(self):
        source, aci, panel, assignments = self.inputs(False)
        aci["items"][0]["candidates"] = [{"name": "San Ejemplo"}]
        panel["santos"][0].update(name="San Ejemplo, nota privada", admin_id="id-interno")
        report = build("2026-12-11", source, aci, panel, assignments)
        for output in (notice(report), github_summary(report)):
            self.assertIn("San Ejemplo", output)
            self.assertNotIn("nota privada", output)
            self.assertNotIn("id-interno", output)
        transport = Mock()
        deliver_notice(build("2026-12-11", {}, {}, {}, {}), transport)
        failed = transport.call_args.args[0]
        self.assertIn("Fallos técnicos", failed)
        self.assertNotIn("Sin pendientes", failed)
        for day in window("2026-12-11"):
            self.assertIn(day, failed)

    def test_gaps_empty_search_duplicates_and_total_failure(self):
        ordo_data, aci, index, assignments = self.inputs(False)
        del ordo_data["items"][1]
        index["evangelios"].append({"admin_id": "D", "reference": "Mt 5,13-16"})
        index["coverage"]["evangelios"]["expected_total"] = 2
        index["santos"] = []
        report = build("2026-12-11", ordo_data, aci, index, assignments, {"santos": []})
        self.assertEqual([item["status"] for item in report["days"][0]["catalogue"]], ["ambiguo", "sin_verificar"])
        self.assertEqual(report["days"][1]["ordo"]["status"], "sin_verificar")
        failed = build("2026-12-11", {}, {}, {}, {})
        self.assertEqual(len(failed["days"]), 7)
        self.assertEqual(failed["verification_status"], "incomplete")
        self.assertTrue(all(day["status"] == "sin_verificar" for day in failed["days"]))
        schema = json.loads((Path(__file__).resolve().parents[1] /
                             "docs/specs/contratos/alarma_operativa.schema.json").read_text())
        self.assertEqual(validate_value(value=failed, schema=schema, root_schema=schema, path="$"), [])

    def test_shared_login_failure_and_interrupted_session_preserve_verified_stages(self):
        source, aci, panel, assignments = self.inputs()
        login = {"attempts": 3, "reason": "login_abrir_formulario_tiempo_agotado"}
        report = build("2026-12-11", source, aci, {}, {},
                       diagnostics={"catalogo": login, "asignaciones": login})
        self.assertEqual({row["stage"] for row in report["issues"]}, {"catalogo", "asignaciones"})
        for issue in report["issues"]:
            self.assertEqual(issue["reason"], login["reason"])
            self.assertEqual(issue["attempts"], 3)
            self.assertEqual(issue["dates"], window("2026-12-11"))
        assignments["items"] = assignments["items"][:1]
        report = build("2026-12-11", source, aci, panel, assignments,
                       diagnostics={"catalogo": {"attempts": 1, "reason": ""},
                                    "panel": {"attempts": 1, "reason": "tiempo_agotado"}})
        self.assertEqual(report["days"][0]["status"], "ya_asignado")
        self.assertTrue(all(row["status"] == "sin_verificar" for row in report["days"][1:]))
        issue = next(row for row in report["issues"] if row["stage"] == "asignaciones")
        self.assertEqual(issue["reason"], "tiempo_agotado")
        self.assertEqual(issue["dates"], window("2026-12-11")[1:])

    def test_directed_search_and_reconciled_inventory_are_required_for_absence(self):
        ordo_data, aci, index, assignments = self.inputs(False)
        index["evangelios"][0]["reference"] = "Mt 5,17-19"
        base = build("2026-12-11", ordo_data, aci, index, assignments)
        self.assertEqual(base["days"][0]["catalogue"][0]["status"], "sin_verificar")
        checked = build("2026-12-11", ordo_data, aci, index, assignments,
                        {"completed_identities": {"evangelios": ["mt5,13-16"]}})
        self.assertEqual(checked["days"][0]["catalogue"][0]["status"], "faltante")
        self.assertIn("Faltantes o ambigüedades confirmados", notice(checked))


if __name__ == "__main__":
    unittest.main()
