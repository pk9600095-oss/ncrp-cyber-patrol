from pathlib import Path
from typing import Any, Dict
try:
    import yaml  # type: ignore
except ImportError:
    yaml = None

ROOT_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT_DIR / "config.yaml"
SCORING_PATH = ROOT_DIR / "scoring_rules.yaml"


def load_config() -> Dict[str, Any]:
    if not CONFIG_PATH.exists():
        return {}
    return yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8")) or {}


def load_scoring_rules() -> Dict[str, Any]:
    if not SCORING_PATH.exists():
        return {"max_category_share": 0.30, "thresholds": {"low_max": 24, "medium_max": 49, "high_max": 74, "critical_min": 75}, "rules": []}
    return yaml.safe_load(SCORING_PATH.read_text(encoding="utf-8")) or {}


def save_scoring_rules(data: Dict[str, Any]) -> None:
    SCORING_PATH.write_text(yaml.safe_dump(data, sort_keys=False), encoding="utf-8")
