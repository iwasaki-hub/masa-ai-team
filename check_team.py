"""Validate project agent definitions using only Python 3.11+."""
from pathlib import Path
import tomllib

folder = Path(__file__).resolve().parent / ".codex" / "agents"
roles = {"product", "architect", "ux", "builder", "quality", "reviewer"}
actual = {path.stem for path in folder.glob("*.toml")}
if actual != roles:
    raise SystemExit(f"Missing: {roles - actual}, unexpected: {actual - roles}")
for role in sorted(roles):
    config = tomllib.loads((folder / f"{role}.toml").read_text(encoding="utf-8"))
    mode = "workspace-write" if role in {"builder", "quality"} else "read-only"
    if config.get("name") != role or config.get("sandbox_mode") != mode:
        raise SystemExit(f"{role}: invalid name or sandbox_mode")
    for key in ("description", "developer_instructions"):
        value = config.get(key)
        if not isinstance(value, str) or not value.strip():
            raise SystemExit(f"{role}: missing {key}")
    print(f"OK {role} ({mode})")
