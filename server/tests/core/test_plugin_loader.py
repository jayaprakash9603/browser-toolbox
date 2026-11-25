from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from pydantic import Field

from app.core.config import ModuleSection, Settings
from app.core.plugins import (
    Module,
    ModuleGraphError,
    ModuleInfo,
    ModuleSettings,
    RegistrationContext,
    RuntimeContext,
    discover_modules,
    plan_modules,
)
from app.main import create_app


class FakeModule(Module):
    def __init__(
        self,
        info: ModuleInfo,
        settings_model: type[ModuleSettings] = ModuleSettings,
        events: list[str] | None = None,
    ) -> None:
        self.info = info
        self.settings_model = settings_model
        self.events = events if events is not None else []

    def register(self, ctx: RegistrationContext) -> None:
        self.events.append(f"register:{self.info.id}")

    async def start(self, ctx: RuntimeContext) -> None:
        self.events.append(f"start:{self.info.id}")

    async def stop(self, ctx: RuntimeContext) -> None:
        self.events.append(f"stop:{self.info.id}")


def info(module_id: str, **kwargs: object) -> ModuleInfo:
    return ModuleInfo(id=module_id, name=module_id.title(), version="1.0.0", **kwargs)  # type: ignore[arg-type]


def enabled(*module_ids: str, **sections: dict[str, object]) -> Settings:
    modules = {module_id: ModuleSection(enabled=True) for module_id in module_ids}
    modules.update({key: ModuleSection.model_validate(value) for key, value in sections.items()})
    return Settings(modules=modules)


def test_starts_dependencies_first() -> None:
    plan = plan_modules(
        [
            FakeModule(info("gamma", requires=("beta",))),
            FakeModule(info("beta", requires=("alpha",))),
            FakeModule(info("alpha")),
        ],
        enabled("alpha", "beta", "gamma"),
    )

    assert [plugin.info.id for plugin in plan.enabled] == ["alpha", "beta", "gamma"]


def test_optional_dependencies_only_order_when_enabled() -> None:
    modules = [FakeModule(info("app_a", optional=("app_b",))), FakeModule(info("app_b"))]

    both = plan_modules(modules, enabled("app_a", "app_b"))
    alone = plan_modules(modules, enabled("app_a"))

    assert [plugin.info.id for plugin in both.enabled] == ["app_b", "app_a"]
    assert [plugin.info.id for plugin in alone.enabled] == ["app_a"]
    assert [dormant.id for dormant in alone.dormant] == ["app_b"]


def test_reports_every_problem_instead_of_partially_enabling() -> None:
    modules = [
        FakeModule(info("needs_missing", requires=("ghost",))),
        FakeModule(info("needs_disabled", requires=("sleeper",))),
        FakeModule(info("sleeper")),
    ]

    with pytest.raises(ModuleGraphError) as caught:
        plan_modules(modules, enabled("needs_missing", "needs_disabled", "not_installed"))

    problems = "\n".join(caught.value.problems)
    assert len(caught.value.problems) == 3
    assert "'ghost', which is not installed" in problems
    assert "'sleeper', which is disabled" in problems
    assert "'not_installed' is enabled in configuration but not installed" in problems


def test_detects_dependency_cycles() -> None:
    modules = [
        FakeModule(info("left", requires=("right",))),
        FakeModule(info("right", requires=("left",))),
    ]

    with pytest.raises(ModuleGraphError, match="dependency cycle between modules: left, right"):
        plan_modules(modules, enabled("left", "right"))


def test_installed_modules_stay_dormant_and_core_modules_cannot_be_disabled() -> None:
    events: list[str] = []
    dormant = FakeModule(info("dormant"), events=events)
    core = FakeModule(info("kernel", core=True), events=events)

    plan = plan_modules([dormant, core], enabled(kernel={"enabled": False}))
    create_app(Settings(), modules=[dormant, core])

    assert [plugin.info.id for plugin in plan.enabled] == ["kernel"]
    assert [module.id for module in plan.dormant] == ["dormant"]
    assert events == ["register:kernel"]


def test_validates_module_settings_with_the_module_schema() -> None:
    class LimitedSettings(ModuleSettings):
        limit: int = Field(default=10, ge=1)

    module = FakeModule(info("limited"), settings_model=LimitedSettings)

    with pytest.raises(ModuleGraphError, match=r"modules\.limited\.limit"):
        plan_modules([module], enabled(limited={"enabled": True, "limit": 0}))
    with pytest.raises(ModuleGraphError, match=r"modules\.limited\.surprise"):
        plan_modules([module], enabled(limited={"enabled": True, "surprise": 1}))

    plan = plan_modules([module], enabled(limited={"enabled": True, "limit": 3}))
    assert plan.settings["limited"] == LimitedSettings(enabled=True, limit=3)


def test_rejects_duplicate_ids_and_shared_prefixes() -> None:
    modules = [
        FakeModule(info("one", table_prefix="sh_", api_prefix="shared")),
        FakeModule(info("two", table_prefix="sh_", api_prefix="shared")),
        FakeModule(info("one")),
    ]

    with pytest.raises(ModuleGraphError) as caught:
        plan_modules(modules, Settings())

    problems = "\n".join(caught.value.problems)
    assert "installed twice" in problems
    assert "share table prefix 'sh_'" in problems
    assert "share api prefix 'shared'" in problems


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"id": "Bad-Id"}, "snake_case"),
        ({"id": "loop", "requires": ("loop",)}, "itself"),
        ({"id": "prefixed", "table_prefix": "JA"}, "table prefix"),
        ({"id": "routed", "api_prefix": "Not/Valid"}, "api prefix"),
    ],
)
def test_module_info_validates_identifiers(kwargs: dict[str, object], message: str) -> None:
    with pytest.raises(ValueError, match=message):
        ModuleInfo(name="x", version="1", **kwargs)  # type: ignore[arg-type]


def test_lifecycle_runs_in_dependency_order_and_stops_in_reverse() -> None:
    events: list[str] = []
    modules = [
        FakeModule(info("second", requires=("first",)), events=events),
        FakeModule(info("first"), events=events),
    ]

    with TestClient(create_app(enabled("first", "second"), modules=modules)):
        assert events[-2:] == ["start:first", "start:second"]

    assert events == [
        "register:first",
        "register:second",
        "start:first",
        "start:second",
        "stop:second",
        "stop:first",
    ]


def test_discovers_in_tree_modules() -> None:
    discovered = {plugin.info.id: plugin.info for plugin in discover_modules()}

    assert {"meta", "example"} <= discovered.keys()
    assert discovered["meta"].core is True
    assert discovered["example"].core is False
