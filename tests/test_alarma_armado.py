"""Hito B: isolated in-memory fixtures, no operational entry points."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_armado import FixturePanel, notice_sections, simulate
from alarma_operativa import build, deliver_notice
from alarma_ordo import ORIGIN


CREATED = "Días creados y verificados"
UNCERTAIN = "Guardados sin confirmar"
AS_OF = "2026-11-29"
WEEK = [(date.fromisoformat(AS_OF) + timedelta(days=n)).isoformat() for n in range(1, 8)]
FIRST = WEEK[0]
GOSPEL = {"admin_id": "ev-privado", "title": "El testimonio de Juan",
          "reference": "Juan 1,6-8.19-28", "variant": "misa_unica"}
SAINT = {"admin_id": "st-privado", "name": "San Ejemplo, obispo"}


def fixture(*additional):
    catalogue = {"evangelios": [GOSPEL.copy()], "santos": [SAINT.copy()],
                 "coverage": {k: {"complete": True, "expected_total": 1} for k in ("evangelios", "santos")}}
    template = "II Domingo de Adviento"
    catalogue["santos"].append({"admin_id": "domingo", "name": template})
    catalogue["coverage"]["santos"]["expected_total"] = 2
    absent = {WEEK[i] for i in (0, *additional)}
    panel = FixturePanel(as_of=AS_OF, catalogue=catalogue, absent=absent, default_color="Morado")
    ordo, aci, assignments = [], [], []
    dates = ("30 noviembre, lunes", "1 diciembre, martes", "2 diciembre, miércoles", "3 diciembre, jueves",
             "4 diciembre, viernes", "5 diciembre, sábado", "6 diciembre, domingo")
    for target, label in zip(WEEK, dates):
        description = "II Domingo de Adviento" if target == WEEK[-1] else "I Sem. de Adviento, Feria"
        heading = f"{label}. {description}, Morado"
        ordo.append(dict(date=target, citation="Jn 1,6-8.19-28", variant="misa_unica", scope="Colombia",
                         source=ORIGIN + "/liturgico", detail=ORIGIN + "/detalle-dia-liturgico",
                         extracted_at="2026-11-29T19:00:00-05:00", edition="Ordo 2027",
                         valid_from="2026-11-29", valid_to="2027-11-27", season="Tiempo de Adviento",
                         celebration=heading, heading=heading))
        aci.append(dict(date=target, status="verificado", candidates=[{"name": "San Ejemplo"}]))
        if target in absent:
            assignments.append(dict(date=target, status="faltante", gospel=[], saint=[]))
        else:
            assignments.append(dict(date=target, status="presente", gospel=[GOSPEL["reference"]],
                                    saint=[template if target == WEEK[-1] else SAINT["name"]]))
    report = build(AS_OF, {"items": ordo}, {"items": aci}, catalogue, {"items": assignments},
                   author="Monseñor Juan Ejemplo")
    return report, panel


def send_to_mock(report):
    transport = Mock()
    deliver_notice(report, transport)
    transport.assert_called_once()
    return transport.call_args.args[0]


class Assembly(unittest.TestCase):
    def setUp(self):
        self.report, self.panel = fixture()
        self.day = self.report["days"][0]

    def test_readback_is_independent_and_only_the_copy_changes(self):
        before = deepcopy(self.report)
        result = simulate(self.report, self.panel)
        self.assertEqual(self.report, before)
        self.assertEqual(result["days"][0], dict(before["days"][0], status="dia_creado"))
        self.assertEqual(result["days"][1:], before["days"][1:])
        self.assertEqual(set(self.panel.days), {FIRST})
        result["days"][0]["proposal"].clear()
        self.panel.days[FIRST].clear()
        self.assertEqual(self.report, before)
        block = """Día creado y verificado: 2026-11-30
