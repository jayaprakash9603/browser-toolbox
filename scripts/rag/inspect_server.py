"""Static AST inspector for the Browser Tool Box FastAPI backend.

Extracts modules, plugin metadata, feature flags, capabilities, scheduled tasks,
AI tasks, RAG sources, chat tools, SQLAlchemy models, migrations, and YAML
configuration keys without executing application code or reading `.env` secrets.
"""

from __future__ import annotations

import ast
import json
import sys
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parents[2]
SERVER_ROOT = REPO_ROOT / "server"
APP_ROOT = SERVER_ROOT / "app"
MODULES_ROOT = APP_ROOT / "modules"


def _unparse(node: ast.AST | None) -> str | None:
    if node is None:
        return None
    try:
        return ast.unparse(node)
    except Exception:
        return None


def _literal(node: ast.AST | None) -> Any:
    if node is None:
        return None
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, (ast.Tuple, ast.List, ast.Set)):
        return [_literal(elt) for elt in node.elts]
    if isinstance(node, ast.Dict):
        out: dict[str, Any] = {}
        for k, v in zip(node.keys, node.values, strict=False):
            key = _literal(k)
            if key is not None:
                out[str(key)] = _literal(v)
        return out
    return _unparse(node)


def _call_name(node: ast.Call) -> str:
    if isinstance(node.func, ast.Name):
        return node.func.id
    if isinstance(node.func, ast.Attribute):
        return node.func.attr
    return ""


def _kwargs_map(call: ast.Call) -> dict[str, ast.AST]:
    return {kw.arg: kw.value for kw in call.keywords if kw.arg is not None}


