import io
import json
import os
import sys
import unittest
from contextlib import redirect_stdout
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_armado import FixturePanel, simulate
from alarma_entrega import email_week, message
from alarma_correo_html import card, render
from alarma_operativa import build, github_summary, main, verified_dates, window
from alarma_ordo import ORIGIN, reading
from alarma_revision import preview_paths, preview_summary, save, send
from test_alarma_liturgia import fixture

ADVENT = ("2026-12-20", "Tiempo de Adviento", "20 diciembre, domingo. 4ª Sem. de Adviento, Morado")
LENT = ("2026-03-01", "Tiempo de Cuaresma", "1 marzo, domingo. II Dom. de Cuaresma, Morado")
ORDINARY = ("2026-01-14", "I Tiempo Ordinario", "14 enero, miércoles. I Sem. del TO, Feria, Verde")
ORDINARY2 = ("2026-06-14", "II Tiempo Ordinario", "14 junio, domingo. XI Sem. del Tiempo Ordinario, Verde")
LUKE = ["Lucas 1, 26-38 - Cuaresma", "Lucas 1, 26-38 - Adviento"]
MATTHEW = ["Mateo 5, 17-19 - Tiempo Ordinario", "Mateo 5, 17-19 - Cuaresma"]


def inputs(season=ADVENT, references=LUKE, citation="Lc 1,26-38", assigned=None):
    target, name, heading = season
    base = (date.fromisoformat(target) - timedelta(days=1)).isoformat()
    row = dict(fixture(target, name, heading), date=target, citation=citation, variant="misa_unica",
               scope="Colombia", source=ORIGIN + "/liturgico", detail=ORIGIN + "/detalle-dia-liturgico",
               extracted_at=base + "T12:00:00-05:00")
    index = {"source": "panel-readonly-playwright",
             "evangelios": [dict(admin_id=f"privado-{i}", title="Una ilustración", reference=ref,
                                 variant="misa_unica", reference_literal=True, preview="data:image/jpeg;base64,QUJD")
                            for i, ref in enumerate(references)],
             "santos": [dict(name="San Ejemplo", admin_id="privado-santo")],
             "coverage": {"evangelios": dict(complete=True, expected_total=len(references)),
                          "santos": dict(complete=True, expected_total=1)}}
    assignment = dict(date=target, status="presente" if assigned else "faltante",
                      gospel=[assigned] if assigned else [], saint=["San Ejemplo"] if assigned else [])
    template = {ADVENT:"IV Domingo de Adviento", LENT:"Domingo de Cuaresma",
                ORDINARY2:"Domingo del Tiempo Ordinario"}.get(season)
    if template:
        index["santos"].append(dict(name=template, admin_id="plantilla"))
        index["coverage"]["santos"]["expected_total"] = 2
        if assigned:
            assignment["saint"] = [template]
    return (base, {"items": [row]}, {"items": [dict(date=target, status="verificado",
            candidates=[dict(name="San Ejemplo")])]}, index, {"items": [assignment]})


def review(*args, author="Monseñor Juan Ejemplo"):
    days = []
    report = build(*args, author=author, reviews=days)
    return report, days