Título del día: Lunes de la I semana de Adviento
Fecha: 2026-11-30
Evangelio del día: El testimonio de Juan (Juan 1,6-8.19-28)
Santo del día: San Ejemplo, obispo
Color del día: Morado (seleccionado)
Autor: Monseñor Juan Ejemplo
Reflexión del día: «Reflexión del día:»"""
        self.assertEqual(notice_sections(result), {CREATED: [block], UNCERTAIN: []})
        self.assertIn(block, send_to_mock(result))

    def test_full_week_and_default_color_in_chronological_order(self):
        report, panel = fixture(*range(1, 7))
        for day in report["days"][1:]:
            day["proposal"]["color_mode"] = "por defecto"
        report["days"].reverse()
        result = simulate(report, panel)
        self.assertEqual(set(panel.days), set(WEEK))
        self.assertEqual(panel.days[WEEK[-1]]["saint_id"], "domingo")
        blocks = notice_sections(result)[CREATED]
        self.assertEqual([b.splitlines()[0] for b in blocks], ["Día creado y verificado: " + d for d in WEEK])
        self.assertEqual(send_to_mock(result).count("Color del día: Morado (por defecto)"), 6)

    def test_only_fixture_panels_are_accepted(self):
        adapter = Mock(spec=FixturePanel)
        with self.assertRaises(TypeError):
            simulate(self.report, adapter)
        self.assertEqual(adapter.mock_calls, [])

    def test_revalidation_failure_never_announces_no_pending_work(self):
        self.panel.absent.clear()
        result = simulate(self.report, self.panel)
        self.assertEqual(result["verification_status"], "incomplete")
        message = send_to_mock(result)
        self.assertNotIn("Sin pendientes", message)
        self.assertIn("Fallos técnicos", message)
        self.assertIn(FIRST, message)

    def test_no_write_outside_window_or_on_duplicate_report_date(self):
        for target in (AS_OF, "2026-12-07", "no-fecha", WEEK[-1]):
            with self.subTest(target=target):
                report, panel = fixture()
                day = report["days"][0]
                day["date"] = day["proposal"]["date"] = target
                for item in day["catalogue"]:
                    item["date"] = target
                panel.absent.add(target)
                simulate(report, panel)
                self.assertFalse(panel.days)
        for field, value in (("timezone", "UTC"), ("as_of", "2026-11-28")):
            simulate(dict(self.report, **{field: value}), self.panel)
            self.assertFalse(self.panel.days)

    def test_skips_unproposed_and_non_ready_rows_including_partial_failure(self):
        self.report, self.panel = fixture(*range(1, 6))
        for i, state in enumerate(("sin_verificar", "ambiguo", "pendiente_editorial", "ya_asignado"), 1):
            self.report["days"][i]["status"] = state
        del self.report["days"][5]["proposal"]
        self.report.update(verification_status="incomplete", issues=[{"stage": "ordo", "dates": [WEEK[1]]}])
        result = simulate(self.report, self.panel)
        self.assertEqual(result["days"][1:], self.report["days"][1:])
        self.assertEqual(result["issues"], self.report["issues"])
        self.assertEqual(set(self.panel.days), {FIRST})

    def test_confirmed_absence_must_still_hold(self):
        for field, value in (("status", "sin_verificar"), ("status", "presente"), ("status", "ambiguo"),
                             ("day_observed", True), ("gospel", ["Jn 1,6-8.19-28"]), ("saint", ["San Ejemplo"]),
                             ("comparison", {"evangelio": "sin_asignar", "santo": "sin_verificar"})):
            with self.subTest(field=field, value=value):
                report, panel = fixture()
                report["days"][0]["assignment"][field] = value
                simulate(report, panel)
                self.assertFalse(panel.days)
        self.panel.absent.clear()
        result = simulate(self.report, self.panel)
        self.assertEqual(result["days"][0]["status"], "sin_verificar")
        self.assertFalse(self.panel.days)

    def test_required_form_fields_and_identity_must_be_verified(self):
        proposal = self.day["proposal"]
        for field, value in ([(k, "") for k in proposal] + [
                ("date", WEEK[1]), ("color_mode", "automático"), ("author", "Otro"),
                ("title", "Título no acreditado"), ("color", "Verde"),
                ("reflection", "<p>Reflexión del día:</p>"), ("title", "Sin\nsalto"),
                ("gospel", "Jn 1,6-8"), ("gospel", "Jn 1,6-8.19-28 o Mt 1,1"),
                ("variant", "pasion_del_senor"), ("saint", "Otro"), ("gospel_id", "otra"),
                ("saint_id", "otra")]):
            with self.subTest(field=field, value=value):
                report, panel = fixture()
                report["days"][0]["proposal"][field] = value
                simulate(report, panel)
                self.assertFalse(panel.days)

    def test_ambiguous_reading_or_unselected_saint_cannot_be_overridden_by_proposal(self):
        for modify in (
            lambda d: d["ordo"].update(status="sin_verificar"),
            lambda d: d["ordo"].update(citation="Jn 1,6-8 o Mt 5,1"),
            lambda d: d["ordo"]["provenance"].update(variant="pasion_del_senor"),
            lambda d: d["ordo"]["liturgy"].update(reason="liturgia_color_alternativo"),
            lambda d: d["assignment"].update(saint_identity_unverified=True),
            lambda d: d["saint_selection"].update(status="ambiguo"),
            lambda d: d["saint_selection"].update(status="sin_santo_en_aci"),
            lambda d: d["catalogue"][0].update(status="presente_sin_unicidad"),
            lambda d: d["catalogue"][1].update(status="faltante"),
            lambda d: d["catalogue"][1].update(date=WEEK[1]),
            lambda d: d["catalogue"].append(dict(d["catalogue"][1], identity="San Otro", key="san otro")),
        ):
            with self.subTest(line=modify.__code__.co_firstlineno):
                report, panel = fixture()
                modify(report["days"][0])
                simulate(report, panel)
                self.assertFalse(panel.days)

    def test_rechecks_live_fixture_catalogue_including_coverage_and_duplicate_identities(self):
        for kind in ("evangelios", "santos"):
            for change in ("missing", "duplicate", "interrupted", "changed_id"):
                with self.subTest(kind=kind, change=change):
                    report, panel = fixture()
                    rows = panel.catalogue[kind]
                    if change == "missing":
                        rows.clear()
                    elif change == "duplicate":
                        rows.append(dict(rows[0], admin_id="otro"))
                    elif change == "interrupted":
                        panel.catalogue["coverage"][kind]["complete"] = False
                    else:
                        rows[0]["admin_id"] = "otro"
                    panel.catalogue["coverage"][kind]["expected_total"] = len(rows)
                    result = simulate(report, panel)
                    self.assertFalse(panel.days)
                    self.assertNotEqual(result["days"][0]["status"], "listo_para_armar")
        for field, value in (("reference", "Juan 1,6-8.19-28b"), ("variant", "otra"), ("title", "")):
            report, panel = fixture()
            panel.catalogue["evangelios"][0][field] = value
            simulate(report, panel)
            self.assertFalse(panel.days)

    def test_saint_name_must_still_match_even_if_the_search_key_is_unchanged(self):
        report, panel = fixture()
        panel.catalogue["santos"][0]["name"] = "San Ejemplo, presbítero"
        result = simulate(report, panel)
        self.assertFalse(panel.days)
        self.assertNotEqual(result["days"][0]["status"], "listo_para_armar")

    def test_manual_day_with_video_is_not_updated_even_with_stale_absence_evidence(self):
        self.panel.days[FIRST] = dict(date=FIRST, gospel_id=GOSPEL["admin_id"], saint_id=SAINT["admin_id"],
                                      title="Título anterior", reflection="<iframe>video privado</iframe>")
        for change, status in (({}, "ya_asignado"), ({"saint_id": "otra"}, "ambiguo"),
                               ({"saint_id": None}, "pendiente_editorial")):
            with self.subTest(change=change):
                self.panel.days[FIRST].update(change)
                before = deepcopy(self.panel.days)
                result = simulate(self.report, self.panel)
                self.assertEqual(result["days"][0]["status"], status)
                self.assertEqual(self.panel.days, before)
                self.assertNotIn(CREATED, send_to_mock(result))

    def test_concurrent_runs_and_replay_only_count_a_new_day_once(self):
        with patch.object(self.panel, "_save", wraps=self.panel._save) as save:
            with ThreadPoolExecutor(max_workers=4) as workers:
                runs = list(workers.map(lambda _: simulate(self.report, self.panel), range(8)))
            save.assert_called_once()
        self.assertCountEqual([r["days"][0]["status"] for r in runs], ["dia_creado"] + ["ya_asignado"] * 7)
        self.assertEqual(sum(len(notice_sections(r)[CREATED]) for r in runs), 1)
        repeated = simulate(self.report, self.panel)
        self.assertEqual(notice_sections(repeated), {CREATED: [], UNCERTAIN: []})
        self.assertIn("Sin pendientes", send_to_mock(repeated))

    def test_rechecks_each_saved_value_and_never_exposes_raw_ids_or_markup(self):
        cases = {
            "date": ("2026-12-30", "Fecha"),
            "title": ("Otro título", "Título del día"),
            "author": ("Otro autor", "Autor"),
            "color": ("Rojo", "Color del día"),
            "color_mode": ("por defecto", "Modo de color"),
            "reflection": ("<p>texto privado</p>", "Reflexión del día"),
            "gospel_id": ("ev-otra-privada", "Asociación del evangelio"),
            "saint_id": ("st-otra-privada", "Asociación del santo"),
            "gospel_name": ("Otro título", "Nombre del evangelio"),
            "gospel": ("Juan 1,6-8", "Cita del evangelio"),
            "variant": ("pasion_del_senor", "Variante"),
            "saint": ("San Ejemplo", "Santo del día"),
        }
        for field, (value, label) in cases.items():
            with self.subTest(field=field):
                report, panel = fixture()
                reopen = panel._read
                with patch.object(panel, "_read", side_effect=lambda d: dict(reopen(d), **{field: value})):
                    result = simulate(report, panel)
                self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")
                body = send_to_mock(result)
                self.assertNotIn(CREATED, body)
                self.assertIn("Campo: " + label, body)
                self.assertIn("Motivo: ", body)
                self.assertIn("Esperado: ", body)
                self.assertIn("Observado: ", body)
                for forbidden in ("privad", "<", ">", "gospel_id", "saint_id"):
                    self.assertNotIn(forbidden, body)

    def test_unconfirmed_default_color_separate_from_success_and_missing_fields(self):
        report, panel = fixture(1)
        report["days"][0]["proposal"]["color_mode"] = "por defecto"
        panel.default_color = "Blanco"
        result = simulate(report, panel)
        body = send_to_mock(result)
        self.assertIn("Día creado y verificado: " + WEEK[1], body)
        self.assertNotIn("Día creado y verificado: " + FIRST, body)
        self.assertIn(UNCERTAIN, body)
        self.assertIn("""Guardado sin confirmar: 2026-11-30