def _inspect_api_file(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {"feature_keys": [], "capabilities": [], "exports": [], "resources": []}
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    feature_keys: list[str] = []
    capabilities: list[str] = []
    exports: list[str] = []
    resources: list[str] = []
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    if target.id == "FEATURE_KEYS":
                        val = _literal(node.value)
                        if isinstance(val, list):
                            feature_keys = [str(x) for x in val]
                    elif target.id == "CAPABILITIES":
                        val = _literal(node.value)
                        if isinstance(val, list):
                            capabilities = [str(x) for x in val]
                    elif target.id == "__all__":
                        val = _literal(node.value)
                        if isinstance(val, list):
                            exports = [str(x) for x in val]
                    elif target.id.endswith("_RESOURCE") and isinstance(node.value, ast.Call):
                        kw = _kwargs_map(node.value)
                        if "name" in kw:
                            resources.append(str(_literal(kw["name"])))
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            if node.target.id == "FEATURE_KEYS":
                val = _literal(node.value)
                if isinstance(val, list):
                    feature_keys = [str(x) for x in val]
            elif node.target.id == "CAPABILITIES":
                val = _literal(node.value)
                if isinstance(val, list):
                    capabilities = [str(x) for x in val]
    return {
        "feature_keys": feature_keys,
        "capabilities": capabilities,
        "exports": exports,
        "resources": resources,
    }


def _inspect_plugin_file(module_dir: Path) -> dict[str, Any]:
    plugin_path = module_dir / "plugin.py"
    source = plugin_path.read_text(encoding="utf-8")
    tree = ast.parse(source, filename=str(plugin_path))

    info: dict[str, Any] = {
        "id": module_dir.name,
        "name": module_dir.name,
        "version": "0.1.0",
        "description": "",
        "requires": [],
        "optional": [],
        "api_prefix": None,
        "table_prefix": None,
    }
    settings_fields: list[dict[str, Any]] = []
    feature_flags: list[dict[str, Any]] = []
    scheduled_tasks: list[dict[str, Any]] = []
    ai_tasks: list[dict[str, Any]] = []
    rag_sources: list[dict[str, Any]] = []
    chat_tools: list[dict[str, Any]] = []

    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef):
            base_names = [_unparse(b) or "" for b in node.bases]
            if any("ModuleSettings" in b for b in base_names):
                for item in node.body:
                    if isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
                        ann = _unparse(item.annotation) or ""
                        is_secret = "SecretStr" in ann
                        default_val: Any = None
                        desc = ""
                        if isinstance(item.value, ast.Call) and _call_name(item.value) == "Field":
                            kw = _kwargs_map(item.value)
                            default_val = "<secret>" if is_secret else _literal(kw.get("default"))
                            desc = str(_literal(kw.get("description")) or "")
                        elif item.value is not None:
                            default_val = "<secret>" if is_secret else _literal(item.value)
                        settings_fields.append(
                            {
                                "name": item.target.id,
                                "type": ann,
                                "default": default_val,
                                "description": desc,
                                "secret": is_secret,
                            }
                        )

        if isinstance(node, ast.Call):
            cname = _call_name(node)
            kw = _kwargs_map(node)
            if cname == "ModuleInfo":
                for key in (
                    "id",
                    "name",
                    "version",
                    "description",
                    "requires",
                    "optional",
                    "api_prefix",
                    "table_prefix",
                ):
                    if key in kw:
                        info[key] = _literal(kw[key])
            elif cname == "FeatureFlagSpec":
                first_arg = node.args[0] if node.args else kw.get("name")
                name_val = first_arg.value if isinstance(first_arg, ast.Constant) and isinstance(first_arg.value, str) else None
                default_val = _literal(kw.get("default"))
                desc_val = _literal(kw.get("description")) or ""
                public_val = bool(_literal(kw.get("public")) or False)
                if isinstance(name_val, str) and not name_val.startswith("_"):
                    feature_flags.append(
                        {
                            "key": name_val,
                            "default": default_val,
                            "description": str(desc_val),
                            "public": public_val,
                        }
                    )
            elif cname == "AITaskSpec":
                ai_tasks.append(
                    {
                        "name": _literal(kw.get("name")),
                        "description": _literal(kw.get("description")) or "",
                        "consent": _literal(kw.get("consent")) or "required",
                        "tags": _literal(kw.get("tags")) or [],
                        "system_prompt": _literal(kw.get("system_prompt")) or "",
                    }
                )
            elif cname == "RagSourceSpec":
                rag_sources.append(
                    {
                        "id": _literal(kw.get("id")),
                        "name": _literal(kw.get("name")),
                        "description": _literal(kw.get("description")) or "",
                        "tags": _literal(kw.get("tags")) or [],
                    }
                )
            elif cname == "ChatToolSpec":
                chat_tools.append(
                    {
                        "name": _literal(kw.get("name")),
                        "description": _literal(kw.get("description")) or "",
                    }
                )
            elif (
                isinstance(node.func, ast.Attribute)
                and node.func.attr == "add"
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == "tasks"
                and node.args
            ):
                task_name = _literal(node.args[0])
                schedule_expr = _unparse(kw.get("schedule"))
                handler_name = _unparse(node.args[1]) if len(node.args) > 1 else ""
                is_stub = False
                if handler_name:
                    for fn in ast.walk(tree):
                        if (
                            isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef))
                            and fn.name == handler_name
                        ):
                            fn_src = ast.get_source_segment(source, fn) or ""
                            if 'status="stub"' in fn_src or "status='stub'" in fn_src:
                                is_stub = True
                scheduled_tasks.append(
                    {
                        "name": task_name,
                        "schedule": schedule_expr,
                        "is_stub": is_stub,
                    }
                )

    api_info = _inspect_api_file(module_dir / "api.py")

    # If FeatureFlagSpec was added inside a loop (like job_assistant), synthesize from FEATURE_KEYS.
    if not feature_flags and api_info["feature_keys"]:
        desc_map: dict[str, str] = {}
        for node in tree.body:
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                if node.target.id == "_FEATURE_DESCRIPTIONS":
                    val = _literal(node.value)
                    if isinstance(val, dict):
                        desc_map = {str(k): str(v) for k, v in val.items()}
        for key in api_info["feature_keys"]:
            feature_flags.append(
                {
                    "key": key,
                    "default": None,
                    "description": desc_map.get(key, key),
                    "public": False,
                }
            )

    inbound_files = sorted(
        p.relative_to(REPO_ROOT).as_posix()
        for p in (module_dir / "adapters" / "inbound").glob("*.py")
        if p.name != "__init__.py"
    )
    if not inbound_files:
        inbound_files = sorted(
            p.relative_to(REPO_ROOT).as_posix()
            for p in (module_dir / "adapters").glob("http*.py")
        )

    service_files = sorted(
        p.relative_to(REPO_ROOT).as_posix()
        for p in (module_dir / "application").glob("*.py")
        if p.name != "__init__.py"
    )

    ast_routes: list[dict[str, Any]] = []
    api_prefix = info.get("api_prefix")
    for rel_in in inbound_files:
        in_path = REPO_ROOT / rel_in
        if not in_path.is_file():
            continue
        try:
            in_tree = ast.parse(in_path.read_text(encoding="utf-8"), filename=str(in_path))
        except SyntaxError:
            continue
        router_prefix = ""
        for n in ast.walk(in_tree):
            if isinstance(n, ast.Call) and _call_name(n) == "APIRouter":
                p = _literal(_kwargs_map(n).get("prefix"))
                if isinstance(p, str):
                    router_prefix = p
        for n in ast.walk(in_tree):
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
                for dec in n.decorator_list:
                    if (
                        isinstance(dec, ast.Call)
                        and isinstance(dec.func, ast.Attribute)
                        and dec.func.attr in ("get", "post", "put", "patch", "delete")
                        and dec.args
                    ):
                        raw_p = dec.args[0]
                        if isinstance(raw_p, ast.Constant) and isinstance(raw_p.value, str):
                            kw_d = _kwargs_map(dec)
                            base = f"/api/v1/{api_prefix}" if api_prefix else "/api/v1"
                            full_path = f"{base}{router_prefix}{raw_p.value}"
                            ast_routes.append(
                                {
                                    "method": dec.func.attr.upper(),
                                    "path": full_path,
                                    "operationId": _literal(kw_d.get("operation_id")),
                                    "source_file": rel_in,
                                }
                            )

    return {
        "info": info,
        "plugin_file": plugin_path.relative_to(REPO_ROOT).as_posix(),
        "api_file": (module_dir / "api.py").relative_to(REPO_ROOT).as_posix()
        if (module_dir / "api.py").is_file()
        else None,
        "inbound_files": inbound_files,
        "service_files": service_files,
        "ast_routes": ast_routes,
        "feature_keys": api_info["feature_keys"],
        "capabilities": api_info["capabilities"],
        "resources": api_info["resources"],
        "feature_flags": feature_flags,
        "settings_fields": settings_fields,
        "scheduled_tasks": scheduled_tasks,
        "ai_tasks": ai_tasks,
        "rag_sources": rag_sources,
        "chat_tools": chat_tools,
    }


