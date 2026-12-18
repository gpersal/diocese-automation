from datetime import date, timedelta
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from contextlib import redirect_stdout
from io import StringIO

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_dios_hoy import build_report, editorial_notices, email_pending, email_test, print_github_summary, reference_key
from cec_evangelio_scraper import CEC_RSS_URL
from gmail_alarma import GmailError, SCOPE
from panel_catalog_match import panel_reference_key


AS_OF = "2026-12-09"
TARGETS = [(date.fromisoformat(AS_OF) + timedelta(days=n)).isoformat() for n in (1, 2, 3)]
ORDO = {"items": [{"date": day, "sections": {"Evangelio": "Mt 21, 23-27\nTexto"}} for day in TARGETS]}
ORDO_SNAPSHOT = {"source": "https://web-ordo-colombiano.cec.org.co/inicio", "verified_on": AS_OF, **ORDO}
CEC = {"source": "cec", "items": [{"date": day, "citation_raw": "Mateo 21,23\u201327",
                                   "link": "https://www.cec.org.co/evangelio-diario/ejemplo"} for day in TARGETS]}
ACI = {"items": [{"date": day, "candidates": [{"name": "San Juan de la Cruz"}, {"name": "Santa Ejemplo"}]}
                 for day in TARGETS]}


def panel(evangelios=None, santos=None, complete=True):
    result = {"evangelios": evangelios or [], "santos": santos or []}
    result["coverage"] = {kind: {"complete": complete, "expected_total": len(items)}
                          for kind, items in result.items()}
    return result