class PrivateReview(unittest.TestCase):
    def christmas(self, *templates):
        args = inputs(("2026-12-25", "Tiempo de Navidad",
                       "25 de diciembre, viernes. EN EL DÍA DE LA SOLEMNIDAD, Solemnidad, Blanco"),
                      ["Juan 1, 1-18", "Juan 1, 1-5.9-14"], "Jn 1,1-18")
        args[1]["items"][0].update(mass="del_dia", reading_form="larga", acquisition="browser_run",
                                    summary_citation="Jn 1,1-18 (forma larga) o Jn 1,1-5.9-14 (forma breve)")
        panel = args[3]
        panel["santos"].extend(dict(name=name, admin_id=f"imagen-{i}") for i, name in enumerate(templates))
        panel["coverage"]["santos"]["expected_total"] = len(panel["santos"])
        return args

    def test_becket_aci_role_does_not_hide_surname(self):
        args = inputs(("2026-12-29", "Tiempo de Navidad",
                       "29 de diciembre, martes. Día 5° Octava de Navidad, Feria, Blanco"),
                      ["Lucas 2, 22-35"], "Lc 2,22-35")
        args[2]["items"][0]["candidates"] = [{"name": "SANTO TOMAS BECKET, Arzobispo y Mártir"}]
        for name, expected in (("Santo Tomás Becket", "encontrado"), ("Santo Tomás de Aquino", "sin_verificar")):
            args[3]["santos"][0]["name"] = name
            items = review(*args)[0]["days"][0]["catalogue"]
            self.assertEqual([x["status"] for x in items if x["kind"] == "santos"], [expected])

    def test_christmas_uses_long_form_and_template_never_a_person(self):
        for name in ("Navidad", "Natividad", "Navidad del Señor", "Natividad del Señor", "Solemnidad de la Natividad del Señor",
                     "Fiesta de la Natividad de Nuestro Señor Jesucristo"):
            with self.subTest(name=name):
                args = self.christmas(name)
                report, private = review(*args)
                day = report["days"][0]
                self.assertEqual(day["proposal"]["gospel"], "Juan 1, 1-18")
                self.assertEqual(day["proposal"]["saint"], name)
                self.assertEqual(day["proposal"]["title"], "Solemnidad de la Natividad del Señor")
                self.assertEqual(day["proposal"]["color"], "Blanco")
                self.assertEqual(private[0]["reasons"], [])
                self.assertIn(day["date"], verified_dates(report, args[3]))
                self.assertEqual(day["future_saints"][0]["identity"], "San Ejemplo")
                panel = FixturePanel(args[0], args[3], {day["date"]})
                self.assertEqual(simulate(report, panel)["days"][0]["status"], "dia_creado")
                for text in (message(report), card(email_week(report)["days"][0]), github_summary(report)):
                    self.assertIn("forma larga", text)
                    self.assertIn("Plantilla de Navidad", text)
                    self.assertNotIn("Plantilla dominical", text.split("2026-12-26")[0])
                args[4]["items"][0].update(status="presente", gospel=["Juan 1, 1-18"], saint=[name])
                self.assertEqual(review(*args)[0]["days"][0]["status"], "ya_asignado")
                args[4]["items"][0]["saint"] = ["San Ejemplo"]
                self.assertEqual(review(*args)[0]["days"][0]["assignment"]["comparison"]["santo"], "no_coincide")

    def test_christmas_reports_missing_only_after_search_and_does_not_choose_between_designs(self):
        args = self.christmas("Domingo de Navidad")
        self.assertEqual(review(*args)[0]["days"][0]["catalogue"][1]["status"], "sin_verificar")
        report, private = review(*args, {"completed_identities":{"santos":["navidad del senor"]}})
        self.assertEqual(report["days"][0]["catalogue"][1]["status"], "faltante")
        self.assertIn("plantilla de navidad | Navidad del Señor | faltante", message(report))
        self.assertIsNone(private[0]["saint"])
        self.assertNotIn("proposal", report["days"][0])
        duplicate = review(*self.christmas("Navidad", "Natividad del Señor"))[0]["days"][0]
        self.assertEqual(duplicate["catalogue"][1]["status"], "ambiguo")
        self.assertNotIn("proposal", duplicate)

    def test_christmas_refuses_unconfirmed_mass_wrong_form_or_wrong_day(self):
        row = self.christmas()[1]["items"][0]
        for changes in (dict(heading="25 diciembre, viernes. Vigilia, Blanco"), dict(celebration="Otro"),
                        dict(mass="aurora"), dict(citation="Jn 1,1-5.9-14"), dict(season="Tiempo de Adviento"),
                        dict(reading_form="breve"), dict(summary_citation="Jn 1,1-18 (forma larga)"),
                        dict(summary_citation="Jn 1,1-18 (forma breve) o Jn 1,1-5.9-14 (forma larga)")):
            with self.subTest(changes=changes):
                self.assertFalse(reading([row | changes], row["date"])[0])

    def test_sunday_uses_template_and_checks_saint_for_later_years(self):
        args = inputs()
        args[2]["items"][0]["candidates"] = [{"name":"Santo Domingo de Silos"}]
        args[3]["santos"][0]["name"] = "Santo Domingo de Silos"
        args[3]["santos"][1]["name"] = "Cuarto Domingo de Adviento"
        report, private = review(*args)
        day = report["days"][0]
        self.assertEqual(day["proposal"]["saint_id"], "plantilla")
        self.assertEqual(day["future_saints"][0]["status"], "encontrado")
        self.assertEqual(private[0]["saint"]["name"], "Cuarto Domingo de Adviento")
        self.assertEqual(len(private[0]["saints"]), 1)
        for text in (message(report), card(email_week(report)["days"][0])):
            for label in ("Plantilla dominical", "IV Domingo de Adviento", "otros años", "Santo Domingo de Silos"):
                self.assertIn(label, text)
            self.assertNotIn("privado-", text)
        args[4]["items"][0].update(status="presente", gospel=[LUKE[1]], saint=["Santo Domingo de Silos"])
        self.assertEqual(review(*args)[0]["days"][0]["assignment"]["comparison"]["santo"], "no_coincide")
        args[4]["items"][0]["saint"] = ["Cuarto Domingo de Adviento"]
        self.assertEqual(review(*args)[0]["days"][0]["status"], "ya_asignado")

    def test_wrong_sunday_or_duplicate_does_not_allow_substitution(self):
        args = inputs()
        panel = args[3]
        panel["santos"][1]["name"] = "III Domingo de Adviento"
        report, private = review(*args, {"completed_identities":{"santos":["iv domingo de adviento"]}})
        self.assertIn("plantilla dominical | IV Domingo de Adviento | faltante", message(report))
        self.assertNotIn("proposal", report["days"][0])
        self.assertIsNone(private[0]["saint"])
        for n, name in enumerate(("Domingo IV de Adviento", "4 Domingo de Adviento")):
            panel["santos"].append(dict(name=name,admin_id=f"d{n}"))
        panel["coverage"]["santos"]["expected_total"] = 4
        report, private = review(*args)
        self.assertEqual(report["days"][0]["catalogue"][1]["status"], "ambiguo")
        self.assertIsNone(private[0]["saint"])
        self.assertNotIn("proposal", report["days"][0])

    def test_sunday_archive_does_not_block_template_or_leak_into_proposal(self):
        args = inputs()
        args[2]["items"][0]["candidates"] = [{"name":"San Ausente"}]
        report, private = review(*args, {"completed_identities":{"santos":["san ausente"]}})
        day = report["days"][0]
        self.assertEqual(day["future_saints"][0]["status"], "faltante")
        self.assertEqual(day["proposal"]["saint_id"], "plantilla")
        self.assertEqual(private[0]["reasons"], [])
        self.assertNotIn("santos | San Ausente", message(report))
        self.assertIn("San Ausente | Panel: faltante", message(report))

    def test_explicit_seasons_preserve_literals_and_select_by_time_not_order(self):
        for season, refs, citation, expected in [
            (ADVENT, LUKE, "Lc 1,26-38", LUKE[1]), (LENT, LUKE, "Lc 1,26-38", LUKE[0]),
            (ORDINARY, MATTHEW, "Mt 5,17-19", MATTHEW[0]), (ORDINARY2, MATTHEW, "Mt 5,17-19", MATTHEW[0]),
            (LENT, MATTHEW, "Mt 5,17-19", MATTHEW[1]),
        ]:
            for order in [refs, refs[::-1]]:
                with self.subTest(season=season, order=order):
                    args = inputs(season, order, citation)
                    report, days = review(*args)
                    self.assertEqual(len(days), 7)
                    self.assertEqual(days[0]["reasons"], [])
                    self.assertTrue(days[0]["seasonal"])
                    self.assertEqual([o["reference"] for o in days[0]["options"]], [expected])
                    self.assertEqual(report["days"][0]["proposal"]["gospel"], expected)
                    self.assertIn(season[1], message(report))
                    panel = FixturePanel(args[0], args[3], {season[0]})
                    self.assertEqual(simulate(report, panel)["days"][0]["status"], "dia_creado", season[1])
                    self.assertEqual(panel.days[season[0]]["gospel_id"], "privado-" + str(order.index(expected)))

    def test_other_season_and_incomplete_assignments_do_not_pass(self):
        for ref, comparison in [(LUKE[0], "no_coincide"), ("Lc 1,26-38", "sin_verificar"),
                                (LUKE[1], "coincide")]:
            report, days = review(*inputs(assigned=ref))
            self.assertEqual(report["days"][0]["assignment"]["comparison"]["evangelio"], comparison)
            self.assertTrue(days[0]["reasons"])
        for refs in ([LUKE[0]], ["Lucas 1,26-38", LUKE[0]], [LUKE[1], LUKE[1]]):
            report, days = review(*inputs(references=refs))
            self.assertTrue(days[0]["reasons"])
            self.assertNotIn("proposal", report["days"][0])

    def test_season_uses_observed_literal_even_when_other_citations_are_unreadable(self):
        args = inputs()
        args[3]["evangelios"].append(dict(reference="", admin_id="ilegible", declared_book="lucas"))
        args[3]["coverage"]["evangelios"]["expected_total"] += 1
        report, days = review(*args)
        self.assertEqual(days[0]["reasons"], [])
        self.assertEqual(report["days"][0]["proposal"]["gospel"], LUKE[1])
        self.assertEqual(simulate(report, FixturePanel(args[0], args[3], {ADVENT[0]}))["days"][0]["status"],
                         "dia_creado")
        args[3]["evangelios"][1]["reference"] = "Lucas 1,26-38 - Adviento"
        self.assertEqual(review(*args)[0]["days"][0]["proposal"]["gospel"], "Lucas 1,26-38 - Adviento")
        args[3]["evangelios"][1]["reference"] = LUKE[1]
        args[3]["coverage"]["evangelios"]["complete"] = False
        self.assertTrue(review(*args)[1][0]["reasons"])

    def test_unreadable_luke_card_is_not_a_second_match_or_a_missing_gospel(self):
        for verses in ("5-25", "39-45", "46-56", "57-66", "67-79"):
            with self.subTest(verses=verses):
                args = inputs(references=["Lucas 1, " + verses], citation="Lc 1," + verses)
                base, source, _, panel, _ = args
                source["items"][0]["acquisition"] = "browser_run"
                observed = panel["evangelios"][0]
                panel["evangelios"].extend([dict(reference="", admin_id=book, declared_book=book)
                                            for book in ("lucas", "juan")])
                panel["coverage"]["evangelios"]["expected_total"] = 3
                searched = dict(evangelios=[observed], completed_identities={"evangelios": ["lc1," + verses]})
                report, private = review(*args, searched)
                day = report["days"][0]
                item = day["catalogue"][0]
                self.assertEqual(item["status"], "encontrado")
                self.assertEqual(item["reason"], "coincidencia_unica")
                self.assertIn(day["date"], verified_dates(report, panel))
                self.assertEqual(day["proposal"]["gospel"], observed["reference"])
                self.assertEqual(private[0]["reasons"], [])
                for text in (message(report), render(email_week(report), base, "https://example.org", False)):
                    self.assertIn("Ficha encontrada", text)
                    self.assertNotIn("cobertura incompleta", text)
                    self.assertNotIn("sin cita legible del mismo libro", text)
                    self.assertNotIn("Varias fichas compatibles", text)
                    self.assertNotIn("privado-", text)
                del panel["evangelios"][1:]
                panel["coverage"]["evangelios"]["expected_total"] = 1
                self.assertEqual(review(*args, searched)[0]["days"][0], day)

    def test_two_spellings_need_a_choice_and_readable_images(self):
        refs = ["Lucas 1, 5-25", "Lucas 1,5-25"]
        args = inputs(references=refs, citation="Lc 1,5-25")
        report, days = review(*args)
        self.assertEqual(days[0]["reasons"], [])
        self.assertCountEqual([o["reference"] for o in days[0]["options"]], refs)
        for text in (message(report), card(email_week(report)["days"][0])):
            self.assertIn("Varias fichas compatibles", text)
            self.assertNotIn("Ficha localizada, cobertura incompleta", text)
        self.assertNotIn("proposal", report["days"][0])
        args[3]["evangelios"][0]["preview"] = "https://example.org/image"
        self.assertTrue(review(*args)[1][0]["reasons"])
        args[3]["evangelios"][0]["reference_literal"] = False
        self.assertTrue(review(*args)[1][0]["reasons"])

    def test_no_approval_when_incomplete_or_unknown(self):
        for change in ("author", "saint", "reconstructed", "variant", "season", "assignment"):
            args = inputs()
            if change == "saint":
                args[3]["santos"] = []
            if change == "reconstructed":
                args[3]["evangelios"][1]["reference_literal"] = False
            if change == "variant":
                args[3]["evangelios"][1]["variant"] = "pasion_del_senor"
            if change == "season":
                args[1]["items"][0].pop("season")
            if change == "assignment":
                args[4]["items"] = []
            report, days = review(*args, author="" if change == "author" else "Monseñor Juan Ejemplo")
            self.assertNotIn("proposal", report["days"][0], change)
            self.assertTrue(days[0]["reasons"], change)

    def test_private_projection_excludes_ids_and_cannot_leak_into_public_report(self):
        args = inputs()
        report, days = review(*args)
        for output in (message(report), github_summary(report)):
            for forbidden in ["privado-", "Una ilustración", "data:image", days[0]["options"][0]["key"]]:
                self.assertNotIn(forbidden, output)
        self.assertNotIn("privado-", json.dumps(days))
        self.assertEqual(report, build(*args, author="Monseñor Juan Ejemplo"))

    def test_direct_links_are_observed_private_and_match_the_selected_card(self):
        args = inputs()
        args[2]["items"][0]["candidates"][0]["source"] = "https://www.aciprensa.com/santo/3/san-ejemplo"
        gospel = "/espiritualidad/evangelios/72"
        sunday = "/espiritualidad/santos/82"
        for i, row in enumerate(args[3]["evangelios"], 71):
            row.update(admin_id=i, detail_path=f"/espiritualidad/evangelios/{i}", preview="")
        args[3]["santos"][1].update(admin_id=82, detail_path=sunday)
        report, days = review(*args)
        self.assertEqual(days[0]["options"][0]["detail"], gospel)
        self.assertEqual(days[0]["saint"]["detail"], sunday)
        self.assertEqual(days[0]["aci"][0]["path"], "/santo/3/san-ejemplo")
        self.assertEqual(preview_paths(days + days), [gospel, sunday])
        args[3]["evangelios"][1]["preview_status"] = "espera"
        args[3]["santos"][1]["preview_status"] = "texto privado"
        with redirect_stdout(io.StringIO()) as summary:
            preview_summary(days, args[3])
        self.assertEqual(summary.getvalue().splitlines()[::2], [
            "Miniaturas de evangelios: 0/1 (espera: 1)", "Miniaturas de santos: 0/1 (sin_miniatura: 1)"])
        for line in summary.getvalue().splitlines()[1::2]:
            self.assertIn("0/7. Sin ficha seleccionada: 2026-12-21", line)
            self.assertIn("Con ficha sin imagen: 2026-12-20", line)
        for output in (message(report), github_summary(report), json.dumps(email_week(report))):
            self.assertNotIn(gospel, output)
            self.assertNotIn(sunday, output)
        args[3]["evangelios"][1]["detail_path"] = gospel + "/editar"
        args[3]["santos"][1]["detail_path"] = "/espiritualidad/santos/83"
        args[2]["items"][0]["candidates"][0]["source"] = "https://www.aciprensa.com/santo/3/../admin"
        _, days = review(*args)
        self.assertEqual(preview_paths(days), [])
        self.assertEqual(days[0]["aci"], [])

    def test_missing_day_remains_verified_when_a_single_gospel_has_no_picture(self):
        args = self.christmas("Navidad del Señor")
        args[3]["evangelios"][0].pop("preview")
        report, days = review(*args)
        self.assertEqual(report["days"][0]["status"], "listo_para_armar")
        self.assertEqual(days[0]["calendar"]["status"], "faltante")
        self.assertIn(days[0]["date"], verified_dates(report, args[3]))
        self.assertEqual(days[0]["reasons"], [])

    def test_private_file_failure_does_not_change_the_daily_report(self):
        base, *payloads = inputs()
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name, payload in zip(("ordo", "aci", "catalogue", "assignments"), payloads):
                (root / (name + ".json")).write_text(json.dumps(payload))
            env = dict(GITHUB_RUN_ID="23", RUNNER_TEMP=tmp, DIOCESIS_AUTHOR_NAME="Monseñor Juan Ejemplo")
            reports = []
            for flag in ("0", "1"):
                with patch.dict(os.environ, env | dict(ALARMA_REVISION_PRIVADA=flag)), \
                        patch.object(sys, "argv", ["alarma", "--check-remote", "--as-of", base, "--directory", tmp]), \
                        patch("alarma_operativa.verified_dates", return_value=window(base)), \
                        patch("alarma_revision.save", side_effect=ValueError("oversize_review")) as writer, \
                        redirect_stdout(io.StringIO()) as summary:
                    main()
                    self.assertEqual(writer.call_count, int(flag))
                    self.assertEqual("Vista privada no disponible" in summary.getvalue(), flag == "1")
                    self.assertNotIn("privado-", summary.getvalue())
                    reports.append((root / "report.json").read_bytes())
            self.assertEqual(*reports)

    def test_private_transfer_binds_run_uses_https_and_no_public_artifact(self):
        args = inputs()
        env = dict(GITHUB_REF="refs/heads/main", GITHUB_RUN_ATTEMPT="1", GITHUB_RUN_ID="23",
                   GITHUB_REPOSITORY="gpersal/diocese-automation", REVISION_ORIGIN="https://revision.example.org",
                   REVISION_DELIVERY_KEY="b" * 64)
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "private"
            days = review(*args)[1]
            save(path, args[0], days, "23", verified=[])
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            data = path.read_bytes()
            self.assertIn("verificación técnica", json.loads(data)["days"][0]["reasons"][0])
            self.assertEqual(days[0]["reasons"], [])
            with self.assertRaises(FileExistsError):
                save(path, args[0], days, "23", verified=[])
            save(Path(tmp) / "verified", args[0], days, "23", verified=[days[0]["date"]])
            self.assertEqual(json.loads((Path(tmp) / "verified").read_bytes())["days"], days)
        client = Mock()
        response = io.BytesIO(b"recibida")
        response.status = 201
        client.open.return_value = response
        send(data, env, client)
        self.assertEqual(client.open.call_args.args[0].full_url, env["REVISION_ORIGIN"] + "/api/semana")
        self.assertIn("DiosHoy-Revision/", client.open.call_args.args[0].get_header("User-agent"))
        self.assertRegex(client.open.call_args.args[0].get_header("X-revision-time"), r"^\d{10}$")
        for bad in ({"GITHUB_RUN_ID": "24"}, {"GITHUB_REF": "other"}, {"REVISION_DELIVERY_KEY": ""},
                    {"REVISION_ORIGIN": "http://revision.example.org"}):
            with self.assertRaises(ValueError):
                send(data, env | bad, client)
        client.open.assert_called_once()
