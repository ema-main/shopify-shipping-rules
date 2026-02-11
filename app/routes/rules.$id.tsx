import { json, redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, Form, useNavigation } from "@remix-run/react";
import {
  AppProvider,
  Page,
  Card,
  FormLayout,
  TextField,
  Select,
  Button,
  BlockStack,
  Text,
  InlineStack,
  Checkbox,
  Banner,
} from "@shopify/polaris";
import { useState, useEffect } from "react";
import {
  getFullRule,
  updateRule,
  deleteConditionsForRule,
  deleteRatesForRule,
  deleteZonesForRule,
  addCondition,
  addRate,
  addZone,
} from "~/lib/db.server";

export async function loader({ params }: LoaderFunctionArgs) {
  const id = parseInt(params.id!);
  const rule = getFullRule(id);
  
  if (!rule) {
    throw new Response("Rule not found", { status: 404 });
  }
  
  return json({ rule });
}

export async function action({ request, params }: ActionFunctionArgs) {
  const id = parseInt(params.id!);
  const formData = await request.formData();
  
  const name = formData.get("name") as string;
  const description = formData.get("description") as string;
  const priority = parseInt(formData.get("priority") as string) || 0;
  const enabled = formData.get("enabled") === "on";

  if (!name) {
    return json({ error: "Name is required" }, { status: 400 });
  }

  try {
    // Update basic rule info
    updateRule(id, {
      name,
      description: description || null,
      priority,
      enabled: enabled ? 1 : 0,
    });

    // Delete and recreate conditions
    deleteConditionsForRule(id);
    const conditionsJson = formData.get("conditions") as string;
    if (conditionsJson) {
      const conditions = JSON.parse(conditionsJson);
      for (const condition of conditions) {
        addCondition({
          rule_id: id,
          condition_type: condition.type,
          operator: condition.operator,
          value: condition.value,
        });
      }
    }

    // Get rule type to determine which related data to update
    const rule = getFullRule(id);
    if (!rule) {
      return json({ error: "Rule not found" }, { status: 404 });
    }

    if (rule.rule_type === "local_delivery") {
      // Delete and recreate zones
      deleteZonesForRule(id);
      const zonesJson = formData.get("zones") as string;
      if (zonesJson) {
        const zones = JSON.parse(zonesJson);
        for (const zone of zones) {
          addZone({
            rule_id: id,
            zone_name: zone.name,
            postal_codes: zone.postalCodes,
            delivery_fee: parseFloat(zone.fee) || 0,
            min_delivery_days: zone.minDays ? parseInt(zone.minDays) : 1,
            max_delivery_days: zone.maxDays ? parseInt(zone.maxDays) : 3,
          });
        }
      }
    } else {
      // Delete and recreate rates
      deleteRatesForRule(id);
      const ratesJson = formData.get("rates") as string;
      if (ratesJson) {
        const rates = JSON.parse(ratesJson);
        for (const rate of rates) {
          addRate({
            rule_id: id,
            rate_name: rate.name,
            rate_price: parseFloat(rate.price) || 0,
            min_delivery_days: rate.minDays ? parseInt(rate.minDays) : null,
            max_delivery_days: rate.maxDays ? parseInt(rate.maxDays) : null,
          });
        }
      }
    }

    return redirect(`/rules`);
  } catch (error) {
    console.error("Error updating rule:", error);
    return json({ error: "Failed to update rule" }, { status: 500 });
  }
}

const CONDITION_TYPES = [
  { label: "Cart Total", value: "cart_total" },
  { label: "Weight (kg)", value: "weight" },
  { label: "Destination", value: "destination" },
  { label: "Product Tag", value: "product_tag" },
  { label: "Postal Code", value: "postal_code" },
];

