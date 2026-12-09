#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


REQUIRED_FIELD_NAMES = {
    "date",
    "title",
    "color",
    "gospel",
    "author",
    "reflection_marker",
}
REQUIRED_GUARD_ENV = {"DIOCESIS_USERNAME", "DIOCESIS_PASSWORD"}


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    if not isinstance(data, dict):
        raise ValueError(f"El JSON debe ser un objeto: {path}")
    return data


def list_value(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def flow_by_name(manifest: dict[str, Any], name: str) -> dict[str, Any] | None:
    for flow in list_value(manifest.get("flows")):
        if isinstance(flow, dict) and flow.get("name") == name:
            return flow
    return None


def validate_manifest(manifest: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    if manifest.get("schema_version") != "panel.write_manifest.v1":
        errors.append("schema_version must be panel.write_manifest.v1")
    if manifest.get("target_module") != "dios_hoy":
        errors.append("target_module must be dios_hoy")

    guards = manifest.get("guards", {})
    if not isinstance(guards, dict):
        errors.append("guards must be object")
        guards = {}
    if guards.get("required_qa_decision") != "approved_for_panel_write":
        errors.append("guards.required_qa_decision must be approved_for_panel_write")
    if guards.get("required_confirmation_phrase") != "DIOS_HOY_PANEL_WRITE":
        errors.append("guards.required_confirmation_phrase must be DIOS_HOY_PANEL_WRITE")
    if set(list_value(guards.get("required_env"))) != REQUIRED_GUARD_ENV:
        errors.append("guards.required_env must contain DIOCESIS_USERNAME and DIOCESIS_PASSWORD")
    if guards.get("delete_existing_content") is not False:
        errors.append("guards.delete_existing_content must be false")

    idempotency = manifest.get("idempotency", {})
    if not isinstance(idempotency, dict):
        errors.append("idempotency must be object")
        idempotency = {}
    if idempotency.get("strategy") != "upsert_by_date":
        errors.append("idempotency.strategy must be upsert_by_date")
    if idempotency.get("manual_content_policy") != "preserve_manual_reflection":
        errors.append("idempotency.manual_content_policy must preserve manual reflection")

    flow = flow_by_name(manifest, "upsert_day")
    if flow is None:
        errors.append("missing flow upsert_day")
        return errors

    fields = [field for field in list_value(flow.get("fields")) if isinstance(field, dict)]
    field_names = {str(field.get("name", "")) for field in fields}
    missing_fields = sorted(REQUIRED_FIELD_NAMES - field_names)
    if missing_fields:
        errors.append(f"missing required manifest fields: {', '.join(missing_fields)}")

    required_without_selector = [
        str(field.get("name", ""))
        for field in fields
        if field.get("required") and not str(field.get("selector", "")).strip()
    ]
    if required_without_selector:
        errors.append(f"required fields without selector: {', '.join(required_without_selector)}")

    required_steps = [
        step for step in list_value(flow.get("steps")) if isinstance(step, dict) and step.get("required")
    ]
    if len(required_steps) < 3:
        errors.append("upsert_day must define at least three required navigation/action steps")

    validations = [item for item in list_value(flow.get("post_validations")) if isinstance(item, dict)]
    validation_names = {str(item.get("name", "")) for item in validations}
    for name in ("date_visible", "gospel_selected", "reflection_marker_preserved"):
        if name not in validation_names:
            errors.append(f"missing post validation: {name}")

    return errors


def semantic_blockers(manifest: dict[str, Any]) -> list[str]:
    blockers = []
    if manifest.get("write_enabled") is not True:
        blockers.append("manifest.write_enabled_false")
    if manifest.get("selector_status") != "panel_validated":
        blockers.append("manifest.selectors_not_validated")
    for flow in list_value(manifest.get("flows")):
        if isinstance(flow, dict) and flow.get("status") != "panel_validated":
            blockers.append(f"manifest.flow_not_panel_validated:{flow.get('name', '')}")
    return blockers


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Valida el manifiesto de escritura real del panel.")
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path("docs/panel/WRITE_MANIFEST.json"),
        help="Ruta del manifiesto panel.write_manifest.v1.",
    )
    parser.add_argument("--strict", action="store_true", help="Falla si quedan blockers semanticos.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    manifest = load_json(args.manifest)
    errors = validate_manifest(manifest)
    blockers = semantic_blockers(manifest)

    if errors:
        print("FAIL panel write manifest", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    print(f"OK panel write manifest: {args.manifest}")
    if blockers:
        print("blockers:")
        for blocker in blockers:
            print(f"  - {blocker}")
    if args.strict and blockers:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
