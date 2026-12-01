import os

import uvicorn


def main() -> None:
    host = os.environ.get("ORCHESTRATOR_WORKER_HOST", "127.0.0.1").strip() or "127.0.0.1"
    raw_port = os.environ.get("ORCHESTRATOR_WORKER_PORT", "9090").strip() or "9090"
    if not raw_port.isdigit():
        raise SystemExit("ORCHESTRATOR_WORKER_PORT must be an integer.")
    port = int(raw_port)
    if port < 1 or port > 65535:
        raise SystemExit("ORCHESTRATOR_WORKER_PORT is out of range.")
    uvicorn.run("worker.app:app", host=host, port=port)


if __name__ == "__main__":
    main()
