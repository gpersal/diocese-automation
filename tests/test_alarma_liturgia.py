from datetime import date, timedelta
import sys
import unittest
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from alarma_liturgia import liturgy, template_for
from alarma_ordo import advent as advent_start, saint_observance
from panel_catalog_match import saint_key


ADVENT = [
    "13 diciembre, domingo. 3ª Sem. de Adviento, Morado o Rosado",
    "14 diciembre, lunes. 3ª Sem. de Adviento, Memoria obligatoria, Blanco",
    "15 diciembre, martes. 3ª Sem. de Adviento, Feria, Morado",
    "16 diciembre, miércoles. 3ª Sem. de Adviento, Feria, Morado",
    "17 de diciembre, jueves. Feria privilegiada, morado",
    "18 de diciembre, viernes. Feria privilegiada, Morado",
    "19 diciembre, Sábado. Feria privilegiada, Morado",
    "20 diciembre, domingo. 4ª Sem. de Adviento, Morado",
    "21 de diciembre, lunes. Feria privilegiada, Morado",
]


def advent(day):
    heading = ADVENT[day - 13]
    return dict(date=f"2026-12-{day}", edition="Ordo 2027", valid_from="2026-11-29",
                valid_to="2027-11-27", heading=heading, celebration=heading,
                season="Tiempo de Adviento", season_headings=ADVENT[7 if day >= 20 else 0:day - 12])


