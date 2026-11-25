from __future__ import annotations

from typing import Literal, cast

from app.modules.ai.adapters.outbound.fake import FakeEmbeddings, FakeLLM, FakeStream
from app.modules.ai.adapters.outbound.ollama import OllamaEmbeddings, OllamaLLM
from app.modules.ai.adapters.outbound.openai_compat import (
    OpenAICompatibleEmbeddings,
    OpenAICompatibleLLM,
)
from app.modules.ai.application.ports import EmbeddingPort, LLMPort, StreamPort
from app.modules.ai.plugin import AiSettings

ProviderKind = Literal["fake", "ollama", "openai"]


class BuiltProviders:
    def __init__(
        self,
        *,
        kind: ProviderKind,
        llm: LLMPort,
        embeddings: EmbeddingPort,
        stream: StreamPort,
    ) -> None:
        self.kind = kind
        self.llm = llm
        self.embeddings = embeddings
        self.stream = stream


def _ollama(settings: AiSettings) -> BuiltProviders:
    base_url = str(settings.ollama_base_url)
    chat_model = str(settings.ollama_chat_model)
    embed_model = str(settings.ollama_embed_model)
    timeout = float(settings.provider_timeout_s)
    llm = OllamaLLM(base_url=base_url, default_model=chat_model, timeout_s=timeout)
    embeddings = OllamaEmbeddings(base_url=base_url, default_model=embed_model, timeout_s=timeout)
    return BuiltProviders(
        kind="ollama",
        llm=llm,
        embeddings=embeddings,
        stream=cast(StreamPort, llm),
    )


def _openai(settings: AiSettings) -> BuiltProviders:
    api_key = settings.openai_api_key
    secret = api_key.get_secret_value() if api_key is not None else None
    if not secret:
        raise RuntimeError("openai provider requires modules.ai.openai_api_key")
    base_url = str(settings.openai_base_url)
    chat_model = str(settings.openai_chat_model)
    embed_model = str(settings.openai_embed_model)
    timeout = float(settings.provider_timeout_s)
    llm = OpenAICompatibleLLM(
        base_url=base_url,
        api_key=secret,
        default_model=chat_model,
        timeout_s=timeout,
    )
    embeddings = OpenAICompatibleEmbeddings(
        base_url=base_url,
        api_key=secret,
        default_model=embed_model,
        timeout_s=timeout,
    )
    return BuiltProviders(
        kind="openai",
        llm=llm,
        embeddings=embeddings,
        stream=cast(StreamPort, llm),
    )


def _fake(settings: AiSettings) -> BuiltProviders:
    llm = FakeLLM()
    embeddings = FakeEmbeddings(dimensions=settings.vector_dimensions)
    stream = FakeStream()
    return BuiltProviders(kind="fake", llm=llm, embeddings=embeddings, stream=stream)


def build_providers(settings: AiSettings) -> BuiltProviders:
    if settings.provider == "ollama":
        return _ollama(settings)
    if settings.provider == "openai":
        return _openai(settings)
    return _fake(settings)
