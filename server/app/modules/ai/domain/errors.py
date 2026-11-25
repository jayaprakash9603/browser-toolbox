from __future__ import annotations


class AiDomainError(Exception):
    """Base for AI rules that adapters map to HTTP problems."""


class ConsentRequired(AiDomainError):
    def __init__(self, task: str) -> None:
        super().__init__(f"consent is required for task {task!r}")
        self.task = task


class LimitExceeded(AiDomainError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail)


class UnknownTask(AiDomainError):
    def __init__(self, name: str) -> None:
        super().__init__(f"unknown AI task {name!r}")
        self.name = name


class SchemaValidationFailed(AiDomainError):
    def __init__(self, detail: str) -> None:
        super().__init__(detail)


class ProviderUnavailable(AiDomainError):
    def __init__(self, provider: str, detail: str) -> None:
        super().__init__(f"{provider}: {detail}")
        self.provider = provider
