"""AgentCore Runtime for every agent and MCP server in the component registry, plus Memory and optional RAG.

The registry is .sdlc/components.json. RAG is a Bedrock Knowledge Base on S3 Vectors. Channel gateways need a public
HTTPS endpoint and are not hosted here: use the Helm chart (deploy/charts/component) or any container service.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

import aws_cdk as cdk
from aws_cdk import aws_bedrock as bedrock
from aws_cdk import aws_bedrockagentcore as agentcore
from aws_cdk import aws_ecr_assets as ecr_assets
from aws_cdk import aws_iam as iam
from aws_cdk import aws_s3 as s3
from aws_cdk import aws_s3vectors as s3vectors

if TYPE_CHECKING:
    from pathlib import Path

    from constructs import Construct

DEFAULT_EMBEDDING_MODEL = "amazon.titan-embed-text-v2:0"  # nosemgrep: kit-bedrock-model-id-literal
HOSTED_KINDS = ("agent", "mcp-server")
PROTOCOLS = {"HTTP": "HTTP", "A2A": "A2A", "MCP": "MCP"}
MEMORY_ACTIONS = [
    "bedrock-agentcore:CreateEvent",
    "bedrock-agentcore:GetEvent",
    "bedrock-agentcore:ListEvents",
    "bedrock-agentcore:ListSessions",
    "bedrock-agentcore:ListMemoryRecords",
    "bedrock-agentcore:GetMemoryRecord",
    "bedrock-agentcore:RetrieveMemoryRecords",
]


@dataclass(frozen=True, slots=True)
class Component:
    """One entry of .sdlc/components.json (written by scripts/add-component.mjs)."""

    name: str
    kind: str
    path: str
    protocol: str
    memory: bool
    auth: str


def load_components(registry: Path) -> list[Component]:
    """Read the registry; only agents and MCP servers are hosted on AgentCore Runtime."""
    data = json.loads(registry.read_text(encoding="utf-8"))
    items = [
        Component(c["name"], c["kind"], c["path"], c["protocol"], bool(c.get("memory")), c.get("auth", "iam"))
        for c in data["components"]
    ]
    return [c for c in items if c.kind in HOSTED_KINDS]


def _snake(name: str) -> str:
    return name.replace("-", "_")


class AgentPlatformStack(cdk.Stack):
    """Everything an agent project needs on AWS, driven by the component registry."""

    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        components: list[Component],
        project_root: Path,
        **kwargs: Any,  # noqa: ANN401
    ) -> None:
        """Create memory, optional RAG and one runtime (with role and arm64 image) per component."""
        super().__init__(scope, construct_id, **kwargs)
        self.components = components
        self.memory = self._memory() if any(c.memory for c in components) else None
        self.knowledge_base = self._rag() if self.node.try_get_context("rag") else None
        self.runtimes: dict[str, agentcore.CfnRuntime] = {}
        for component in sorted(
            components, key=lambda c: c.kind != "mcp-server"
        ):  # MCP servers first: agents call them
            self.runtimes[component.name] = self._runtime(component, project_root)

    def _memory(self) -> agentcore.CfnMemory:
        """Short-term events (90 days) plus long-term semantic and summary records, per actor and session."""
        strategy = agentcore.CfnMemory.MemoryStrategyProperty
        return agentcore.CfnMemory(
            self,
            "Memory",
            name=f"{_snake(self.stack_name)}_memory",
            event_expiry_duration=90,
            memory_strategies=[
                strategy(
                    semantic_memory_strategy=agentcore.CfnMemory.SemanticMemoryStrategyProperty(
                        name="facts", namespaces=["/facts/{actorId}"]
                    )
                ),
                strategy(
                    summary_memory_strategy=agentcore.CfnMemory.SummaryMemoryStrategyProperty(
                        name="summaries", namespaces=["/summaries/{actorId}/{sessionId}"]
                    )
                ),
            ],
        )

    def _rag(self) -> bedrock.CfnKnowledgeBase:
        """A Bedrock Knowledge Base on Amazon S3 Vectors, fed from a private, encrypted S3 bucket."""
        dimension = int(self.node.try_get_context("embedding_dimension") or 1024)
        model_id = str(self.node.try_get_context("embedding_model_id") or DEFAULT_EMBEDDING_MODEL)
        model_arn = f"arn:aws:bedrock:{self.region}::foundation-model/{model_id}"
        docs = s3.Bucket(
            self,
            "Documents",
            block_public_access=s3.BlockPublicAccess.BLOCK_ALL,
            encryption=s3.BucketEncryption.S3_MANAGED,
            enforce_ssl=True,
            versioned=True,
            removal_policy=cdk.RemovalPolicy.RETAIN,
        )
        vectors = s3vectors.CfnVectorBucket(self, "VectorBucket")
        index = s3vectors.CfnIndex(
            self,
            "VectorIndex",
            vector_bucket_arn=vectors.attr_vector_bucket_arn,
            index_name="documents",
            data_type="float32",
            dimension=dimension,
            distance_metric="cosine",
            metadata_configuration=s3vectors.CfnIndex.MetadataConfigurationProperty(
                non_filterable_metadata_keys=["AMAZON_BEDROCK_TEXT", "AMAZON_BEDROCK_METADATA"]
            ),
        )
        role = iam.Role(
            self,
            "KnowledgeBaseRole",
            assumed_by=iam.ServicePrincipal(
                "bedrock.amazonaws.com", conditions={"StringEquals": {"aws:SourceAccount": self.account}}
            ),
        )
        role.add_to_policy(iam.PolicyStatement(actions=["bedrock:InvokeModel"], resources=[model_arn]))
        docs.grant_read(role)
        role.add_to_policy(
            iam.PolicyStatement(
                actions=[
                    "s3vectors:GetIndex",
                    "s3vectors:QueryVectors",
                    "s3vectors:PutVectors",
                    "s3vectors:GetVectors",
                    "s3vectors:DeleteVectors",
                ],
                resources=[index.attr_index_arn],
            )
        )
        kb = bedrock.CfnKnowledgeBase(
            self,
            "KnowledgeBase",
            name=f"{self.stack_name}-kb",
            role_arn=role.role_arn,
            knowledge_base_configuration=bedrock.CfnKnowledgeBase.KnowledgeBaseConfigurationProperty(
                type="VECTOR",
                vector_knowledge_base_configuration=bedrock.CfnKnowledgeBase.VectorKnowledgeBaseConfigurationProperty(
                    embedding_model_arn=model_arn
                ),
            ),
            storage_configuration=bedrock.CfnKnowledgeBase.StorageConfigurationProperty(
                type="S3_VECTORS",
                s3_vectors_configuration=bedrock.CfnKnowledgeBase.S3VectorsConfigurationProperty(
                    index_arn=index.attr_index_arn
                ),
            ),
        )
        kb.node.add_dependency(role)
        bedrock.CfnDataSource(
            self,
            "DocumentsSource",
            name="documents",
            knowledge_base_id=kb.attr_knowledge_base_id,
            data_source_configuration=bedrock.CfnDataSource.DataSourceConfigurationProperty(
                type="S3",
                s3_configuration=bedrock.CfnDataSource.S3DataSourceConfigurationProperty(bucket_arn=docs.bucket_arn),
            ),
        )
        cdk.CfnOutput(self, "KnowledgeBaseId", value=kb.attr_knowledge_base_id)
        cdk.CfnOutput(self, "DocumentsBucket", value=docs.bucket_name)
        return kb

    def _role(self, component: Component, image: ecr_assets.DockerImageAsset) -> iam.Role:
        role = iam.Role(
            self,
            f"{component.name}-role",
            assumed_by=iam.ServicePrincipal(
                "bedrock-agentcore.amazonaws.com", conditions={"StringEquals": {"aws:SourceAccount": self.account}}
            ),
        )
        image.repository.grant_pull(role)
        role.add_to_policy(
            iam.PolicyStatement(actions=["ecr:GetAuthorizationToken"], resources=["*"])
        )  # the API has no resource
        role.add_to_policy(
            iam.PolicyStatement(
                actions=["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"],
                resources=[f"arn:aws:logs:{self.region}:{self.account}:log-group:/aws/bedrock-agentcore/runtimes/*"],
            )
        )
        role.add_to_policy(
            iam.PolicyStatement(actions=["xray:PutTraceSegments", "xray:PutTelemetryRecords"], resources=["*"])
        )  # X-Ray has no resource-level permissions
        role.add_to_policy(
            iam.PolicyStatement(
                actions=["cloudwatch:PutMetricData"],
                resources=["*"],
                conditions={"StringEquals": {"cloudwatch:namespace": "bedrock-agentcore"}},
            )
        )
        if component.kind == "agent":
            role.add_to_policy(
                iam.PolicyStatement(
                    actions=["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
                    resources=[
                        "arn:aws:bedrock:*::foundation-model/*",
                        f"arn:aws:bedrock:*:{self.account}:inference-profile/*",
                    ],
                )
            )
            mcp_arns = self._mcp_runtime_arns()
            if mcp_arns:  # the agent signs its calls to the MCP servers of this stack with SigV4
                role.add_to_policy(
                    iam.PolicyStatement(
                        actions=["bedrock-agentcore:InvokeAgentRuntime"],
                        resources=[*mcp_arns, *[cdk.Fn.join("", [arn, "/runtime-endpoint/*"]) for arn in mcp_arns]],
                    )
                )
            if component.memory and self.memory is not None:
                role.add_to_policy(iam.PolicyStatement(actions=MEMORY_ACTIONS, resources=[self.memory.attr_memory_arn]))
            if self.knowledge_base is not None:
                role.add_to_policy(
                    iam.PolicyStatement(
                        actions=["bedrock:Retrieve"], resources=[self.knowledge_base.attr_knowledge_base_arn]
                    )
                )
        return role

    def _mcp_runtime_arns(self) -> list[str]:
        """ARNs (tokens) of the MCP server runtimes of this stack."""
        names = {c.name for c in self.components if c.kind == "mcp-server"}
        return [runtime.attr_agent_runtime_arn for name, runtime in self.runtimes.items() if name in names]

    def _environment(self, component: Component) -> dict[str, str]:
        if component.kind == "mcp-server":
            return {
                "MCP_AUTH_MODE": "platform"
            }  # AgentCore authenticates (SigV4 or JWT) before the request reaches the container
        # AgentCore authenticates callers (IAM or JWT) before a request reaches the agent.
        env = {"AGENT_PROTOCOL": component.protocol.lower(), "AGENT_AUTH_MODE": "platform"}
        mcp_arns = self._mcp_runtime_arns()
        if mcp_arns:
            env["AGENT_MCP_RUNTIME_ARNS"] = cdk.Fn.join(",", mcp_arns)
        if component.memory and self.memory is not None:
            env |= {"MEMORY_BACKEND": "agentcore", "MEMORY_ID": self.memory.attr_memory_id}
        if self.knowledge_base is not None:
            env["KNOWLEDGE_BASE_ID"] = self.knowledge_base.attr_knowledge_base_id
        return env

    def _runtime(self, component: Component, project_root: Path) -> agentcore.CfnRuntime:
        image = ecr_assets.DockerImageAsset(
            self,
            f"{component.name}-image",
            directory=str(project_root / component.path),
            platform=ecr_assets.Platform.LINUX_ARM64,
        )  # AgentCore Runtime runs arm64 containers
        authorizer = None
        if component.auth == "jwt":
            authorizer = agentcore.CfnRuntime.AuthorizerConfigurationProperty(
                custom_jwt_authorizer=agentcore.CfnRuntime.CustomJWTAuthorizerConfigurationProperty(
                    discovery_url=str(self.node.try_get_context("jwt_discovery_url")),
                    allowed_clients=list(self.node.try_get_context("jwt_allowed_clients") or []),
                )
            )
        runtime = agentcore.CfnRuntime(
            self,
            f"{component.name}-runtime",
            agent_runtime_name=_snake(f"{self.stack_name}_{component.name}"),
            role_arn=self._role(component, image).role_arn,
            agent_runtime_artifact=agentcore.CfnRuntime.AgentRuntimeArtifactProperty(
                container_configuration=agentcore.CfnRuntime.ContainerConfigurationProperty(
                    container_uri=image.image_uri
                )
            ),
            network_configuration=agentcore.CfnRuntime.NetworkConfigurationProperty(network_mode="PUBLIC"),
            protocol_configuration=PROTOCOLS[component.protocol],
            environment_variables=self._environment(component),
            authorizer_configuration=authorizer,
        )
        cdk.CfnOutput(self, f"{component.name}-arn", value=runtime.attr_agent_runtime_arn)
        return runtime