Campo: Color del día
Motivo: valor diferente
Esperado: Morado
Observado: Blanco""", body)
        _, panel = fixture(1)
        panel.default_color = None
        result = simulate(report, panel)
        self.assertIn("Motivo: lectura incompleta", send_to_mock(result))
        self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")

    def test_lost_ack_reconciles_without_second_insert_or_second_notice(self):
        store = self.panel._save

        def lost_ack(form):
            store(form)
            raise TimeoutError("detalle privado")

        with patch.object(self.panel, "_save", side_effect=lost_ack) as save:
            with patch.object(self.panel, "_read", wraps=self.panel._read) as read:
                result = simulate(self.report, self.panel)
                read.assert_called_once_with(FIRST)
            self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")
            message = send_to_mock(result)
            self.assertIn("respuesta incierta", message)
            self.assertNotIn("privado", message)
            self.assertNotIn(CREATED, message)
            repeated = simulate(self.report, self.panel)
            self.assertEqual(repeated["days"][0]["status"], "ya_asignado")
            self.assertIn("Sin pendientes", send_to_mock(repeated))
            save.assert_called_once()
        self.assertEqual(list(self.panel.days), [FIRST])

    def test_ambiguous_outcome_without_visible_record_consumes_the_absence_proof(self):
        with patch.object(self.panel, "_save", side_effect=TimeoutError) as save:
            result = simulate(self.report, self.panel)
            self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")
            self.assertEqual(simulate(self.report, self.panel)["days"][0]["status"], "sin_verificar")
            save.assert_called_once()
        self.assertFalse(self.panel.days)

    def test_empty_response_or_readback_does_not_substitute_proposed_values(self):
        for method in ("_save", "_read"):
            with self.subTest(method=method):
                report, panel = fixture(1)
                operation = getattr(panel, method)

                def lose_response(arg):
                    value = operation(arg)
                    return None if arg == FIRST or isinstance(arg, dict) and arg["date"] == FIRST else value

                with patch.object(panel, method, side_effect=lose_response):
                    result = simulate(report, panel)
                self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")
                self.assertEqual(result["days"][1]["status"], "dia_creado")
                self.assertNotIn("Día creado y verificado: " + FIRST, send_to_mock(result))
                self.assertEqual(simulate(result, panel)["days"][0]["status"], "ya_asignado")

    def test_total_failure_does_not_introduce_a_creation_or_hide_existing_diagnostics(self):
        report = build(AS_OF, {}, {}, {}, {})
        result = simulate(report, self.panel)
        self.assertEqual(report, result)
        self.assertFalse(self.panel.days)
        message = send_to_mock(result)
        self.assertNotIn(CREATED, message)
        self.assertIn("Fallos técnicos", message)
        for target in WEEK:
            self.assertIn(target, message)

    def test_interrupted_reopening_preserves_other_dates_and_cannot_confirm_from_proposal(self):
        self.report, self.panel = fixture(1)
        reopen = self.panel._read

        def interrupted(target):
            if target == FIRST:
                raise ConnectionError("detalle privado")
            return reopen(target)

        with patch.object(self.panel, "_read", side_effect=interrupted):
            result = simulate(self.report, self.panel)
            self.assertEqual(result["days"][0]["status"], "guardado_no_confirmado")
            self.assertEqual(result["days"][1]["status"], "dia_creado")
            self.assertEqual(notice_sections(result)[UNCERTAIN], [
                "Guardado sin confirmar: 2026-11-30\nCampo: Relectura\nMotivo: lectura interrumpida"])
            self.assertEqual(simulate(self.report, self.panel)["days"][0]["status"], "sin_verificar")
        reconciled = simulate(self.report, self.panel)
        self.assertIn("Sin pendientes", send_to_mock(reconciled))
        self.assertEqual(set(self.panel.days), set(WEEK[:2]))

    def test_missing_or_partial_evidence_cannot_generate_verified_notice(self):
        result = simulate(self.report, self.panel)
        del result["armado"][FIRST]["values"]["author"]
        self.assertNotIn(CREATED, send_to_mock(result))
        self.assertIn(UNCERTAIN, send_to_mock(result))
        del result["armado"]
        self.assertNotIn(CREATED, send_to_mock(result))
        self.assertIn(UNCERTAIN, send_to_mock(result))

    def test_malformed_evidence_blocks_only_affected_dates(self):
        for field in ("ordo", "saint_selection", "assignment", "catalogue"):
            with self.subTest(field=field):
                report, panel = fixture(1)
                report["days"][0][field] = None
                result = simulate(report, panel)
                self.assertEqual(result["days"][0]["status"], "sin_verificar")
                self.assertEqual(set(panel.days), {WEEK[1]})


if __name__ == "__main__":
    unittest.main()