class AdventTest(unittest.TestCase):
    def test_octava_titulos_y_plantillas_del_catalogo(self):
        sunday = "27 de diciembre, domingo. LA SAGRADA FAMILIA DE JESÚS, MARÍA Y JOSÉ,  Fiesta ,  Blanco"
        for d, heading, celebration, color in [
                (26, "26 diciembre, sábado. Fiesta, Rojo", "San Esteban, protomártir", "Rojo"),
                (27, sunday, "", "Blanco"),
                (28, "28 diciembre, lunes. Memoria obligatoria, Rojo", "Los Santos Inocentes, mártires", "Rojo")]:
            target = f"2026-12-{d}"
            row = fixture(target, "Tiempo de Navidad", heading, celebration,
                          [sunday, heading] if d == 28 else [])
            info = liturgy(target, row)
            self.assertEqual((info["reason"], info["color"]), ("", color))
            if d == 27:
                self.assertIn("la sagrada familia", template_for(target, info)[1])
            else:
                self.assertEqual(info["celebration"], celebration)
                self.assertEqual(info["title"], ("Fiesta de San Esteban, protomártir" if d == 26 else
                                                 "Fiesta de los Santos Inocentes, mártires"))
                self.assertEqual(saint_observance(row), "verificado")
        self.assertEqual(saint_observance(dict(row, celebration="Los Santos Inocentes, mártires / San Juan")), "ambiguo")
        _, aliases = template_for("2026-12-25", {"season":"Tiempo de Navidad", "title":"Navidad del Señor"})
        self.assertIn(saint_key("Natividad de Nuestro Señor Jesús"), aliases)
        self.assertIn(saint_key("Natividad de Nuestro Señor Jesucristo"), aliases)
        self.assertNotIn(saint_key("Natividad de la Virgen María"), aliases)

    def test_seven_days_and_exact_sunday_evidence(self):
        cases = [
            (15, "Martes de la III semana de Adviento", None),
            (16, "Miércoles de la III semana de Adviento", None),
            (17, "Jueves de la III semana de Adviento", 13),
            (18, "Viernes de la III semana de Adviento", 13),
            (19, "Sábado de la III semana de Adviento", 13),
            (20, "Domingo IV de Adviento", None),
            (21, "Lunes de la IV semana de Adviento", 20),
        ]
        for day, title, sunday in cases:
            with self.subTest(day=day):
                row = advent(day)
                original = deepcopy(row)
                info = liturgy(row["date"], row)
                self.assertEqual(row, original)
                self.assertEqual(info["reason"], "")
                self.assertEqual(info["title"], title)
                self.assertEqual(info["season"], row["season"])
                self.assertEqual(info["week"], 3 if day < 20 else 4)
                self.assertEqual(info["week_source"], "domingo" if sunday else "encabezado")
                self.assertEqual(info["week_anchor"], {
                    "date": f"2026-12-{sunday}", "heading": ADVENT[sunday - 13],
                } if sunday else {})
                self.assertEqual(info["color"], "Morado")
                self.assertEqual(info["colors"], ["Morado"])
                if day != 20:
                    rank = "Feria privilegiada" if sunday else "Feria"
                    self.assertEqual(info["rank"], rank)
                    self.assertEqual(info["celebration"], rank)
                else:
                    self.assertEqual(info["celebration"], "IV Domingo de Adviento")

    def test_sunday_alternatives_block_selection_not_the_title(self):
        info = liturgy("2026-12-13", advent(13))
        self.assertEqual(info["colors"], ["Morado", "Rosado"])
        self.assertEqual(info["color"], "")
        self.assertIn("color", info["reason"])
        self.assertEqual(info["title"], "Domingo III de Adviento")

    def test_no_inference_without_a_unique_contiguous_sunday(self):
        full = advent(17)["season_headings"]
        for headings in (
            None, [], [full[-1]], full[1:], full[:2] + full[3:], full + full[-1:],
            [full[0], full[2], full[1], *full[3:]], [None, *full[1:]],
            [full[0].replace("13 diciembre", "6 diciembre"), *full[1:]],
            [full[0].replace("domingo", "lunes"), *full[1:]],
            [full[0].replace("domingo.", "domingo / 14 diciembre, lunes."), *full[1:]],
            ["13 diciembre, domingo. Morado", *full[1:]],
            [full[0].replace("Adviento", "Cuaresma"), *full[1:]],
            [full[0].replace("3ª", "4ª"), *full[1:]],
            [full[0], full[1].replace("Adviento", "Navidad"), *full[2:]],
            [full[0], "14 diciembre, lunes. Navidad del Señor, Blanco", *full[2:]],
            [*full[:-1], full[-1].replace("morado", "Blanco")],
        ):
            with self.subTest(headings=headings):
                row = dict(advent(17), season_headings=headings)
                info = liturgy(row["date"], row)
                self.assertTrue(info["reason"])
                self.assertEqual(info["title"], "")
                self.assertIsNone(info["week"])
                self.assertEqual(info["week_source"], "")
                self.assertEqual(info["week_anchor"], {})

    def test_no_color_inheritance_or_partial_choice(self):
        for suffix, options in [("", []), (", Dorado", []), (", Morado o Dorado", ["Morado"]),
                                (", Morado / rosa", ["Morado", "Rosado"]),
                                (", Morado, Blanco", ["Morado", "Blanco"])]:
            with self.subTest(suffix=suffix):
                row = advent(21)
                heading = row["heading"].removesuffix(", Morado") + suffix
                row.update(heading=heading, celebration=heading)
                row["season_headings"][-1] = heading
                info = liturgy(row["date"], row)
                self.assertTrue(info["reason"])
                self.assertEqual(info["color"], "")
                self.assertEqual(info["colors"], options)

    def test_invalid_edition_date_season_or_missing_inputs_block_titles(self):
        for change in (dict(edition="Ordo 2026"), dict(valid_from="2026-12-15"),
                       dict(valid_to="2026-12-16"), dict(season="Tiempo de Navidad"),
                       dict(season="Adviento"), dict(date="2026-12-18"),
                       dict(celebration="Navidad del Señor"), dict(heading=ADVENT[5]),
                       *({key: None} for key in advent(17))):
            with self.subTest(change=change):
                info = liturgy("2026-12-17", dict(advent(17), **change))
                self.assertTrue(info["reason"])
                self.assertFalse(info["title"])
        for target, row in [("2026-02-29", advent(17)), ("2026-12-17", {}), ("", None)]:
            self.assertTrue(liturgy(target, row)["reason"])

    def test_conflicting_or_impossible_explicit_week(self):
        for week in ["5ª Sem. de Adviento", "IIII Sem. de Adviento", "III Dom. de Adviento",
                     "3ª Sem. de Cuaresma", "3ª Sem. de Adviento, 2ª Sem. de Adviento",
                     "4ª Sem. de Adviento"]:
            with self.subTest(week=week):
                row = advent(15)
                heading = row["heading"].replace("3ª Sem. de Adviento", week)
                row.update(heading=heading, celebration=heading)
                row["season_headings"][-1] = heading
                info = liturgy(row["date"], row)
                self.assertFalse(info["title"])
                self.assertTrue(info["reason"])

    def test_missing_anchor_preserves_metadata_but_never_generates_a_week(self):
        info = liturgy("2026-12-17", dict(advent(17), season_headings=[]))
        self.assertEqual(info["rank"], "Feria privilegiada")
        self.assertEqual(info["celebration"], "Feria privilegiada")
        self.assertEqual(info["color"], "Morado")
        self.assertEqual(info["title"], "")
        self.assertTrue(info["reason"])

    def test_explicit_week_does_not_require_derivation(self):
        row = dict(advent(15), season_headings=[])
        self.assertEqual(liturgy(row["date"], row)["week_source"], "encabezado")

    def test_no_invented_rank_when_the_header_only_has_a_week(self):
        heading = ADVENT[2].replace(", Feria", "")
        row = dict(advent(15), season_headings=[], heading=heading, celebration=heading)
        info = liturgy(row["date"], row)
        self.assertEqual(info["rank"], "")
        self.assertEqual(info["title"], "Martes de la III semana de Adviento")
        self.assertEqual(info["reason"], "")

    def test_listing_and_detail_must_agree_on_the_target_color(self):
        row = advent(16)
        row["season_headings"][-1] = row["heading"].replace("Morado", "Blanco")
        info = liturgy(row["date"], row)
        self.assertTrue(info["reason"])
        self.assertEqual(info["color"], "")
        self.assertEqual(info["title"], "")

    def test_named_memorial_is_preserved_without_inventing_a_title(self):
        name = "San Juan de la Cruz, presbítero y doctor de la Iglesia"
        info = liturgy("2026-12-14", dict(advent(14), celebration=name))
        self.assertEqual(info["celebration"], name)
        self.assertEqual(info["week"], 3)
        self.assertEqual(info["rank"], "Memoria obligatoria")
        self.assertEqual(info["color"], "Blanco")
        self.assertFalse(info["reason"])
        self.assertEqual(info["title"], "Lunes de la III semana de Adviento")