const OPERATORS = {
  numeric: [
    { label: "Equals", value: "equals" },
    { label: "Not equals", value: "not_equals" },
    { label: "Greater than", value: "greater_than" },
    { label: "Less than", value: "less_than" },
    { label: "Greater than or equal", value: "greater_than_or_equal" },
    { label: "Less than or equal", value: "less_than_or_equal" },
  ],
  string: [
    { label: "Equals", value: "equals" },
    { label: "Not equals", value: "not_equals" },
    { label: "Contains", value: "contains" },
    { label: "Starts with", value: "starts_with" },
  ],
  postal: [
    { label: "Equals", value: "equals" },
    { label: "Starts with", value: "starts_with" },
    { label: "In list (comma-separated)", value: "in_list" },
  ],
};

function getOperatorsForType(type: string) {
  if (type === "cart_total" || type === "weight") return OPERATORS.numeric;
  if (type === "postal_code") return OPERATORS.postal;
  return OPERATORS.string;
}

interface Condition {
  id: string;
  type: string;
  operator: string;
  value: string;
}

interface Rate {
  id: string;
  name: string;
  price: string;
  minDays: string;
  maxDays: string;
}

interface Zone {
  id: string;
  name: string;
  postalCodes: string;
  fee: string;
  minDays: string;
  maxDays: string;
}

