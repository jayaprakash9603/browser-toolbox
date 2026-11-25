"""A deliberately small dependency container: typed keys, lazy singletons, no magic."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, cast

from fastapi import Request


@dataclass(frozen=True, slots=True)
class ServiceKey[T]:
    """Names a service. Keys rather than classes, so ports can be Protocols."""

    name: str


class ContainerError(LookupError):
    pass


class Container:
    def __init__(self) -> None:
        self._factories: dict[ServiceKey[Any], Callable[[Container], Any]] = {}
        self._instances: dict[ServiceKey[Any], Any] = {}
        self._resolving: set[ServiceKey[Any]] = set()

    def provide[T](self, key: ServiceKey[T], factory: Callable[[Container], T]) -> None:
        if key in self._factories or key in self._instances:
            raise ContainerError(f"service already provided: {key.name}")
        self._factories[key] = factory

    def provide_value[T](self, key: ServiceKey[T], value: T) -> None:
        if key in self._factories or key in self._instances:
            raise ContainerError(f"service already provided: {key.name}")
        self._instances[key] = value

    def has(self, key: ServiceKey[Any]) -> bool:
        return key in self._instances or key in self._factories

    def remove(self, key: ServiceKey[Any]) -> None:
        """Drops a service (used when a module is disabled at runtime)."""
        self._factories.pop(key, None)
        self._instances.pop(key, None)

    def resolve[T](self, key: ServiceKey[T]) -> T:
        if key in self._instances:
            return cast(T, self._instances[key])
        factory = self._factories.get(key)
        if factory is None:
            raise ContainerError(f"no provider for service: {key.name}")
        if key in self._resolving:
            raise ContainerError(f"circular dependency while resolving: {key.name}")
        self._resolving.add(key)
        try:
            instance = factory(self)
        finally:
            self._resolving.discard(key)
        self._instances[key] = instance
        return cast(T, instance)


def inject[T](key: ServiceKey[T]) -> Callable[[Request], T]:
    """FastAPI dependency: `service: Annotated[Port, Depends(inject(PORT_KEY))]`."""

    def dependency(request: Request) -> T:
        container: Container = request.app.state.container
        return container.resolve(key)

    return dependency