class EditorialAlarmTest(unittest.TestCase):
    def test_coverage_is_scoped_to_books_when_missing_row_has_explicit_declaration(self):
        source = {"items": [
            {"date": TARGETS[0], "sections": {"Evangelio": "Lc 1, 39-47"}},
            {"date": TARGETS[1], "sections": {"Evangelio": "Jn 7, 1-2"}},
        ]}
        row = {"admin_id": 12, "reference": "", "declared_book": "juan"}
        index = {**panel([row]), "source": "panel-readonly-playwright"}
        for change, expected in (
            ({}, ("faltante", "sin_verificar")),
            ({"declared_book": ""}, ("sin_verificar", "sin_verificar")),
            ({"declared_book": "lucas"}, ("sin_verificar", "faltante")),
            ({"reference": "?"}, ("sin_verificar", "sin_verificar")),
        ):
            with self.subTest(change=change):
                index["evangelios"] = [{**row, **change}]
                result = build_report(AS_OF, source, ACI, index, window=(1, 2))
                self.assertEqual(tuple(item["status"] for item in result["items"] if item["kind"] == "evangelios"),
                                 expected)
                self.assertFalse(result["inventory"]["evangelios"]["complete"])
        index["evangelios"] = [row]
        index["coverage"]["evangelios"]["complete"] = False
        result = build_report(AS_OF, source, ACI, index, window=(1,))
        self.assertEqual(result["items"][0]["status"], "sin_verificar")

    def test_unreadable_fields_limit_absence_not_observed_identities(self):
        catalogue = panel([{"admin_id": 1, "reference": "Mateo 21, 23-27"},
                           {"admin_id": 2, "reference": "", "declared_book": "mateo"}],
                          [{"admin_id": 3, "name": "San Juan de la Cruz"}, {"admin_id": 4, "name": ""}])
        report = build_report(AS_OF, ORDO, ACI, catalogue)
        self.assertEqual([row["status"] for row in report["items"][:3]],
                         ["encontrado", "encontrado", "sin_verificar"])
        self.assertEqual(report["inventory"]["evangelios"]["reason"], "identificadores_ilegibles")
        self.assertEqual(report["summary"]["verification_status"], "incomplete")
        catalogue["santos"].append({"admin_id": 5, "name": "Santa Ejemplo"})
        catalogue["coverage"]["santos"]["expected_total"] = 3
        matched = build_report(AS_OF, ORDO, ACI, catalogue)
        self.assertTrue(all(row["status"] == "encontrado" for row in matched["items"]))
        self.assertEqual(matched["summary"]["verification_status"], "verified")
        catalogue["evangelios"][1]["admin_id"] = 1
        self.assertEqual(build_report(AS_OF, ORDO, ACI, catalogue)["items"][0]["status"], "sin_verificar")

    def test_one_catalogue_error_keeps_the_other_verified_with_public_diagnostic(self):
        fixture = panel([{"reference": "Mt 21,23-27", "admin_id": 42}])
        fixture["coverage"]["santos"] = {"complete": False, "expected_total": None, "reason": "http_503"}
        fixture["summary"] = {"errors": ["santos:http_503"]}
        report = build_report(AS_OF, ORDO, ACI, fixture)
        self.assertEqual(report["summary"]["verification_status"], "incomplete")
        self.assertEqual(report["inventory"]["santos"]["diagnostic"], "http_503")
        self.assertEqual([row["status"] for row in report["items"][:3]],
                         ["encontrado", "sin_verificar", "sin_verificar"])
        for reason in ("http_503", "https://panel.example.test/?private=1"):
            with self.subTest(reason=reason), patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": "", "GITHUB_OUTPUT": ""}), redirect_stdout(StringIO()) as output:
                fixture["coverage"]["santos"]["reason"] = reason
                print_github_summary(build_report(AS_OF, ORDO, ACI, fixture))
                self.assertEqual("http_503" in output.getvalue(), reason == "http_503")
                self.assertNotIn("private=1", output.getvalue())

        fixture["summary"]["errors"].append("error global")
        self.assertFalse(build_report(AS_OF, ORDO, ACI, fixture)["inventory"]["evangelios"]["complete"])
    def test_exact_citation_and_every_saint(self):
        report = build_report(AS_OF, ORDO, ACI, panel(
            [{"reference": "Mateo 21,23–27", "admin_id": 1}],
            [{"name": "San Juan de la Crúz, presbítero", "admin_id": 2}],
        ))
        self.assertEqual([(r["date"], r["status"]) for r in report["items"]],
                         [(day, status) for day in TARGETS for status in ("encontrado", "encontrado", "faltante")])
        self.assertEqual(report["items"][0]["deadline"], "2026-12-08")

    def test_incomplete_inventory_never_claims_absence(self):
        report = build_report(AS_OF, ORDO, ACI, panel([], [{"name": "San Juan de la Cruz", "admin_id": 2}], False))
        self.assertEqual([(r["status"], r["reason"]) for r in report["items"][:3]],
                         [("sin_verificar", "catalogo_incompleto"),
                          ("sin_verificar", "coincidencia_observada"),
                          ("sin_verificar", "catalogo_incompleto")])
        self.assertEqual(report["items"][1]["admin_ids"], ["2"])
        self.assertEqual(report["summary"], {"verification_status": "incomplete",
                                              "editorial_status": "no_confirmed_issues"})

    def test_targeted_search_exact_match_confirms_presence_not_uniqueness(self):
        partial = panel(complete=False)
        results = {"evangelios": [
            {"reference": "San Mateo 21, 23-27", "admin_id": 101},
            {"reference": "Mt 21, 23-27.29", "admin_id": 103},
        ], "santos": [{"name": "San Juan de la Cruz", "admin_id": 102}]}
        report = build_report(AS_OF, ORDO, ACI, partial, targeted=results)
        self.assertEqual([row["status"] for row in report["items"][:3]],
                         ["presente_sin_unicidad", "presente_sin_unicidad", "sin_verificar"])
        self.assertEqual(report["items"][0]["admin_ids"], ["101"])
        self.assertEqual(report["summary"]["verification_status"], "incomplete")
        self.assertEqual(report["summary"]["editorial_status"], "no_confirmed_issues")

    def test_targeted_saint_search_allows_liturgical_prefix_not_partial_names(self):
        candidates = {"items": [{"date": TARGETS[0], "candidates": [
            {"name": "Fiesta de Nuestra Señora de Guadalupe"},
            {"name": "Fiesta de la Traslación de la Santa Casa de Loreto"},
        ]}]}
        rows = {"santos": [
            {"name": "Nuestra Señora de Guadalupe", "admin_id": 105},
            {"name": "Nuestra Señora de Loreto", "admin_id": 106},
        ]}
        report = build_report(AS_OF, ORDO, candidates, panel(complete=False), targeted=rows)
        self.assertEqual([r["status"] for r in report["items"][1:3]],
                         ["presente_sin_unicidad", "sin_verificar"])

    def test_duplicates_and_nonmatching_titles(self):
        report = build_report(AS_OF, ORDO, ACI, panel(
            [{"reference": "Mt 21, 23-27.29", "admin_id": 1}, {"reference": "Mt 21, 23-28", "admin_id": 2}],
            [{"name": "San Juan de la Cruz", "admin_id": 3}, {"name": "San Juan de la Cruz", "admin_id": 4}],
        ))
        self.assertEqual([r["status"] for r in report["items"][:3]], ["faltante", "ambiguo", "faltante"])
        self.assertEqual(report["inventory"]["santos"]["possible_duplicates"][0]["admin_ids"], ["3", "4"])

    def test_partial_catalogue_can_confirm_ambiguity_but_not_unique_result(self):
        report = build_report(AS_OF, ORDO, ACI, panel(santos=[
            {"name": "San Juan de la Cruz", "admin_id": 3}, {"name": "San Juan de la Cruz", "admin_id": 4},
        ], complete=False))
        row = report["items"][1]
        self.assertEqual((row["status"], row["reason"]), ("ambiguo", "varias_coincidencias"))
        self.assertEqual(report["summary"], {"verification_status": "incomplete", "editorial_status": "needs_review"})

    def test_coverage_counts_unique_ids_even_across_distinct_names(self):
        report = build_report(AS_OF, ORDO, ACI, panel(santos=[
            {"name": "San Ejemplo Uno", "admin_id": 3}, {"name": "Santa Ejemplo Dos", "admin_id": "3"},
        ]))
        self.assertFalse(report["inventory"]["santos"]["complete"])
        self.assertEqual(report["inventory"]["santos"]["reason"], "identidades_no_validas")
        self.assertTrue(all(row["status"] == "sin_verificar" for row in report["items"] if row["kind"] == "santos"))

    def test_optional_saint_and_source_failure(self):
        aci = {"items": [{"date": TARGETS[0], "status": "optional_missing", "candidates": []}]}
        report = build_report(AS_OF, {}, aci, panel())
        self.assertEqual([r["status"] for r in report["items"]],
                         ["sin_verificar", "sin_santo_en_aci"] + ["sin_verificar"] * 4)
        self.assertEqual(report["items"][1]["source"], "aci")
        self.assertEqual(report["items"][2]["reason"], "fuente_no_verificada")
        invalid_aci = {**aci, "summary": {"errors": ["acceso"]}}
        report = build_report(AS_OF, ORDO, invalid_aci, panel())
        self.assertEqual(report["items"][1]["status"], "sin_verificar")

    def test_bad_aci_date_does_not_affect_other_dates(self):
        first, second, third = ACI["items"]
        invalid = {"items": [
            first, first,
            {**second, "candidates": [None], "status": "optional_missing"},
            third, {"candidates": []},
        ]}
        report = build_report(AS_OF, ORDO, invalid, panel())
        self.assertEqual([(row["date"], row["status"]) for row in report["items"] if row["kind"] == "santos"],
                         [(TARGETS[0], "sin_verificar"), (TARGETS[1], "sin_verificar"),
                          (TARGETS[2], "faltante"), (TARGETS[2], "faltante")])

    def test_cli_builds_partial_report_with_bad_inputs_without_leaking_them(self):
        with tempfile.TemporaryDirectory() as root:
            base = Path(root)
            script = Path(__file__).resolve().parents[1] / "scripts" / "alarma_dios_hoy.py"
            report = base / "report.json"
            flags = ["--as-of", AS_OF, "--out", str(report)]
            catalogue = panel([{"reference": "Mt 21,23-27", "admin_id": 21}])
            catalogue["santos"] = [None]
            for key, content in (
                ("ordo", json.dumps(ORDO)), ("santos", json.dumps(ACI)), ("panel", json.dumps(catalogue)),
                ("cec", "{private detail which must not appear"), ("panel-busqueda", "[]"),
            ):
                path = base / (key + ".json")
                path.write_text(content)
                flags.extend([f"--{key}", str(path)])
            result = subprocess.run([sys.executable, str(script), *flags], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("CEC: evidencia JSON ilegible", result.stdout)
            self.assertIn("Panel: lista santos no valida", result.stdout)
            self.assertNotIn("private detail", result.stdout + result.stderr)
            data = json.loads(report.read_text())
            self.assertEqual(data["summary"]["verification_status"], "incomplete")
            self.assertTrue(all(row["status"] == "encontrado" for row in data["items"] if row["kind"] == "evangelios"))
            self.assertTrue(all(row["status"] == "sin_verificar" for row in data["items"] if row["kind"] == "santos"))
            check = subprocess.run([sys.executable, str(script), "--github-summary", str(report)],
                                   capture_output=True, text=True)
            self.assertEqual(check.returncode, 0, check.stdout + check.stderr)

    def test_snapshot_only_fills_dates_missing_from_live_ordo(self):
        snapshot = {**ORDO_SNAPSHOT, "items": [*ORDO["items"], {"date": "2026-12-13", "sections": {"Evangelio": "Jn 1, 6-8"}}]}
        live = {"items": [{"date": TARGETS[0], "sections": {"Evangelio": "Mt 11, 11-15"}}]}
        report = build_report(AS_OF, live, ACI, panel(), ordo_snapshot=snapshot)
        gospels = [(row["date"], row["identity"]) for row in report["items"] if row["kind"] == "evangelios"]
        self.assertEqual(gospels, list(zip(TARGETS, ["Mt 11, 11-15", "Mt 21, 23-27", "Mt 21, 23-27"])))
        self.assertEqual([r["source"] for r in report["items"] if r["kind"] == "evangelios"],
                         ["ordo", "ordo_snapshot", "ordo_snapshot"])

    def test_cec_requires_exact_citation_and_evidence_for_the_same_date(self):
        cec = {**CEC, "items": [CEC["items"][0], {**CEC["items"][1], "citation_raw": "Mt 21,23-27a"}, CEC["items"][2]]}
        snapshot = {**ORDO_SNAPSHOT, "items": ORDO["items"][:2]}
        report = build_report(AS_OF, {}, ACI, panel(), ordo_snapshot=snapshot, cec=cec)
        gospels = [row for row in report["items"] if row["kind"] == "evangelios"]
        self.assertEqual([(row["source"], row["reason"], row["status"]) for row in gospels], [
            ("cec_corroborada", "ausencia_confirmada", "faltante"),
            ("no_verificada", "cec_cita_discrepante", "sin_verificar"),
            ("no_verificada", "cec_sin_referencia_oficial", "sin_verificar"),
        ])
        self.assertEqual(gospels[0]["reference_evidence"], {"official_source": ORDO_SNAPSHOT["source"],
                         "verified_on": AS_OF, "cec_article": CEC["items"][0]["link"]})
        self.assertEqual(report["summary"]["verification_status"], "incomplete")

    def test_stale_or_unofficial_snapshot_cannot_verify_cec(self):
        for snapshot in ({**ORDO_SNAPSHOT, "verified_on": "2026-12-08"},
                         {**ORDO_SNAPSHOT, "source": "https://example.test"},
                         {**ORDO_SNAPSHOT, "items": [*ORDO["items"], ORDO["items"][0]]}):
            with self.subTest(snapshot=snapshot):
                report = build_report(AS_OF, {}, ACI, panel(), ordo_snapshot=snapshot, cec=CEC)
                self.assertEqual(report["items"][0]["reason"], "cec_sin_referencia_oficial")

    def test_live_ordo_has_priority_and_bad_cec_data_are_not_trusted(self):
        cec = {**CEC, "items": [*CEC["items"], CEC["items"][0]]}
        verified = build_report(AS_OF, ORDO, ACI, panel(), ordo_snapshot=ORDO_SNAPSHOT, cec=cec)
        self.assertEqual(verified["items"][0]["source"], "ordo")
        for cec in (cec, {**CEC, "items": [{**CEC["items"][0], "link": "https://example.test/evangelio-diario/ejemplo"}]}):
            report = build_report(AS_OF, {}, ACI, panel(), ordo_snapshot=ORDO_SNAPSHOT, cec=cec)
            self.assertEqual(report["items"][0]["reason"], "cec_datos_no_validos")

    def test_official_cec_entry_can_verify_a_date_without_manual_ordo(self):
        row = {**CEC["items"][0],
               "title": "10 de Diciembre del 2026| Lectura del santo Evangelio según San Mateo Mt 21, 23-27"}
        payload = {"source": "cec", "rss": CEC_RSS_URL, "items": [row]}
        report = build_report(AS_OF, {}, ACI, panel(), window=(1,), cec=payload)
        gospel = report["items"][0]
        self.assertEqual((gospel["source"], gospel["status"]), ("cec_oficial", "faltante"))
        self.assertEqual(gospel["reference_evidence"], {"official_source": CEC_RSS_URL, "verified_on": AS_OF,
                                                       "cec_article": row["link"]})
        self.assertEqual(report["summary"]["verification_status"], "verified")
        self.assertEqual(editorial_notices(report)[0]["identity"], row["citation_raw"])

        for title in (row["title"].replace("del 2026", ""), row["title"].replace("10 de", "09 de"),
                      row["title"].replace("San Mateo", "San Lucas"), row["title"] + " / Mt 21, 28-32",
                      row["title"] + ".29"):
            with self.subTest(title=title):
                invalid = {**payload, "items": [{**row, "title": title}]}
                denied = build_report(AS_OF, {}, ACI, panel(), window=(1,), cec=invalid)["items"][0]
                self.assertEqual((denied["source"], denied["status"]), ("no_verificada", "sin_verificar"))

        for invalid in ({**payload, "rss": "https://example.test/feed"}, {**payload, "items": [row, row]}):
            denied = build_report(AS_OF, {}, ACI, panel(), window=(1,), cec=invalid)["items"][0]
            self.assertEqual(denied["status"], "sin_verificar")

        different = {**ORDO_SNAPSHOT, "items": [{"date": TARGETS[0], "sections": {"Evangelio": "Lc 1, 39-47"}}]}
        disputed = build_report(AS_OF, {}, ACI, panel(), window=(1,), cec=payload, ordo_snapshot=different)
        self.assertEqual(disputed["items"][0]["reason"], "cec_cita_discrepante")
        unresolved_ordo = {"items": [{"date": TARGETS[0], "sections": {"Evangelio": "Dos formas de la lectura"}}]}
        disputed = build_report(AS_OF, unresolved_ordo, ACI, panel(), window=(1,), cec=payload)
        self.assertEqual(disputed["items"][0]["status"], "sin_verificar")

    def test_summary_schema_accepts_official_cec_provenance(self):
        row = {**CEC["items"][0],
               "title": "10 de Diciembre del 2026| Lectura del santo Evangelio según San Mateo Mt 21, 23-27"}
        report = build_report(AS_OF, {}, ACI, panel(), window=(1,),
                              cec={"source": "cec", "rss": CEC_RSS_URL, "items": [row]})
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "report.json"
            path.write_text(json.dumps(report), encoding="utf-8")
            script = Path(__file__).resolve().parents[1] / "scripts" / "alarma_dios_hoy.py"
            result = subprocess.run([sys.executable, str(script),
                                     "--github-summary", str(path)],
                                    capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("cec_oficial", result.stdout)

    def test_cli_workflow_summary_distinguishes_editorial_and_technical_outcomes(self):
        private_id = 983472192
        catalogue = panel([{"reference": "Mt 21,23-27", "admin_id": private_id}])
        for aci, expected_status, expect_notices in [
            (ACI, "verified", True), ({}, "incomplete", False),
        ]:
            with self.subTest(status=expected_status), tempfile.TemporaryDirectory() as tmp:
                base = Path(tmp)
                script = Path(__file__).resolve().parents[1] / "scripts" / "alarma_dios_hoy.py"
                inputs = []
                for flag, data in [("ordo", ORDO), ("santos", aci), ("panel", catalogue)]:
                    path = base / f"{flag}.json"
                    path.write_text(json.dumps(data))
                    inputs.extend((f"--{flag}", str(path)))
                report = base / "report.json"
                process = subprocess.run([sys.executable, str(script), "--as-of", AS_OF, *inputs,
                                          "--out", str(report)], capture_output=True, text=True)
                self.assertEqual(process.returncode, 0, process.stderr)
                summary, output = base / "summary.md", base / "github-output"
                result = subprocess.run([sys.executable, str(script), "--github-summary", str(report)],
                                        env={**os.environ, "GITHUB_STEP_SUMMARY": str(summary), "GITHUB_OUTPUT": str(output)},
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                public = summary.read_text()
                for day in TARGETS:
                    self.assertIn(day, public)
                self.assertIn(expected_status, public)
                self.assertNotIn(str(private_id), public)
                values = dict(line.split("=", 1) for line in output.read_text().splitlines())
                self.assertEqual(values["verification_status"], expected_status)
                if expect_notices:
                    notices = json.loads(values["avisos"])["items"]
                    self.assertEqual(len(notices), 6)
                    self.assertTrue(all(row["status"] == "faltante" and "admin_ids" not in row for row in notices))
                else:
                    self.assertIn("fuente_no_verificada", public)
                    self.assertNotIn("avisos", values)

    def test_cli_validates_cec_fallback_and_omits_the_discrepant_date_from_notices(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            script = Path(__file__).resolve().parents[1] / "scripts" / "alarma_dios_hoy.py"
            report = base / "report.json"
            cec = {**CEC, "items": [{**CEC["items"][0], "citation_raw": "Mt 21,23-27a"}, *CEC["items"][1:]]}
            cmd = [sys.executable, str(script), "--as-of", AS_OF, "--out", str(report)]
            for key, data in (("ordo", {}), ("santos", ACI), ("panel", panel()),
                              ("ordo-snapshot", ORDO_SNAPSHOT), ("cec", cec)):
                path = base / (key + ".json")
                path.write_text(json.dumps(data))
                cmd.extend(("--" + key, str(path)))
            subprocess.run(cmd, check=True, capture_output=True)
            flags = base / "github-output"
            result = subprocess.run([sys.executable, str(script), "--github-summary", str(report)],
                                    env={**os.environ, "GITHUB_OUTPUT": str(flags), "GITHUB_STEP_SUMMARY": ""},
                                    capture_output=True, text=True, check=True)
            self.assertIn("cec_cita_discrepante", result.stdout)
            self.assertIn("cec_corroborada", result.stdout)
            self.assertNotIn("https://www.cec.org.co/evangelio-diario/ejemplo", result.stdout)
            outputs = dict(line.split("=", 1) for line in flags.read_text().splitlines())
            self.assertEqual(outputs["verification_status"], "incomplete")
            notices = json.loads(outputs["avisos"])["items"]
            self.assertEqual([row["date"] for row in notices if row["kind"] == "evangelios"], TARGETS[1:])

    def test_reference_cannot_match_truncated_prefix(self):
        self.assertEqual(reference_key("Jn 1, 1-5.9-14"), "jn1,1-5.9-14")
        self.assertEqual(reference_key("Jn 1, 1-5a"), "jn1,1-5a")
        self.assertEqual(reference_key("Jn 1, 1-5 o 1-9"), "")

    def test_saint_related_name_is_not_a_missing_notice_even_with_complete_catalogue(self):
        aci = {"items": [{"date": TARGETS[0], "candidates": [
            {"name": "Fiesta de Nuestra Señora de Guadalupe"},
            {"name": "Santa Maravillas de Jesús"},
        ]}]}
        report = build_report(AS_OF, ORDO, aci, panel(
            [{"reference": "Mt 21,23-27", "admin_id": 1}],
            [{"name": "La Virgen de Guadalupe, patrona de América", "admin_id": 2},
             {"name": "Santa Maravillas de María", "admin_id": 3}],
        ), window=(1,))
        related, absent = report["items"][1:]
        self.assertEqual((related["status"], related["reason"], related["admin_ids"]),
                         ("sin_verificar", "ficha_relacionada", []))
        self.assertEqual(absent["status"], "faltante")
        self.assertEqual(report["summary"]["verification_status"], "incomplete")
        self.assertEqual([row["identity"] for row in editorial_notices(report)], ["Santa Maravillas de Jesús"])

    def test_targeted_exact_saint_missing_from_complete_index_is_inconsistent(self):
        report = build_report(AS_OF, ORDO, ACI, panel(), window=(1,),
                              targeted={"santos": [{"name": "San Juan de la Cruz", "admin_id": 3}]})
        row = report["items"][1]
        self.assertEqual((row["status"], row["reason"]), ("sin_verificar", "inventario_discrepante"))

    def test_advance_fixture_uses_only_verified_local_aliases(self):
        ordo = {"items": [{"date": TARGETS[0], "sections": {"Evangelio": "Mt 11, 11-15"}}]}
        aci = {"items": [{"date": TARGETS[0], "candidates": [
            {"name": "Fiesta de la Traslación de la Santa Casa de Loreto"},
        ]}]}
        targeted = {
            "evangelios": [{"reference": "Mateo 11, 11-15 - Adviento", "admin_id": 1},
                           {"reference": "Mateo 11, 11-15.16 - Adviento", "admin_id": 2}],
            "santos": [{"name": "La Santa Casa de Loreto", "admin_id": 3},
                       {"name": "Nuestra Señora de Loreto", "admin_id": 4}],
        }
        report = build_report(AS_OF, ordo, aci, panel(complete=False), window=(1,), targeted=targeted)
        self.assertEqual([(row["status"], row["admin_ids"]) for row in report["items"]],
                         [("presente_sin_unicidad", ["1"]), ("presente_sin_unicidad", ["3"])])
        self.assertEqual(panel_reference_key("Mateo 11, 11-15 o 11, 16-19 - Adviento"), "")
        self.assertEqual(panel_reference_key("Mateo 11, 11-15 - formulario alternativo"), "")
        self.assertEqual(reference_key("Mateo 11, 11-15 - Adviento"), "")

    @patch.dict("os.environ", {"ALARMA_GMAIL_CLIENT_ID": "client", "ALARMA_GMAIL_CLIENT_SECRET": "test",
                              "ALARMA_GMAIL_REFRESH_TOKEN": "refresh", "ALARMA_EMAIL_FROM": "from@example.org",
                              "ALARMA_EMAIL_TO": "to@example.org"})
    @patch("alarma_dios_hoy.send_email")
    def test_successful_delivery_is_recorded_for_rerun(self, send):
        report = build_report(AS_OF, ORDO, ACI, panel())
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            self.assertEqual(email_pending(report, state), "enviado")
            self.assertEqual(email_pending(report, state), "sin_avisos_nuevos")
            send.assert_called_once()

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email", side_effect=[GmailError("Proveedor no disponible"), None])
    def test_failed_delivery_can_be_retried_and_skips_technical_failures(self, send, settings):
        report = build_report(AS_OF, {}, ACI, panel())
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            with self.assertRaises(GmailError):
                email_pending(report, state)
            self.assertFalse(state.exists())
            self.assertEqual(email_pending(report, state), "enviado")
            self.assertEqual(email_pending(report, state), "sin_avisos_nuevos")
            self.assertEqual(send.call_args_list[0], send.call_args_list[1])
            self.assertNotIn("sin_verificar", send.call_args.args[2])

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email", side_effect=[GmailError("Proveedor no disponible"), None])
    def test_diagnostic_without_editorial_notices_is_retried_and_deduplicated(self, send, settings):
        report = {"as_of": AS_OF, "items": []}
        technical = {"stages": {"Ordo": "failure", "Informe": "success", "Panel": "private-log"},
                     "run_url": "https://github.com/example/repo/actions/runs/123"}
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            with self.assertRaises(GmailError):
                email_pending(report, state, technical)
            self.assertFalse(state.exists())
            self.assertEqual(email_pending(report, state, technical), "enviado")
            self.assertEqual(email_pending(report, state, technical), "sin_avisos_nuevos")
            self.assertEqual(send.call_count, 2)
            _, subject, body = send.call_args.args
            self.assertIn("Revision incompleta", subject)
            self.assertIn("Ordo: fallo", body)
            self.assertIn("Panel: sin resultado", body)
            self.assertIn(technical["run_url"], body)
            self.assertNotIn("private-log", body)

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email")
    def test_diagnostic_uses_public_fields_from_summary_for_each_requested_date(self, send, settings):
        report = build_report(AS_OF, {}, ACI, panel(santos=[
            {"name": "San Juan de la Cruz", "admin_id": "SECRET-PANEL-ID"},
        ], complete=False))
        report["inventory"]["santos"]["diagnostic"] = "no_new_records"
        with tempfile.TemporaryDirectory() as tmp, redirect_stdout(StringIO()):
            root = Path(tmp)
            with patch.dict(os.environ, {"GITHUB_OUTPUT": str(root / "outputs"), "GITHUB_STEP_SUMMARY": ""}):
                print_github_summary(report)
            flags = dict(line.split("=", 1) for line in (root / "outputs").read_text().splitlines())
            self.assertNotIn("avisos", flags)
            details = json.loads(flags["detalle_tecnico"])
            self.assertNotIn("SECRET-PANEL-ID", flags["detalle_tecnico"])
            self.assertNotIn("San Juan de la Cruz", flags["detalle_tecnico"])
            technical = {
                "details": details, "days": 3,
                "stages": {"Ordo": {"outcome": "failure", "attempts": 1, "reason": "http_403"},
                           "Panel": {"outcome": "failure", "attempts": 1,
                                     "reason": "inicio_sesion_no_confirmado:private_flag"}},
            }
            self.assertEqual(email_pending({"as_of": AS_OF, "items": []}, root / "sent.json", technical), "enviado")
            _, _, body = send.call_args.args
            self.assertIn("Ordo: fallo (1/3 intentos; http_403)", body)
            self.assertIn(f"Ventana solicitada (Bogota): {TARGETS[0]} a {TARGETS[-1]}", body)
            for day in TARGETS:
                self.assertIn(f"{day} | evangelios: 1 por revisar", body)
                self.assertIn(f"{day} | santos: 1 por revisar (catalogo sin cobertura acreditada)", body)
            self.assertIn("Catalogo de santos: cobertura no acreditada (no_new_records)", body)
            self.assertNotIn("private_flag", body)
            self.assertNotIn("SECRET-PANEL-ID", body)

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email")
    def test_diagnostic_without_valid_report_keeps_requested_window(self, send, settings):
        with tempfile.TemporaryDirectory() as tmp:
            email_pending({"as_of": AS_OF, "items": []}, Path(tmp) / "sent.json",
                          {"days": 1, "stages": {"Informe": "failure"}, "details": {"window": TARGETS}})
            _, _, body = send.call_args.args
            self.assertIn(f"Ventana solicitada (Bogota): {TARGETS[0]} a {TARGETS[0]}", body)
            self.assertIn("No se pudo validar el detalle por fecha", body)
            self.assertNotIn(TARGETS[1], body)

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email", side_effect=GmailError("Respuesta incierta", unconfirmed=True))
    def test_ambiguous_delivery_is_not_resent_on_rerun(self, send, settings):
        report = build_report(AS_OF, ORDO, ACI, panel())
        technical = {"stages": {}}
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            with self.assertRaisesRegex(GmailError, "Respuesta incierta"):
                email_pending(report, state, technical)
            receipts = json.loads(state.read_text())
            self.assertGreater(len(receipts), 1)
            self.assertTrue(all(key.startswith("unconfirmed:") for key in receipts))
            with self.assertRaisesRegex(GmailError, "Comprueba el buzon"):
                email_pending(report, state, technical)
            send.assert_called_once()

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("gmail_alarma.send_email")
    def test_explicit_delivery_test_uses_generic_body(self, send, settings):
        self.assertEqual(email_test(), "prueba_enviada")
        send.assert_called_once()
        self.assertIn("Prueba de correo", send.call_args.args[1])

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email")
    def test_complete_empty_review_can_send_exactly_one_confirmation_per_window(self, send, settings):
        report = {"as_of": AS_OF, "items": []}
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            self.assertEqual(email_pending(report, state), "sin_avisos_nuevos")
            send.assert_not_called()
            self.assertEqual(email_pending(report, state, clear_days=3), "enviado")
            self.assertEqual(email_pending(report, state, clear_days=3), "sin_avisos_nuevos")
            send.assert_called_once()
            _, subject, body = send.call_args.args
            self.assertIn("Revision sin pendientes", subject)
            self.assertIn(f"{TARGETS[0]} a {TARGETS[2]}", body)
            self.assertEqual(email_pending(report, state, clear_days=1), "enviado")
            self.assertEqual(send.call_count, 2)

    @patch("alarma_dios_hoy.gmail_settings", return_value=("client", "secret", "refresh", "sender", "recipient"))
    @patch("alarma_dios_hoy.send_email")
    def test_incomplete_report_never_sends_a_clear_confirmation(self, send, settings):
        with tempfile.TemporaryDirectory() as tmp:
            state = Path(tmp) / "sent.json"
            email_pending({"as_of": AS_OF, "items": []}, state, technical={"days": 3}, clear_days=3)
            self.assertIn("Revision incompleta", send.call_args.args[1])
            self.assertFalse(any(key.startswith("clear:") for key in json.loads(state.read_text())))

    @patch("alarma_dios_hoy.gmail_settings", return_value=None)
    def test_explicit_delivery_test_requires_configuration(self, settings):
        with self.assertRaisesRegex(GmailError, "Falta configurar Gmail OAuth"):
            email_test()

    @patch("gmail_alarma.post_json", side_effect=[{"access_token": "short_lived", "scope": SCOPE}, {"id": "message"}])
    def test_gmail_requests_send_only_scope_and_only_calls_send(self, post):
        from gmail_alarma import send_email, SEND_URL, TOKEN_URL

        send_email(("id", "secret", "refresh", "from@example.org", "to@example.org"), "Dios Hoy", "Prueba")
        refresh_request, send_request = [call.args[0] for call in post.call_args_list]
        self.assertEqual(refresh_request.full_url, TOKEN_URL)
        self.assertIn(b"gmail.send", refresh_request.data)
        self.assertEqual(send_request.full_url, SEND_URL)
        self.assertEqual(send_request.get_header("Authorization"), "Bearer short_lived")

    @patch("gmail_alarma.post_json", return_value={"access_token": "short_lived", "scope": SCOPE + " https://mail.google.com/"})
    def test_gmail_refuses_an_overly_broad_token(self, post):
        from gmail_alarma import send_email

        with self.assertRaisesRegex(GmailError, "exclusivo"):
            send_email(("id", "secret", "refresh", "from@example.org", "to@example.org"), "Alarma", "Prueba")
        post.assert_called_once()


if __name__ == "__main__":
    unittest.main()
