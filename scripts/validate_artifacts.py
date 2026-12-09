#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class ValidationErrorItem:
    path: str
    message: str

    def format(self) -> str:
        return f"{self.path}: {self.message}"


def load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def type_name(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int) and not isinstance(value, bool):
        return "integer"
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return type(value).__name__


def matches_type(value: Any, expected_type: str) -> bool:
    if expected_type == "null":
        return value is None
    if expected_type == "boolean":
        return isinstance(value, bool)
    if expected_type == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected_type == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected_type == "string":
        return isinstance(value, str)
    if expected_type == "array":
        return isinstance(value, list)
    if expected_type == "object":
        return isinstance(value, dict)
    raise ValueError(f"Tipo JSON Schema no soportado: {expected_type}")


def resolve_ref(ref: str, root_schema: dict[str, Any]) -> dict[str, Any]:
    if not ref.startswith("#/"):
        raise ValueError(f"Solo se soportan refs locales: {ref}")
    target: Any = root_schema
    for raw_part in ref[2:].split("/"):
        part = raw_part.replace("~1", "/").replace("~0", "~")
        if not isinstance(target, dict) or part not in target:
            raise ValueError(f"$ref no encontrado: {ref}")
        target = target[part]
    if not isinstance(target, dict):
        raise ValueError(f"$ref no apunta a un schema objeto: {ref}")
    return target


def validate_value(
    *,
    value: Any,
    schema: dict[str, Any],
    root_schema: dict[str, Any],
    path: str,
) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []

    if "$ref" in schema:
        return validate_value(
            value=value,
            schema=resolve_ref(str(schema["$ref"]), root_schema),
            root_schema=root_schema,
            path=path,
        )

    if "const" in schema and value != schema["const"]:
        errors.append(ValidationErrorItem(path, f"valor esperado {schema['const']!r}, recibido {value!r}"))

    if "enum" in schema and value not in schema["enum"]:
        errors.append(ValidationErrorItem(path, f"valor {value!r} no esta en enum {schema['enum']!r}"))

    expected = schema.get("type")
    if expected is not None:
        expected_types = expected if isinstance(expected, list) else [expected]
        if not any(matches_type(value, str(item)) for item in expected_types):
            errors.append(
                ValidationErrorItem(
                    path,
                    f"tipo esperado {'/'.join(str(item) for item in expected_types)}, recibido {type_name(value)}",
                )
            )
            return errors

    if isinstance(value, dict):
        errors.extend(validate_object(value=value, schema=schema, root_schema=root_schema, path=path))
    elif isinstance(value, list):
        errors.extend(validate_array(value=value, schema=schema, root_schema=root_schema, path=path))
    elif isinstance(value, str):
        pattern = schema.get("pattern")
        if isinstance(pattern, str) and not re.search(pattern, value):
            errors.append(ValidationErrorItem(path, f"string no coincide con patron {pattern!r}"))

    if isinstance(value, (int, float)) and not isinstance(value, bool) and "minimum" in schema:
        minimum = schema["minimum"]
        if isinstance(minimum, (int, float)) and value < minimum:
            errors.append(ValidationErrorItem(path, f"valor {value!r} menor que minimum {minimum!r}"))

    return errors


def validate_object(
    *,
    value: dict[str, Any],
    schema: dict[str, Any],
    root_schema: dict[str, Any],
    path: str,
) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    required = schema.get("required", [])
    if isinstance(required, list):
        for key in required:
            if isinstance(key, str) and key not in value:
                errors.append(ValidationErrorItem(path, f"falta propiedad requerida {key!r}"))

    properties = schema.get("properties", {})
    if not isinstance(properties, dict):
        properties = {}

    for key, item in value.items():
        child_path = f"{path}.{key}" if path else key
        child_schema = properties.get(key)
        if isinstance(child_schema, dict):
            errors.extend(
                validate_value(
                    value=item,
                    schema=child_schema,
                    root_schema=root_schema,
                    path=child_path,
                )
            )
        elif schema.get("additionalProperties") is False:
            errors.append(ValidationErrorItem(child_path, "propiedad adicional no permitida"))

    return errors


def validate_array(
    *,
    value: list[Any],
    schema: dict[str, Any],
    root_schema: dict[str, Any],
    path: str,
) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    item_schema = schema.get("items")
    if not isinstance(item_schema, dict):
        return errors
    for index, item in enumerate(value):
        errors.extend(
            validate_value(
                value=item,
                schema=item_schema,
                root_schema=root_schema,
                path=f"{path}[{index}]",
            )
        )
    return errors


def validate_artifact(schema_path: Path, artifact_path: Path) -> list[ValidationErrorItem]:
    schema = load_json(schema_path)
    artifact = load_json(artifact_path)
    if not isinstance(schema, dict):
        return [ValidationErrorItem("$schema", "el schema debe ser un objeto JSON")]
    return validate_value(value=artifact, schema=schema, root_schema=schema, path="$")


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Valida artifacts JSON contra los contratos del repo sin dependencias externas."
    )
    parser.add_argument(
        "--schema",
        action="append",
        required=True,
        type=Path,
        help="Ruta de contrato JSON Schema. Puede repetirse.",
    )
    parser.add_argument(
        "--artifact",
        action="append",
        required=True,
        type=Path,
        help="Ruta de artifact JSON. Puede repetirse; se empareja por posicion con --schema.",
    )
    parser.add_argument("--quiet", action="store_true", help="Solo imprime errores.")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    if len(args.schema) != len(args.artifact):
        raise SystemExit("Debe enviar la misma cantidad de --schema y --artifact.")

    exit_code = 0
    for schema_path, artifact_path in zip(args.schema, args.artifact):
        errors = validate_artifact(schema_path, artifact_path)
        if errors:
            exit_code = 1
            print(f"FAIL {artifact_path} contra {schema_path}", file=sys.stderr)
            for error in errors:
                print(f"  - {error.format()}", file=sys.stderr)
        elif not args.quiet:
            print(f"OK {artifact_path} contra {schema_path}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
