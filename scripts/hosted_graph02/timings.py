"""Relative monotonic observations; no wall-clock, paths or exception text."""
import math
import time

STAGES = ("DOWNLOAD_PINNED_GRADLE", "INSTALL_LOCKED_PUBLIC_NPM",
          "GRADLE_FIRST_OBSERVATION", "ERROR_CLASSIFICATION", "CACHE_COLLECTION",
          "TASK_ENTRY_COLLECTION", "GRAPH_COLLECTION", "METADATA_COLLECTION")


class StageTimings:
    def __init__(self, origin=None, clock=None):
        self.clock = clock or time.monotonic
        self.origin = self.clock() if origin is None else origin
        self.records = {name: {"status": "NOT_ENTERED", "startedMs": None,
                              "endedMs": None, "elapsedMs": None} for name in STAGES}

    def _offset(self):
        value = (self.clock() - self.origin) * 1000
        if not math.isfinite(value) or value < 0:
            raise ValueError("MONOTONIC_CLOCK_INVALID")
        return int(value)

    def run(self, name, operation, *, process=False):
        if name not in self.records or self.records[name]["status"] != "NOT_ENTERED":
            raise ValueError("TIMING_STAGE_INVALID")
        row = self.records[name]
        row.update(status="RUNNING", startedMs=self._offset())
        status = "FAILED"
        try:
            result = operation()
            status = "COMPLETED"
            if process:
                code = result.get("code") if isinstance(result, dict) else None
                if code == "EXECUTION_DEADLINE":
                    status = "TIMED_OUT"
                elif code in ("PROCESS_OUTPUT_LIMIT", "PROCESS_INTERRUPTED"):
                    status = "INTERRUPTED"
                elif code != "PROCESS_FINISHED" or result.get("exitCode") != 0:
                    status = "FAILED"
            return result
        except (KeyboardInterrupt, SystemExit):
            status = "INTERRUPTED"
            raise
        except TimeoutError:
            status = "TIMED_OUT"
            raise
        except Exception as error:
            if str(error) == "EXECUTION_DEADLINE":
                status = "TIMED_OUT"
            raise
        finally:
            try:
                end = self._offset()
                if end < row["startedMs"]:
                    raise ValueError("MONOTONIC_CLOCK_INVALID")
                row.update(endedMs=end, elapsedMs=end - row["startedMs"], status=status)
            except ValueError:
                row.update(status="CLOCK_INVALID", endedMs=None, elapsedMs=None)

    def as_dict(self):
        return {"schemaVersion": 1, "clock": "MONOTONIC_RELATIVE_MS",
                "scope": "SUPERVISED_STAGE_INTERVALS", "stages": self.records}