def _extract_column_info(target_name: str, ann: str, call: ast.Call) -> dict[str, Any]:
    kw = _kwargs_map(call)
    sql_type = _unparse(call.args[0]) if call.args else ann
    foreign_keys: list[str] = []
    for arg in call.args:
        if isinstance(arg, ast.Call) and _call_name(arg) == "ForeignKey":
            fk_target = _literal(arg.args[0]) if arg.args else None
            if fk_target:
                foreign_keys.append(str(fk_target))
    nullable = _literal(kw.get("nullable"))
    if nullable is None:
        nullable = "None" in ann
    return {
        "name": target_name,
        "python_type": ann,
        "sql_type": sql_type,
        "nullable": bool(nullable),
        "primary_key": bool(_literal(kw.get("primary_key")) or False),
        "index": bool(_literal(kw.get("index")) or False),
        "unique": bool(_literal(kw.get("unique")) or False),
        "foreign_keys": foreign_keys,
        "default": _unparse(kw.get("default")),
    }


def _inspect_models_file(path: Path, owner: str) -> list[dict[str, Any]]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    tables: list[dict[str, Any]] = []
    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue
        tablename: str | None = None
        columns: list[dict[str, Any]] = []
        indexes: list[str] = []
        unique_constraints: list[str] = []
        bases = [_unparse(b) or "" for b in node.bases]

        for stmt in node.body:
            if isinstance(stmt, ast.Assign):
                for t in stmt.targets:
                    if isinstance(t, ast.Name) and t.id == "__tablename__":
                        val = _literal(stmt.value)
                        if isinstance(val, str):
                            tablename = val
                    elif isinstance(t, ast.Name) and t.id == "__table_args__":
                        for sub in ast.walk(stmt.value):
                            if isinstance(sub, ast.Call):
                                cname = _call_name(sub)
                                if cname == "Index":
                                    indexes.append(_unparse(sub) or "")
                                elif cname == "UniqueConstraint":
                                    unique_constraints.append(_unparse(sub) or "")
            elif isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name):
                tname = stmt.target.id
                if tname.startswith("__"):
                    continue
                ann = _unparse(stmt.annotation) or ""
                if isinstance(stmt.value, ast.Call):
                    cname = _call_name(stmt.value)
                    if cname == "mapped_column":
                        columns.append(_extract_column_info(tname, ann, stmt.value))
                    elif cname == "id_column":
                        kw = _kwargs_map(stmt.value)
                        columns.append(
                            {
                                "name": tname,
                                "python_type": ann,
                                "sql_type": "String(36) UUIDv7",
                                "nullable": False,
                                "primary_key": bool(_literal(kw.get("primary_key")) or False),
                                "index": False,
                                "unique": False,
                                "foreign_keys": [],
                                "default": "new_id",
                            }
                        )

        if tablename is None:
            continue

        mixin_notes: list[str] = []
        joined_bases = " ".join(bases)
        if any(b in joined_bases for b in ("EntityMixin", "JaEntity")):
            mixin_notes.extend(
                ["id (PK, UUIDv7)", "created_at", "updated_at", "deleted_at (soft delete)", "version"]
            )
        if any(b in joined_bases for b in ("UserOwnedMixin", "JaEntity")):
            mixin_notes.append("user_id (FK -> users.id, CASCADE)")
        if "TimestampMixin" in joined_bases and "created_at" not in mixin_notes:
            mixin_notes.extend(["created_at", "updated_at"])
        if "IdMixin" in joined_bases and "id (PK, UUIDv7)" not in mixin_notes:
            mixin_notes.append("id (PK, UUIDv7)")

        tables.append(
            {
                "table_name": tablename,
                "class_name": node.name,
                "owner": owner,
                "bases": bases,
                "inherited_columns": mixin_notes,
                "columns": columns,
                "indexes": indexes,
                "unique_constraints": unique_constraints,
                "source_file": path.relative_to(REPO_ROOT).as_posix(),
            }
        )
    return tables


