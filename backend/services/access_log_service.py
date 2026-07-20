import os
import json
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any

LOG_DIR = Path(__file__).parent.parent / "logs"
LOG_FILE = LOG_DIR / "access.log"

# Max entries kept in memory cache for quick retrieval
_memory_logs: List[Dict[str, Any]] = []


def _ensure_log_file():
    if not LOG_DIR.exists():
        LOG_DIR.mkdir(parents=True, exist_ok=True)
    if not LOG_FILE.exists():
        LOG_FILE.touch()


def log_access(ip: str, method: str, path: str, status_code: int, user_agent: str) -> Dict[str, Any]:
    """Record a single HTTP access log entry."""
    now = datetime.now()
    timestamp_str = now.strftime("%Y-%m-%d %H:%M:%S")
    hour_key = now.strftime("%Y-%m-%d %H:00")

    entry = {
        "timestamp": timestamp_str,
        "hour": hour_key,
        "ip": ip or "127.0.0.1",
        "method": method,
        "path": path,
        "status_code": status_code,
        "user_agent": user_agent or "Unknown",
    }

    _memory_logs.append(entry)
    if len(_memory_logs) > 2000:
        _memory_logs.pop(0)

    try:
        _ensure_log_file()
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except Exception as err:
        print(f"[AccessLog] Write error: {err}")

    return entry


def get_recent_logs(limit: int = 100) -> List[Dict[str, Any]]:
    """Retrieve recent access logs."""
    if _memory_logs:
        return list(reversed(_memory_logs[-limit:]))

    _ensure_log_file()
    logs: List[Dict[str, Any]] = []
    try:
        with open(LOG_FILE, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        logs.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue
    except Exception:
        pass

    return list(reversed(logs[-limit:]))


def get_hourly_summary() -> List[Dict[str, Any]]:
    """Aggregate logs by hour showing access count and unique IPs per hour."""
    _ensure_log_file()
    all_entries: List[Dict[str, Any]] = []

    if _memory_logs:
        all_entries = _memory_logs
    else:
        try:
            with open(LOG_FILE, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line:
                        try:
                            all_entries.append(json.loads(line))
                        except json.JSONDecodeError:
                            continue
        except Exception:
            pass

    hourly_map: Dict[str, Dict[str, Any]] = {}
    for entry in all_entries:
        hour = entry.get("hour", "Unknown")
        ip = entry.get("ip", "Unknown")

        if hour not in hourly_map:
            hourly_map[hour] = {
                "hour": hour,
                "count": 0,
                "ips": set(),
            }

        hourly_map[hour]["count"] += 1
        hourly_map[hour]["ips"].add(ip)

    summary = []
    for hour in sorted(hourly_map.keys(), reverse=True):
        item = hourly_map[hour]
        summary.append({
            "hour": item["hour"],
            "count": item["count"],
            "unique_ips": len(item["ips"]),
            "ips": sorted(list(item["ips"])),
        })

    return summary
