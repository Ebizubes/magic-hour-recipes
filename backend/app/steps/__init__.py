"""Step registry. Every `Step` subclass in this package registers itself."""

from __future__ import annotations

import importlib
import pkgutil

from .base import Step

REGISTRY: dict[str, type[Step]] = {}


def _discover() -> None:
    for mod in pkgutil.iter_modules(__path__):
        if mod.name.startswith("_") or mod.name == "base":
            continue
        module = importlib.import_module(f"{__name__}.{mod.name}")
        for obj in vars(module).values():
            if isinstance(obj, type) and issubclass(obj, Step) and obj is not Step and hasattr(obj, "type"):
                REGISTRY[obj.type] = obj


def get_step(step_type: str) -> Step:
    if step_type not in REGISTRY:
        raise KeyError(f"Unknown step type '{step_type}'")
    return REGISTRY[step_type]()


_discover()
