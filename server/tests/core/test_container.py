from __future__ import annotations

import pytest

from app.core.container import Container, ContainerError, ServiceKey

NUMBER = ServiceKey[int]("test.number")
TEXT = ServiceKey[str]("test.text")


def test_resolves_lazily_once() -> None:
    calls: list[int] = []
    container = Container()

    def factory(_: Container) -> int:
        calls.append(1)
        return 42

    container.provide(NUMBER, factory)
    container.provide(TEXT, lambda c: f"n={c.resolve(NUMBER)}")

    assert container.resolve(TEXT) == "n=42"
    assert container.resolve(NUMBER) == 42
    assert calls == [1]


def test_rejects_duplicates_missing_and_cycles() -> None:
    container = Container()
    container.provide_value(NUMBER, 1)

    with pytest.raises(ContainerError, match="already provided"):
        container.provide(NUMBER, lambda _: 2)
    with pytest.raises(ContainerError, match="no provider"):
        container.resolve(TEXT)

    looping = Container()
    looping.provide(TEXT, lambda c: c.resolve(TEXT))
    with pytest.raises(ContainerError, match="circular"):
        looping.resolve(TEXT)