def _inspect_migrations() -> list[dict[str, Any]]:
    migrations: list[dict[str, Any]] = []
    for path in sorted(APP_ROOT.rglob("migrations/versions/*.py")):
        if path.name == "__init__.py":
            continue
        source = path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(path))
        doc = (ast.get_docstring(tree) or "").splitlines()[0] if ast.get_docstring(tree) else ""
        rev = None
        branch = None
        for node in tree.body:
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
                if node.target.id == "revision":
                    rev = _literal(node.value)
                elif node.target.id == "branch_labels":
                    branch = _literal(node.value)
            elif isinstance(node, ast.Assign):
                for t in node.targets:
                    if isinstance(t, ast.Name) and t.id == "revision":
                        rev = _literal(node.value)
                    elif isinstance(t, ast.Name) and t.id == "branch_labels":
                        branch = _literal(node.value)
        migrations.append(
            {
                "file": path.relative_to(REPO_ROOT).as_posix(),
                "revision": rev,
                "branch_labels": branch,
                "summary": doc,
            }
        )
    return migrations


def _inspect_configs() -> dict[str, Any]:
    configs: dict[str, Any] = {}
    config_dir = SERVER_ROOT / "config"
    for path in sorted(config_dir.glob("*.yaml")):
        raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        configs[path.name] = raw
    env_example = SERVER_ROOT / ".env.example"
    env_vars: list[dict[str, str]] = []
    if env_example.is_file():
        for raw_line in env_example.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key = line.split("=", 1)[0].strip()
            env_vars.append({"name": key, "source": "server/.env.example"})
    return {"yaml_files": configs, "env_vars": env_vars}


def main() -> None:
    modules: list[dict[str, Any]] = []
    tables: list[dict[str, Any]] = []

    core_models = APP_ROOT / "core" / "db" / "models.py"
    if core_models.is_file():
        tables.extend(_inspect_models_file(core_models, "core"))

    for mod_dir in sorted(MODULES_ROOT.iterdir()):
        if not mod_dir.is_dir() or not (mod_dir / "plugin.py").is_file():
            continue
        mod_data = _inspect_plugin_file(mod_dir)
        mod_tables: list[dict[str, Any]] = []
        for mpath in sorted(mod_dir.rglob("models.py")):
            mod_tables.extend(_inspect_models_file(mpath, mod_dir.name))
        mod_data["tables"] = [t["table_name"] for t in mod_tables]
        modules.append(mod_data)
        tables.extend(mod_tables)

    app_py_files = sorted(
        p.relative_to(REPO_ROOT).as_posix()
        for p in APP_ROOT.rglob("*.py")
        if "__pycache__" not in p.parts
    )
    test_py_files = sorted(
        p.relative_to(REPO_ROOT).as_posix()
        for p in (SERVER_ROOT / "tests").rglob("*.py")
        if "__pycache__" not in p.parts
    )

    payload = {
        "modules": modules,
        "tables": tables,
        "migrations": _inspect_migrations(),
        "configs": _inspect_configs(),
        "files_inspected": {
            "server_app": app_py_files,
            "server_tests": test_py_files,
        },
        "files_excluded": [
            "server/.env (runtime secrets excluded)",
            "server/var/** (local runtime SQLite DB, HNSW vector index, uploads)",
            "server/.venv/** (third-party virtualenv)",
        ],
    }
    json.dump(payload, sys.stdout, indent=2)


if __name__ == "__main__":
    main()
