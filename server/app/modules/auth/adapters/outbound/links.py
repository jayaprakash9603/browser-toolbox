from __future__ import annotations


class PublicLinks:
    """Links in account emails. The token goes in the fragment so it never reaches server logs,
    proxies or Referer headers."""

    def __init__(self, public_url: str, api_prefix: str = "/api/v1") -> None:
        self._base = public_url.rstrip("/") + api_prefix + "/auth/pages"

    def reset(self, token: str) -> str:
        return f"{self._base}/reset#token={token}"

    def verify(self, token: str) -> str:
        return f"{self._base}/verify#token={token}"
