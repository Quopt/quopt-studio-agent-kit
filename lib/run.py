# Copyright (C) 2026 Quopt IT Services B.V.
# SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial
# Part of the Quopt Studio agent kit. Dual licensed, see LICENSING.md.
#
# Validate or run a workflow with the compute core of Quopt Studio, the same code the browser runs.
#   run.py validate <workflow.json>
#   run.py run <workflow.json> <files.json>     files.json: {path in the workflow: file on this computer}
import json
import pathlib
import sys

HOME = pathlib.Path(__file__).resolve().parents[1] / ".studio"
STEPS = HOME / "app" / "steps"  # one folder per step type; the registry makes their code importable
sys.path[:0] = [str(HOME / "app" / "python")]

from qstudio import local_io, pipeline  # noqa: E402
from qstudio.registry import Registry  # noqa: E402

wf = json.loads(pathlib.Path(sys.argv[2]).read_text(encoding="utf-8"))
reg = Registry.from_dir(STEPS)
if sys.argv[1] == "validate":
    print(json.dumps({"errors": pipeline.validate(wf, reg)}))
    sys.exit()

files = json.loads(pathlib.Path(sys.argv[3]).read_text(encoding="utf-8"))
inside = {k: str(pathlib.Path(v).relative_to(HOME)) for k, v in files.items()}
ctx = pipeline.Context(lambda p: local_io.LocalFile(inside.get(p, p), HOME), None,
                       local_path=lambda p: str(local_io.resolve(inside.get(p, p), HOME)), dataset_fp=lambda p: f"file:{p}")
stdout, sys.stdout = sys.stdout, sys.stderr  # what a code step prints must not mix with the result
try:
    out = pipeline.run_to_json(wf, reg, ctx, max_rows=100_000)
except pipeline.WorkflowError as e:
    out = {"errors": e.errors}
except pipeline.StepError as e:
    out = {"errors": [str(e)], "step": e.step_id}
sys.stdout = stdout
print(json.dumps(out, allow_nan=False))
