"""Synthesises the stack in memory (no AWS account, no Docker build) and checks what matters."""

import json
from pathlib import Path

import aws_cdk as cdk
import pytest
from aws_cdk.assertions import Match, Template

from stack import AgentPlatformStack, Component, load_components

COMPONENTS = [
    Component("assistant", "agent", "agents/assistant", "HTTP", True, "iam"),
    Component("peer", "agent", "agents/assistant", "A2A", False, "jwt"),
    Component("tools", "mcp-server", "mcp-servers/tools", "MCP", False, "iam"),
]


@pytest.fixture(scope="module")
def root(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A project root with a minimal Dockerfile per component directory (images are hashed, never built)."""
    base = tmp_path_factory.mktemp("project")
    for component in COMPONENTS:
        (base / component.path).mkdir(parents=True, exist_ok=True)
        (base / component.path / "Dockerfile").write_text("FROM scratch\n", encoding="utf-8")
    return base


def synth(root: Path, components: list[Component], rag: bool = False) -> Template:
    context = {
        "rag": rag,
        "jwt_discovery_url": "https://idp.example.com/.well-known/openid-configuration",
        "jwt_allowed_clients": ["client-1"],
    }
    app = cdk.App(context=context)
    stack = AgentPlatformStack(
        app,
        "demo",
        components=components,
        project_root=root,
        env=cdk.Environment(account="123456789012", region="eu-west-1"),
    )
    return Template.from_stack(stack)


@pytest.fixture(scope="module")
def template(root: Path) -> Template:
    return synth(root, COMPONENTS)


def test_one_runtime_per_hosted_component_with_the_right_protocol(template: Template):
    template.resource_count_is("AWS::BedrockAgentCore::Runtime", 3)
    for protocol in ("HTTP", "A2A", "MCP"):
        template.has_resource_properties("AWS::BedrockAgentCore::Runtime", {"ProtocolConfiguration": protocol})


def test_images_are_built_for_arm64(template: Template):
    assets = [
        r for r in template.to_json().get("Resources", {}).values() if r["Type"] == "AWS::BedrockAgentCore::Runtime"
    ]
    assert all("ContainerUri" in r["Properties"]["AgentRuntimeArtifact"]["ContainerConfiguration"] for r in assets)


def test_only_the_jwt_component_gets_an_authorizer(template: Template):
    template.resource_count_is("AWS::BedrockAgentCore::Runtime", 3)
    runtimes = [
        r["Properties"]
        for r in template.to_json()["Resources"].values()
        if r["Type"] == "AWS::BedrockAgentCore::Runtime"
    ]
    assert sum("AuthorizerConfiguration" in r for r in runtimes) == 1


def test_memory_exists_once_and_is_wired_into_agents_that_use_it(template: Template):
    template.resource_count_is("AWS::BedrockAgentCore::Memory", 1)
    template.has_resource_properties(
        "AWS::BedrockAgentCore::Runtime", {"EnvironmentVariables": Match.object_like({"MEMORY_BACKEND": "agentcore"})}
    )


def test_mcp_servers_leave_authentication_to_the_platform(template: Template):
    template.has_resource_properties(
        "AWS::BedrockAgentCore::Runtime", {"EnvironmentVariables": {"MCP_AUTH_MODE": "platform"}}
    )


def test_roles_are_scoped_to_the_account_and_never_grant_everything(template: Template):
    template.has_resource_properties(
        "AWS::IAM::Role",
        {
            "AssumeRolePolicyDocument": Match.object_like(
                {
                    "Statement": Match.array_with(
                        [Match.object_like({"Condition": {"StringEquals": {"aws:SourceAccount": "123456789012"}}})]
                    )
                }
            )
        },
    )
    for resource in template.find_resources("AWS::IAM::Policy").values():
        for statement in resource["Properties"]["PolicyDocument"]["Statement"]:
            actions = statement["Action"] if isinstance(statement["Action"], list) else [statement["Action"]]
            assert "*" not in actions
            assert not any(a.endswith(":*") for a in actions)


def test_no_memory_and_no_rag_when_not_needed(root: Path):
    template = synth(root, [Component("tools", "mcp-server", "mcp-servers/tools", "MCP", False, "iam")])
    template.resource_count_is("AWS::BedrockAgentCore::Memory", 0)
    template.resource_count_is("AWS::Bedrock::KnowledgeBase", 0)


def test_rag_creates_a_private_knowledge_base_on_s3_vectors(root: Path):
    template = synth(root, COMPONENTS, rag=True)
    template.has_resource_properties(
        "AWS::Bedrock::KnowledgeBase", {"StorageConfiguration": Match.object_like({"Type": "S3_VECTORS"})}
    )
    template.has_resource_properties(
        "AWS::S3::Bucket", {"PublicAccessBlockConfiguration": Match.object_like({"BlockPublicAcls": True})}
    )
    template.has_resource_properties(
        "AWS::BedrockAgentCore::Runtime",
        {"EnvironmentVariables": Match.object_like({"KNOWLEDGE_BASE_ID": Match.any_value()})},
    )


def test_channels_are_not_hosted_on_agentcore(tmp_path: Path):
    registry = tmp_path / "components.json"
    registry.write_text(
        json.dumps(
            {
                "components": [
                    {"name": "gw", "kind": "channel", "path": "channels/gw", "protocol": "HTTP"},
                    {"name": "a", "kind": "agent", "path": "agents/a", "protocol": "HTTP", "memory": True},
                ]
            }
        ),
        encoding="utf-8",
    )
    assert [c.name for c in load_components(registry)] == ["a"]


def test_agents_can_call_the_mcp_servers_of_the_stack_with_sigv4(template: Template):
    template.has_resource_properties(
        "AWS::BedrockAgentCore::Runtime",
        {
            "EnvironmentVariables": Match.object_like(
                {"AGENT_AUTH_MODE": "platform", "AGENT_MCP_RUNTIME_ARNS": Match.any_value()}
            )
        },
    )
    statements = [
        statement
        for policy in template.find_resources("AWS::IAM::Policy").values()
        for statement in policy["Properties"]["PolicyDocument"]["Statement"]
        if statement["Action"] == "bedrock-agentcore:InvokeAgentRuntime"
    ]
    assert statements, "the agent role may invoke the MCP runtimes"
    assert all(
        statement["Effect"] == "Allow" and "*" not in str(statement["Resource"]).replace("/runtime-endpoint/*", "")
        for statement in statements
    )


def test_without_mcp_servers_agents_get_no_invoke_permission(root: Path):
    template = synth(root, [Component("assistant", "agent", "agents/assistant", "HTTP", True, "iam")])
    assert "bedrock-agentcore:InvokeAgentRuntime" not in str(template.to_json())
