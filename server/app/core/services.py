"""Service keys for platform services every module may resolve from the container."""

from __future__ import annotations

from app.core.config import Settings
from app.core.container import ServiceKey
from app.core.db.uow import RepositoryRegistry
from app.core.events.bus import EventBus
from app.core.events.outbox import OutboxDispatcher
from app.core.events.realtime import RealtimeBroker
from app.core.http.client import RATE_LIMITER, TOKEN_HASHER
from app.core.http.idempotency import DATABASE
from app.core.jobs import JobQueue, TaskRegistry
from app.core.mail import TransactionalMailer
from app.core.observability import Metrics
from app.core.plugins.loader import ModulePlan
from app.core.plugins.module import ExtensionRegistry
from app.core.plugins.runtime import ModuleRuntime
from app.core.ports import UowFactory
from app.core.query.cursor import CursorCodec
from app.core.runtime.config import RuntimeControl
from app.core.security.crypto import KeyRing
from app.core.security.passwords import Passwords
from app.core.security.principal import PERMISSIONS
from app.core.security.redaction import SecretScanner
from app.core.security.safe_http import SafeHttpClient

SETTINGS = ServiceKey[Settings]("core.settings")
MODULE_PLAN = ServiceKey[ModulePlan]("core.module_plan")
EXTENSIONS = ServiceKey[ExtensionRegistry]("core.extensions")
REPOSITORIES = ServiceKey[RepositoryRegistry]("core.repositories")
UOW = ServiceKey[UowFactory]("core.uow")
EVENT_BUS = ServiceKey[EventBus]("core.event_bus")
OUTBOX = ServiceKey[OutboxDispatcher]("core.outbox")
REALTIME = ServiceKey[RealtimeBroker]("core.realtime")
KEYRING = ServiceKey[KeyRing]("core.keyring")
PASSWORDS = ServiceKey[Passwords]("core.passwords")
SCANNER = ServiceKey[SecretScanner]("core.secret_scanner")
MAILER = ServiceKey[TransactionalMailer]("core.mailer")
TASKS = ServiceKey[TaskRegistry]("core.tasks")
JOBS = ServiceKey[JobQueue]("core.jobs")
CURSORS = ServiceKey[CursorCodec]("core.cursors")
METRICS = ServiceKey[Metrics]("core.metrics")
MODULES = ServiceKey[ModuleRuntime]("core.modules")
RUNTIME = ServiceKey[RuntimeControl]("core.runtime_config")
SAFE_HTTP = ServiceKey[SafeHttpClient]("core.safe_http")

__all__ = [
    "CURSORS",
    "DATABASE",
    "EVENT_BUS",
    "EXTENSIONS",
    "JOBS",
    "KEYRING",
    "MAILER",
    "METRICS",
    "MODULES",
    "MODULE_PLAN",
    "OUTBOX",
    "PASSWORDS",
    "PERMISSIONS",
    "RATE_LIMITER",
    "REALTIME",
    "REPOSITORIES",
    "RUNTIME",
    "SAFE_HTTP",
    "SCANNER",
    "SETTINGS",
    "TASKS",
    "TOKEN_HASHER",
    "UOW",
]
