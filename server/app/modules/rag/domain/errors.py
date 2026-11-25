class UnknownRagSource(Exception):
    def __init__(self, source_id: str) -> None:
        super().__init__(f"unknown RAG source: {source_id}")
        self.source_id = source_id
