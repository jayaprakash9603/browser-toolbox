from __future__ import annotations

from app.core.plugins import Module, ModuleInfo
from app.core.plugins.module import Contributions
from app.modules.ai.api import AITaskSpec


class ExampleClassifierModule(Module):
    info = ModuleInfo(
        id="example_classifier",
        name="Example classifier",
        version="0.1.0",
        description="Demonstrates registering an AI task. Disabled unless configured.",
        optional=("ai",),
    )

    def register_ai_tasks(self, tasks: Contributions[AITaskSpec]) -> None:
        tasks.add(
            AITaskSpec(
                name="example_classifier.label",
                description="Classify short text into positive, negative or neutral.",
                system_prompt="Classify sentiment. Respond in JSON only.",
                user_prompt_template=(
                    'Text: {text}\nReturn JSON like {{"label":"positive","confidence":0.0}}'
                ),
                output_schema={
                    "type": "object",
                    "required": ["label", "confidence"],
                    "properties": {
                        "label": {"type": "string"},
                        "confidence": {"type": "number"},
                    },
                },
                consent="required",
                max_output_tokens=128,
                temperature=0.0,
                tags=("example", "classification"),
            )
        )


MODULE = ExampleClassifierModule()