export default function EditRule() {
  const { rule } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  const [name, setName] = useState(rule.name);
  const [description, setDescription] = useState(rule.description || "");
  const [priority, setPriority] = useState(rule.priority.toString());
  const [enabled, setEnabled] = useState(!!rule.enabled);
  
  const [conditions, setConditions] = useState<Condition[]>(() =>
    rule.conditions.map(c => ({
      id: crypto.randomUUID(),
      type: c.condition_type,
      operator: c.operator,
      value: c.value,
    }))
  );

  const [rates, setRates] = useState<Rate[]>(() =>
    rule.rates.map(r => ({
      id: crypto.randomUUID(),
      name: r.rate_name,
      price: r.rate_price.toString(),
      minDays: r.min_delivery_days?.toString() || "",
      maxDays: r.max_delivery_days?.toString() || "",
    }))
  );

  const [zones, setZones] = useState<Zone[]>(() =>
    rule.zones.map(z => ({
      id: crypto.randomUUID(),
      name: z.zone_name,
      postalCodes: z.postal_codes,
      fee: z.delivery_fee.toString(),
      minDays: z.min_delivery_days.toString(),
      maxDays: z.max_delivery_days.toString(),
    }))
  );

  const addNewCondition = () => {
    setConditions([...conditions, {
      id: crypto.randomUUID(),
      type: "cart_total",
      operator: "greater_than_or_equal",
      value: "",
    }]);
  };

  const updateCondition = (id: string, field: keyof Condition, value: string) => {
    setConditions(conditions.map(c => 
      c.id === id ? { ...c, [field]: value } : c
    ));
  };

  const removeCondition = (id: string) => {
    setConditions(conditions.filter(c => c.id !== id));
  };

  const addNewRate = () => {
    setRates([...rates, {
      id: crypto.randomUUID(),
      name: "",
      price: rule.rule_type === "free_shipping" ? "0" : "",
      minDays: "",
      maxDays: "",
    }]);
  };

  const updateRate = (id: string, field: keyof Rate, value: string) => {
    setRates(rates.map(r => 
      r.id === id ? { ...r, [field]: value } : r
    ));
  };

  const removeRate = (id: string) => {
    setRates(rates.filter(r => r.id !== id));
  };

  const addNewZone = () => {
    setZones([...zones, {
      id: crypto.randomUUID(),
      name: "",
      postalCodes: "",
      fee: "",
      minDays: "1",
      maxDays: "3",
    }]);
  };

  const updateZone = (id: string, field: keyof Zone, value: string) => {
    setZones(zones.map(z => 
      z.id === id ? { ...z, [field]: value } : z
    ));
  };

  const removeZone = (id: string) => {
    setZones(zones.filter(z => z.id !== id));
  };

  const getRuleTypeBadgeText = () => {
    switch (rule.rule_type) {
      case "free_shipping": return "Free Shipping Threshold";
      case "conditional": return "Conditional Rate";
      case "local_delivery": return "Local Delivery Zone";
      default: return rule.rule_type;
    }
  };

  return (
    <AppProvider i18n={{}}>
      <Page
        backAction={{ content: "Rules", url: "/rules" }}
        title={`Edit: ${rule.name}`}
        subtitle={getRuleTypeBadgeText()}
      >
        <Form method="post">
          <BlockStack gap="400">
            {actionData?.error && (
              <Banner title="Error" tone="critical">
                <p>{actionData.error}</p>
              </Banner>
            )}

            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Basic Information</Text>
                <FormLayout>
                  <TextField
                    label="Rule Name"
                    name="name"
                    value={name}
                    onChange={setName}
                    autoComplete="off"
                    requiredIndicator
                  />
                  <TextField
                    label="Description"
                    name="description"
                    value={description}
                    onChange={setDescription}
                    autoComplete="off"
                    multiline={2}
                  />
                  <TextField
                    label="Priority"
                    name="priority"
                    type="number"
                    value={priority}
                    onChange={setPriority}
                    autoComplete="off"
                    helpText="Higher priority rules are evaluated first"
                  />
                  <Checkbox
                    label="Enable this rule"
                    name="enabled"
                    checked={enabled}
                    onChange={setEnabled}
                  />
                </FormLayout>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <Text variant="headingMd" as="h2">Conditions</Text>
                  <Button onClick={addNewCondition}>Add Condition</Button>
                </InlineStack>
                
                {conditions.length === 0 ? (
                  <Banner tone="info">
                    <p>No conditions. This rule applies to all orders.</p>
                  </Banner>
                ) : (
                  <BlockStack gap="300">
                    {conditions.map((condition, index) => (
                      <Card key={condition.id} background="bg-surface-secondary">
                        <BlockStack gap="300">
                          <InlineStack align="space-between">
                            <Text variant="bodyMd" fontWeight="semibold" as="span">
                              Condition {index + 1}
                            </Text>
                            <Button
                              tone="critical"
                              variant="plain"
                              onClick={() => removeCondition(condition.id)}
                            >
                              Remove
                            </Button>
                          </InlineStack>
                          <FormLayout>
                            <FormLayout.Group>
                              <Select
                                label="Type"
                                options={CONDITION_TYPES}
                                value={condition.type}
                                onChange={(v) => {
                                  updateCondition(condition.id, "type", v);
                                  updateCondition(condition.id, "operator", getOperatorsForType(v)[0].value);
                                }}
                              />
                              <Select
                                label="Operator"
                                options={getOperatorsForType(condition.type)}
                                value={condition.operator}
                                onChange={(v) => updateCondition(condition.id, "operator", v)}
                              />
                            </FormLayout.Group>
                            <TextField
                              label="Value"
                              value={condition.value}
                              onChange={(v) => updateCondition(condition.id, "value", v)}
                              autoComplete="off"
                              helpText={
                                condition.type === "destination"
                                  ? "Format: country:US or province:CA or city:Toronto"
                                  : condition.type === "postal_code" && condition.operator === "in_list"
                                  ? "Comma-separated postal codes or prefixes"
                                  : undefined
                              }
                            />
                          </FormLayout>
                        </BlockStack>
                      </Card>
                    ))}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>

            {(rule.rule_type === "conditional" || rule.rule_type === "free_shipping") && (
              <Card>
                <BlockStack gap="400">
                  <InlineStack align="space-between">
                    <Text variant="headingMd" as="h2">Shipping Rates</Text>
                    <Button onClick={addNewRate}>Add Rate</Button>
                  </InlineStack>
                  
                  {rates.length === 0 ? (
                    <Banner tone="warning">
                      <p>Add at least one shipping rate.</p>
                    </Banner>
                  ) : (
                    <BlockStack gap="300">
                      {rates.map((rate, index) => (
                        <Card key={rate.id} background="bg-surface-secondary">
                          <BlockStack gap="300">
                            <InlineStack align="space-between">
                              <Text variant="bodyMd" fontWeight="semibold" as="span">
                                Rate {index + 1}
                              </Text>
                              <Button
                                tone="critical"
                                variant="plain"
                                onClick={() => removeRate(rate.id)}
                              >
                                Remove
                              </Button>
                            </InlineStack>
                            <FormLayout>
                              <FormLayout.Group>
                                <TextField
                                  label="Rate Name"
                                  value={rate.name}
                                  onChange={(v) => updateRate(rate.id, "name", v)}
                                  autoComplete="off"
                                />
                                <TextField
                                  label="Price ($)"
                                  type="number"
                                  value={rate.price}
                                  onChange={(v) => updateRate(rate.id, "price", v)}
                                  autoComplete="off"
                                  disabled={rule.rule_type === "free_shipping"}
                                />
                              </FormLayout.Group>
                              <FormLayout.Group>
                                <TextField
                                  label="Min Delivery Days"
                                  type="number"
                                  value={rate.minDays}
                                  onChange={(v) => updateRate(rate.id, "minDays", v)}
                                  autoComplete="off"
                                />
                                <TextField
                                  label="Max Delivery Days"
                                  type="number"
                                  value={rate.maxDays}
                                  onChange={(v) => updateRate(rate.id, "maxDays", v)}
                                  autoComplete="off"
                                />
                              </FormLayout.Group>
                            </FormLayout>
                          </BlockStack>
                        </Card>
                      ))}
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            )}

            {rule.rule_type === "local_delivery" && (
              <Card>
                <BlockStack gap="400">
                  <InlineStack align="space-between">
                    <Text variant="headingMd" as="h2">Delivery Zones</Text>
                    <Button onClick={addNewZone}>Add Zone</Button>
                  </InlineStack>
                  
                  {zones.length === 0 ? (
                    <Banner tone="warning">
                      <p>Add at least one delivery zone.</p>
                    </Banner>
                  ) : (
                    <BlockStack gap="300">
                      {zones.map((zone, index) => (
                        <Card key={zone.id} background="bg-surface-secondary">
                          <BlockStack gap="300">
                            <InlineStack align="space-between">
                              <Text variant="bodyMd" fontWeight="semibold" as="span">
                                Zone {index + 1}
                              </Text>
                              <Button
                                tone="critical"
                                variant="plain"
                                onClick={() => removeZone(zone.id)}
                              >
                                Remove
                              </Button>
                            </InlineStack>
                            <FormLayout>
                              <FormLayout.Group>
                                <TextField
                                  label="Zone Name"
                                  value={zone.name}
                                  onChange={(v) => updateZone(zone.id, "name", v)}
                                  autoComplete="off"
                                />
                                <TextField
                                  label="Delivery Fee ($)"
                                  type="number"
                                  value={zone.fee}
                                  onChange={(v) => updateZone(zone.id, "fee", v)}
                                  autoComplete="off"
                                />
                              </FormLayout.Group>
                              <TextField
                                label="Postal Codes"
                                value={zone.postalCodes}
                                onChange={(v) => updateZone(zone.id, "postalCodes", v)}
                                autoComplete="off"
                                helpText="Comma-separated postal codes or prefixes"
                              />
                              <FormLayout.Group>
                                <TextField
                                  label="Min Delivery Days"
                                  type="number"
                                  value={zone.minDays}
                                  onChange={(v) => updateZone(zone.id, "minDays", v)}
                                  autoComplete="off"
                                />
                                <TextField
                                  label="Max Delivery Days"
                                  type="number"
                                  value={zone.maxDays}
                                  onChange={(v) => updateZone(zone.id, "maxDays", v)}
                                  autoComplete="off"
                                />
                              </FormLayout.Group>
                            </FormLayout>
                          </BlockStack>
                        </Card>
                      ))}
                    </BlockStack>
                  )}
                </BlockStack>
              </Card>
            )}

            <input type="hidden" name="conditions" value={JSON.stringify(conditions)} />
            <input type="hidden" name="rates" value={JSON.stringify(rates)} />
            <input type="hidden" name="zones" value={JSON.stringify(zones)} />

            <InlineStack align="end" gap="200">
              <Button url="/rules">Cancel</Button>
              <Button variant="primary" submit loading={isSubmitting}>
                Save Changes
              </Button>
            </InlineStack>
          </BlockStack>
        </Form>
      </Page>
    </AppProvider>
  );
}
