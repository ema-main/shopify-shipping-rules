import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useFetcher, Link } from "@remix-run/react";
import {
  AppProvider,
  Page,
  Card,
  ResourceList,
  ResourceItem,
  Text,
  Badge,
  Button,
  ButtonGroup,
  EmptyState,
  InlineStack,
  BlockStack,
  Banner,
  Box,
} from "@shopify/polaris";
import { getAllRules, toggleRule, deleteRule, type ShippingRule } from "~/lib/db.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const rules = getAllRules();
  return json({ rules });
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  const ruleId = parseInt(formData.get("ruleId") as string);

  if (intent === "toggle") {
    const enabled = formData.get("enabled") === "true";
    toggleRule(ruleId, enabled);
    return json({ success: true });
  }

  if (intent === "delete") {
    deleteRule(ruleId);
    return json({ success: true });
  }

  return json({ error: "Unknown intent" }, { status: 400 });
}

function getRuleTypeBadge(type: string) {
  switch (type) {
    case "free_shipping":
      return <Badge tone="success">Free Shipping</Badge>;
    case "conditional":
      return <Badge tone="info">Conditional</Badge>;
    case "local_delivery":
      return <Badge tone="attention">Local Delivery</Badge>;
    default:
      return <Badge>{type}</Badge>;
  }
}

function RuleItem({ rule }: { rule: ShippingRule }) {
  const fetcher = useFetcher();
  const isToggling = fetcher.state !== "idle" && fetcher.formData?.get("intent") === "toggle";
  const isDeleting = fetcher.state !== "idle" && fetcher.formData?.get("intent") === "delete";

  const optimisticEnabled = isToggling
    ? fetcher.formData?.get("enabled") === "true"
    : !!rule.enabled;

  return (
    <ResourceItem
      id={rule.id.toString()}
      accessibilityLabel={`Rule: ${rule.name}`}
      onClick={() => {}}
    >
      <InlineStack align="space-between" blockAlign="center">
        <BlockStack gap="100">
          <InlineStack gap="200" blockAlign="center">
            <Text variant="bodyMd" fontWeight="bold" as="h3">
              {rule.name}
            </Text>
            {getRuleTypeBadge(rule.rule_type)}
            {optimisticEnabled ? (
              <Badge tone="success">Enabled</Badge>
            ) : (
              <Badge tone="critical">Disabled</Badge>
            )}
          </InlineStack>
          {rule.description && (
            <Text variant="bodySm" tone="subdued" as="p">
              {rule.description}
            </Text>
          )}
          <Text variant="bodySm" tone="subdued" as="p">
            Priority: {rule.priority}
          </Text>
        </BlockStack>
        <ButtonGroup>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="toggle" />
            <input type="hidden" name="ruleId" value={rule.id} />
            <input type="hidden" name="enabled" value={optimisticEnabled ? "false" : "true"} />
            <Button
              submit
              loading={isToggling}
              tone={optimisticEnabled ? "critical" : undefined}
            >
              {optimisticEnabled ? "Disable" : "Enable"}
            </Button>
          </fetcher.Form>
          <Button url={`/rules/${rule.id}`}>Edit</Button>
          <fetcher.Form method="post" onSubmit={(e) => {
            if (!confirm("Are you sure you want to delete this rule?")) {
              e.preventDefault();
            }
          }}>
            <input type="hidden" name="intent" value="delete" />
            <input type="hidden" name="ruleId" value={rule.id} />
            <Button submit tone="critical" loading={isDeleting}>
              Delete
            </Button>
          </fetcher.Form>
        </ButtonGroup>
      </InlineStack>
    </ResourceItem>
  );
}

export default function RulesIndex() {
  const { rules } = useLoaderData<typeof loader>();

  return (
    <AppProvider i18n={{}}>
      <Page
        title="Shipping Rules"
        primaryAction={
          <Button variant="primary" url="/rules/new">
            Create Rule
          </Button>
        }
        secondaryActions={[
          { content: "Test Calculator", url: "/calculator" },
        ]}
      >
        <BlockStack gap="400">
          <Banner title="Shopify Shipping Rules" tone="info">
            <p>
              Create custom shipping rules based on cart total, weight, destination, product tags, and postal codes.
              Rules are evaluated in priority order (highest first).
            </p>
          </Banner>

          {rules.length === 0 ? (
            <Card>
              <EmptyState
                heading="No shipping rules yet"
                image=""
                action={{ content: "Create Rule", url: "/rules/new" }}
              >
                <p>
                  Create your first shipping rule to offer conditional rates, free shipping thresholds, or local delivery zones.
                </p>
              </EmptyState>
            </Card>
          ) : (
            <Card padding="0">
              <ResourceList
                resourceName={{ singular: "rule", plural: "rules" }}
                items={rules}
                renderItem={(rule) => <RuleItem rule={rule as ShippingRule} />}
              />
            </Card>
          )}
        </BlockStack>
      </Page>
    </AppProvider>
  );
}
