from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from pydantic import BaseModel, ValidationError

from app.core.ports import NotFound, RepoKey, UowFactory
from app.modules.users.application.ports import UserRepository, UserSettingsRepository
from app.modules.users.domain.users import User

SettingsModels = Callable[[], Mapping[str, type[BaseModel]]]


class SettingsInvalid(ValueError):
    def __init__(self, problems: list[tuple[str, str]]) -> None:
        super().__init__("; ".join(f"{field}: {message}" for field, message in problems))
        self.problems = problems


class ProfileService:
    def __init__(self, uow: UowFactory, users: RepoKey[UserRepository]) -> None:
        self._uow = uow
        self._users = users

    async def me(self, user_id: str) -> User:
        async with self._uow() as uow:
            user = await uow.repo(self._users).by_id(user_id)
        if user is None:
            raise NotFound("user")
        return user

    async def update(self, user_id: str, *, display_name: str | None) -> User:
        async with self._uow() as uow:
            repo = uow.repo(self._users)
            await repo.update_profile(user_id, display_name=display_name)
            await uow.commit()
            user = await repo.by_id(user_id)
        if user is None:
            raise NotFound("user")
        return user


class UserSettingsService:
    """Per-user preferences, validated against each enabled module's user settings model.
    Preferences can only narrow what the deployment allows; they never enable features."""

    def __init__(
        self, uow: UowFactory, repo: RepoKey[UserSettingsRepository], models: SettingsModels
    ) -> None:
        self._uow = uow
        self._repo = repo
        self._models = models

    def schema(self) -> dict[str, Any]:
        return {key: model.model_json_schema() for key, model in sorted(self._models().items())}

    def _complete(self, stored: Mapping[str, Mapping[str, Any]]) -> dict[str, dict[str, Any]]:
        values: dict[str, dict[str, Any]] = {}
        for key, model in self._models().items():
            try:
                values[key] = model.model_validate(dict(stored.get(key, {}))).model_dump(
                    mode="json"
                )
            except ValidationError:
                values[key] = model().model_dump(mode="json")
        return values

    async def get(self, user_id: str) -> tuple[int, dict[str, dict[str, Any]]]:
        async with self._uow() as uow:
            version, stored = await uow.repo(self._repo).all_for(user_id)
        return version, self._complete(stored)

    async def patch(
        self,
        user_id: str,
        changes: Mapping[str, Mapping[str, Any]],
        *,
        expected_version: int | None,
    ) -> tuple[int, dict[str, dict[str, Any]]]:
        models = self._models()
        problems: list[tuple[str, str]] = []
        async with self._uow() as uow:
            repo = uow.repo(self._repo)
            _, stored = await repo.all_for(user_id)
            merged: dict[str, Mapping[str, Any]] = {}
            for key, partial in changes.items():
                model = models.get(key)
                if model is None:
                    problems.append((key, "unknown settings group"))
                    continue
                candidate = {**dict(stored.get(key, {})), **dict(partial)}
                try:
                    merged[key] = model.model_validate(candidate).model_dump(mode="json")
                except ValidationError as error:
                    for detail in error.errors():
                        location = ".".join(str(part) for part in detail["loc"])
                        problems.append((f"{key}.{location}", str(detail["msg"])))
            if problems:
                raise SettingsInvalid(problems)
            version = await repo.save(user_id, merged, expected_version=expected_version)
            await uow.commit()
            _, stored = await repo.all_for(user_id)
        return version, self._complete(stored)
