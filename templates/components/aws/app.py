"""CDK entry point: ``cdk synth`` / ``cdk deploy`` from deploy/aws (see README.md)."""

import os
from pathlib import Path

import aws_cdk as cdk

from stack import AgentPlatformStack, load_components

PROJECT_ROOT = Path(__file__).resolve().parents[2]

app = cdk.App()
AgentPlatformStack(
    app,
    "{{PROJECT_SLUG}}-agents",
    components=load_components(PROJECT_ROOT / ".sdlc" / "components.json"),
    project_root=PROJECT_ROOT,
    env=cdk.Environment(account=os.environ.get("CDK_DEFAULT_ACCOUNT"), region=os.environ.get("CDK_DEFAULT_REGION")),
)
app.synth()
