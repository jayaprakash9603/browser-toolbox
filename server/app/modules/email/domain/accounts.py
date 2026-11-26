from __future__ import annotations


def mailbox_aad(account_id: str) -> str:
    return f"email_account:{account_id}"


def mailbox_refresh_aad(account_id: str) -> str:
    return f"email_account_refresh:{account_id}"
