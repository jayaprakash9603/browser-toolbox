from __future__ import annotations

from typing import Any

from app.core.events.model import DomainEvent
from app.core.ports import NotFound, UowFactory
from app.core.query import CollectionQuery, PageResult
from app.modules.job_assistant.api import JA_REPO, STATUS_EVENT
from app.modules.job_assistant.application.ports import ApplicationRecord, JobRecord
from app.modules.job_assistant.domain.applications import InvalidTransition


class JobAssistantService:
    def __init__(self, uow: UowFactory) -> None:
        self._uow = uow

    async def create_job(self, user_id: str, data: dict[str, Any]) -> JobRecord:
        async with self._uow() as work:
            job = await work.repo(JA_REPO).create_job(user_id, data)
            await work.commit()
        return job

    async def create_application(self, user_id: str, data: dict[str, Any]) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).create_application(user_id, data)
            await work.commit()
        return app

    async def get_application(self, user_id: str, application_id: str) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).get_application(user_id, application_id)
        if app is None:
            raise NotFound("application")
        return app

    async def transition_application(
        self, user_id: str, application_id: str, *, to_status: str
    ) -> ApplicationRecord:
        try:
            async with self._uow() as work:
                repo = work.repo(JA_REPO)
                before = await repo.get_application(user_id, application_id)
                app = await repo.transition_application(
                    user_id, application_id, to_status=to_status
                )
                if before is not None and before.status != app.status:
                    work.collect(
                        DomainEvent(
                            name=STATUS_EVENT,
                            user_id=user_id,
                            payload={
                                "application_id": application_id,
                                "from_status": before.status,
                                "to_status": app.status,
                            },
                        )
                    )
                await work.commit()
            return app
        except InvalidTransition:
            raise
        except NotFound:
            raise

    async def undo_application(self, user_id: str, application_id: str) -> ApplicationRecord:
        async with self._uow() as work:
            app = await work.repo(JA_REPO).undo_last_transition(user_id, application_id)
            await work.commit()
        return app

    async def list_jobs(self, user_id: str, query: CollectionQuery) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_jobs(user_id, query)

    async def list_applications(
        self, user_id: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_applications(user_id, query)

    async def list_resource(
        self, user_id: str, resource: str, query: CollectionQuery
    ) -> PageResult[dict[str, Any]]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).list_resource(user_id, resource, query)

    async def get_resource(self, user_id: str, resource: str, entity_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).get_resource(user_id, resource, entity_id)
        if row is None:
            raise NotFound(resource)
        return row

    async def create_resource(
        self, user_id: str, resource: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).create_resource(user_id, resource, data)
            await work.commit()
        return row

    async def update_resource(
        self, user_id: str, resource: str, entity_id: str, data: dict[str, Any]
    ) -> dict[str, Any]:
        async with self._uow() as work:
            row = await work.repo(JA_REPO).update_resource(user_id, resource, entity_id, data)
            await work.commit()
        return row

    async def delete_resource(self, user_id: str, resource: str, entity_id: str) -> None:
        async with self._uow() as work:
            await work.repo(JA_REPO).delete_resource(user_id, resource, entity_id)
            await work.commit()

    async def profile_autofill_memory(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).profile_autofill_memory(user_id)

    async def dashboard_overview(self, user_id: str) -> dict[str, Any]:
        async with self._uow() as work:
            return await work.repo(JA_REPO).dashboard_overview(user_id)