def fixture(target, season, heading, name="", history=()):
    edition = ("Ordo 2026", "2025-11-30", "2026-11-28") if target <= "2026-11-28" else (
        "Ordo 2027", "2026-11-29", "2027-11-27")
    return dict(edition=edition[0], valid_from=edition[1], valid_to=edition[2], season=season,
                heading=heading, celebration=name or heading, season_headings=list(history))


class SeasonsTest(unittest.TestCase):
    def test_family_moves_and_does_not_reuse_last_years_saint(self):
        for year, number, weekday in [(2021, 26, "domingo"), (2022, 30, "viernes"),
                                      (2023, 31, "domingo"), (2025, 28, "domingo"),
                                      (2026, 27, "domingo"), (2030, 29, "domingo")]:
            with self.subTest(year=year):
                target = date(year, 12, number).isoformat()
                heading = f"{number} diciembre, {weekday}. Fiesta, Blanco"
                row = dict(edition=f"Ordo {year + 1}", valid_from=advent_start(year).isoformat(),
                           valid_to=(advent_start(year + 1) - timedelta(days=1)).isoformat(),
                           season="Tiempo de Navidad", heading=heading, celebration="Sagrada Familia")
                info = liturgy(target, row)
                self.assertEqual(info["title"], "Fiesta de la Sagrada Familia de Jesús, María y José")
                self.assertEqual(info["reason"], "")
                self.assertEqual(bool(template_for(target, info)[0]), weekday == "domingo")
                self.assertFalse(liturgy(target, dict(row, celebration="San Esteban, protomártir"))["title"])

    def test_john_on_weekday_and_named_feast_outside_christmas(self):
        for target, season, heading, name in [
                ("2025-12-27", "Tiempo de Navidad", "27 diciembre, sábado. Fiesta, Blanco",
                 "San Juan, apóstol y evangelista"),
                ("2026-08-24", "II Tiempo Ordinario", "24 agosto, lunes. Fiesta, Rojo",
                 "San Bartolomé, apóstol"),
                ("2026-03-19", "Tiempo de Cuaresma", "19 marzo, jueves. Solemnidad, Blanco",
                 "San José, esposo de la Virgen María")]:
            info = liturgy(target, fixture(target, season, heading, name))
            self.assertEqual(info["title"], ("Fiesta de " if "Fiesta" in heading else "Solemnidad de ") + name)


    def test_identity_ignores_complete_roles_not_distinctive_names(self):
        for role in ("Arzobispo y Mártir", "Obispo, Mártir y Doctor de la Iglesia", "Presbítero"):
            self.assertEqual(saint_key("San Ejemplo, " + role), saint_key("San Ejemplo"))
        self.assertNotEqual(saint_key("San Ejemplo, de Lima"), saint_key("San Ejemplo"))
        for name in ("Natividad de San Juan Bautista", "Domingo de Navidad", "Octava de Navidad"):
            self.assertNotEqual(saint_key(name), saint_key("Navidad"))

    def test_explicit_weeks_and_portal_labels(self):
        cases = [
            ("2026-01-14", "I Tiempo Ordinario", "14 enero, miércoles. I Sem. del TO, Feria, Verde",
             "Miércoles de la I semana del tiempo ordinario", 1, "Verde"),
            ("2026-03-01", "Tiempo de Cuaresma", "1 marzo, domingo. II Dom. de Cuaresma, Morado",
             "Domingo II de Cuaresma", 2, "Morado"),
            ("2026-04-13", "Tiempo pascual", "13 abril, lunes. 2ª Sem. de Pascua, Feria, Blanco",
             "Lunes de la II semana de Pascua", 2, "Blanco"),
            ("2026-06-14", "II Tiempo Ordinario", "14 junio, domingo. XI Sem. del Tiempo Ordinario, Verde",
             "Domingo XI del tiempo ordinario", 11, "Verde"),
            ("2026-11-29", "Tiempo de Adviento", "29 noviembre, domingo. I Domingo de Adviento, Morado",
             "Domingo I de Adviento", 1, "Morado"),
        ]
        for target, season, heading, title, week, color in cases:
            with self.subTest(target=target):
                info = liturgy(target, fixture(target, season, heading))
                self.assertEqual(info["reason"], "")
                self.assertEqual(info["title"], title)
                self.assertEqual(info["week"], week)
                self.assertEqual(info["color"], color)
                self.assertEqual(info["season"], season)

    def test_cross_month_requires_the_same_season_and_date_sequence(self):
        headings = ["30 agosto, domingo. XXII Sem. del TO, Verde",
                    "31 agosto, lunes. Feria, Verde", "1 septiembre, martes. Feria, Verde"]
        day = "2026-09-01"
        row = fixture(day, "II Tiempo Ordinario", headings[-1], history=headings)
        info = liturgy(day, row)
        self.assertEqual(info["reason"], "")
        self.assertEqual(info["title"], "Martes de la XXII semana del tiempo ordinario")
        self.assertEqual(info["week_anchor"], {"date": "2026-08-30", "heading": headings[0]})
        for monday in ["31 agosto, lunes. Pentecostés, Rojo",
                       "31 agosto, lunes. 23ª Sem. del TO, Feria, Verde",
                       "31 agosto, lunes. 7ª Sem. de Pascua, Feria, Blanco"]:
            row["season_headings"][1] = monday
            self.assertTrue(liturgy(day, row)["reason"])

    def test_names_rank_and_octaves_do_not_need_a_sunday(self):
        cases = [
            ("2026-02-18", "Tiempo de Cuaresma", "18 febrero, miércoles. Miércoles de Ceniza, Morado",
             "Miércoles de Ceniza", "", "Morado"),
            ("2026-03-29", "Tiempo de Cuaresma",
             "29 marzo, domingo. Domingo de Ramos de la Pasión del Señor, Solemnidad, Rojo",
             "Domingo de Ramos de la Pasión del Señor", "Solemnidad", "Rojo"),
            ("2026-04-02", "Triduo pascual",
             "2 abril, jueves. Jueves Santo, Misa vespertina de la Cena del Señor, Blanco",
             "Jueves Santo", "", "Blanco"),
            ("2026-04-03", "Triduo pascual",
             "3 abril, viernes. Viernes Santo, Celebración de la Pasión del Señor, Rojo",
             "Viernes Santo", "", "Rojo"),
            ("2026-04-05", "Tiempo pascual", "5 abril, domingo. Domingo de Pascua, Blanco",
             "Domingo de Pascua", "", "Blanco"),
            ("2026-04-06", "Tiempo pascual", "6 abril, lunes. Lunes de la Octava de Pascua, Blanco",
             "Lunes de la Octava de Pascua", "", "Blanco"),
            ("2026-05-24", "Tiempo pascual", "24 mayo, domingo. Domingo de Pentecostés, Rojo",
             "Domingo de Pentecostés", "", "Rojo"),
            ("2026-06-19", "II Tiempo Ordinario",
             "19 junio, viernes. Sagrado Corazón de Jesús, Solemnidad, Blanco",
             "Sagrado Corazón de Jesús", "Solemnidad", "Blanco"),
            ("2026-12-25", "Tiempo de Navidad", "25 diciembre, viernes. Navidad del Señor, Solemnidad, Blanco",
             "Navidad del Señor", "Solemnidad", "Blanco"),
            ("2026-12-29", "Tiempo de Navidad", "29 diciembre, martes. Martes de la Octava de Navidad, Blanco",
             "Martes de la Octava de Navidad", "", "Blanco"),
            ("2027-01-01", "Tiempo de Navidad", "1 enero, viernes. Santa María, Madre de Dios, Solemnidad, Blanco",
             "Santa María, Madre de Dios", "Solemnidad", "Blanco"),
        ]
        for target, season, heading, name, rank, color in cases:
            with self.subTest(target=target):
                info = liturgy(target, fixture(target, season, heading, name))
                self.assertEqual(info["reason"], "")
                expected = {
                    "2026-06-19": "Solemnidad del Sagrado Corazón de Jesús",
                    "2026-12-25": "Solemnidad de la Natividad del Señor",
                    "2026-12-29": "V día de la Octava de Navidad",
                    "2027-01-01": "Solemnidad de Santa María, Madre de Dios",
                }
                self.assertEqual(info["title"], expected.get(target, name))
                self.assertEqual(info["celebration"], name)
                self.assertEqual(info["rank"], rank)
                self.assertEqual(info["color"], color)
                self.assertIsNone(info["week"])
                self.assertEqual(info["week_source"], "")
                self.assertEqual(info["week_anchor"], {})

    def test_easter_sunday_name_and_explicit_week_can_anchor_monday(self):
        sunday = "12 abril, domingo. Domingo de la Misericordia, II Dom. de Pascua, Blanco"
        monday = "13 abril, lunes. Feria, Blanco"
        row = fixture("2026-04-12", "Tiempo pascual", sunday, "Domingo de la Misericordia", [sunday])
        info = liturgy("2026-04-12", row)
        self.assertEqual(info["title"], "Domingo de la Misericordia")
        self.assertEqual(info["week"], 2)
        row = fixture("2026-04-13", "Tiempo pascual", monday, history=[sunday, monday])
        info = liturgy("2026-04-13", row)
        self.assertEqual(info["title"], "Lunes de la II semana de Pascua")
        self.assertEqual(info["week_anchor"], dict(date="2026-04-12", heading=sunday))
        row["season_headings"][0] = sunday.replace("II Dom.", "III Dom.")
        info = liturgy("2026-04-13", row)
        self.assertTrue(info["reason"])
        self.assertEqual(info["title"], "")
        self.assertIsNone(info["week"])

    def test_variants_and_unverified_names_are_not_portal_titles(self):
        for target, season, heading, name in [
            ("2026-12-25", "Tiempo de Adviento", "25 diciembre, viernes. Feria privilegiada, Morado", ""),
            ("2026-12-25", "Tiempo de Navidad", "25 diciembre, viernes. Navidad del Señor, Blanco", "Epifanía"),
            ("2026-12-25", "Tiempo de Navidad", "25 diciembre, viernes. Nota del Ordo, Blanco", "Nota del Ordo"),
            ("2026-04-06", "Tiempo pascual", "6 abril, lunes. Martes de la Octava de Pascua, Blanco", ""),
            ("2026-04-02", "Triduo pascual", "2 abril, jueves. Viernes Santo, Rojo", ""),
            ("2026-04-03", "Tiempo pascual", "3 abril, viernes. Viernes Santo, Rojo", ""),
            ("2026-06-20", "II Tiempo Ordinario", "20 junio, sábado. 11ª Sem. del TO, Feria o BMV, Verde", ""),
            ("2026-06-20", "II Tiempo Ordinario", "20 junio, sábado. Memoria libre, Blanco", "San Juan / San Luis"),
        ]:
            with self.subTest(heading=heading):
                info = liturgy(target, fixture(target, season, heading, name))
                self.assertTrue(info["reason"])
                self.assertEqual(info["title"], "")

    def test_color_variants_with_celebration_options(self):
        row = fixture("2026-06-20", "II Tiempo Ordinario",
                      "20 junio, sábado. 11ª Sem. del TO, Feria o BMV, Verde o Blanco")
        info = liturgy("2026-06-20", row)
        self.assertEqual(info["colors"], ["Verde", "Blanco"])
        self.assertEqual(info["color"], "")
        self.assertTrue(info["reason"])

    def test_separate_known_solemnity_and_rank(self):
        target = "2026-12-25"
        row = fixture(target, "Tiempo de Navidad", "25 diciembre, viernes. Solemnidad, Blanco",
                      "Navidad del Señor")
        info = liturgy(target, row)
        self.assertEqual(info["reason"], "")
        self.assertEqual(info["title"], "Solemnidad de la Natividad del Señor")
        self.assertEqual(info["rank"], "Solemnidad")
        self.assertEqual(info["color"], "Blanco")

    def test_easter_first_week_never_produces_an_ordinary_numbered_title(self):
        row = fixture("2026-04-06", "Tiempo pascual", "6 abril, lunes. I Sem. de Pascua, Feria, Blanco")
        info = liturgy("2026-04-06", row)
        self.assertEqual(info["title"], "Lunes de la Octava de Pascua")
        self.assertEqual(info["week"], 1)
        self.assertEqual(info["week_source"], "encabezado")

    def test_color_aliases_and_unapproved_blue(self):
        for target, season, description, literal, expected in [
            ("2026-04-03", "Triduo pascual", "3 abril, viernes. Viernes Santo", "Roja", "Rojo"),
            ("2026-04-05", "Tiempo pascual", "5 abril, domingo. Domingo de Pascua", "blanca", "Blanco"),
            ("2026-12-13", "Tiempo de Adviento", "13 diciembre, domingo. 3ª Sem. de Adviento", "Rosa", "Rosado"),
            ("2026-03-15", "Tiempo de Cuaresma", "15 marzo, domingo. IV Dom. de Cuaresma", "Rosada", "Rosado"),
            ("2027-01-01", "Tiempo de Navidad", "1 enero, viernes. Santa María, Madre de Dios", "Azul", "Azul"),
        ]:
            with self.subTest(literal=literal):
                row = fixture(target, season, f"{description}, {literal}")
                info = liturgy(target, row)
                self.assertEqual(info["colors"], [expected])
                if expected == "Azul":
                    self.assertTrue(info["reason"])
                    self.assertEqual(info["color"], "")
                else:
                    self.assertEqual(info["color"], expected)
