import { json, type ActionFunctionArgs } from "@remix-run/node";
import { useActionData, Form, useNavigation } from "@remix-run/react";
import {
  AppProvider,
  Page,
  Card,
  FormLayout,
  TextField,
  Button,
  BlockStack,
  Text,
  InlineStack,
  DataTable,
  Banner,
  Divider,
  Box,
} from "@shopify/polaris";
import { useState } from "react";
import { calculateShippingRates, type CartData, type CalculatedRate } from "~/lib/shipping-calculator.server";

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();

  try {
    const cartData: CartData = {
      items: JSON.parse(formData.get("items") as string || "[]"),
      total: parseFloat(formData.get("cartTotal") as string) || 0,
      total_weight: parseFloat(formData.get("totalWeight") as string) || 0,
      destination: {
        country: formData.get("country") as string || "",
        province: formData.get("province") as string || "",
        city: formData.get("city") as string || "",
        postal_code: formData.get("postalCode") as string || "",
      },
    };

    const rates = calculateShippingRates(cartData);
    return json({ rates, cartData });
  } catch (error) {
    console.error("Calculator error:", error);
    return json({ error: "Failed to calculate rates", rates: [], cartData: null }, { status: 500 });
  }
}

interface CartItem {
  id: string;
  quantity: number;
  price: number;
  weight: number;
  tags: string[];
}

export default function Calculator() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isCalculating = navigation.state === "submitting";

  // Cart simulation state
  const [cartTotal, setCartTotal] = useState("100");
  const [totalWeight, setTotalWeight] = useState("2.5");
  const [country, setCountry] = useState("US");
  const [province, setProvince] = useState("CA");
  const [city, setCity] = useState("Los Angeles");
  const [postalCode, setPostalCode] = useState("90210");
  
  // Cart items for tag testing
  const [items, setItems] = useState<CartItem[]>([
    { id: "1", quantity: 2, price: 50, weight: 1.25, tags: ["fragile", "electronics"] }
  ]);

  const addItem = () => {
    setItems([...items, {
      id: crypto.randomUUID(),
      quantity: 1,
      price: 25,
      weight: 0.5,
      tags: [],
    }]);
  };

  const updateItem = (id: string, field: keyof CartItem, value: string | number | string[]) => {
    setItems(items.map(item => 
      item.id === id ? { ...item, [field]: value } : item
    ));
  };

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const formatPrice = (cents: number) => {
    return `$${(cents / 100).toFixed(2)}`;
  };

  const rates = actionData?.rates as CalculatedRate[] | undefined;

  return (
    <AppProvider i18n={{}}>
      <Page
        backAction={{ content: "Rules", url: "/rules" }}
        title="Shipping Calculator"
        subtitle="Test your shipping rules with simulated cart data"
      >
        <Form method="post">
          <BlockStack gap="400">
            <Banner title="Test Mode" tone="info">
              <p>
                Enter cart details below to see which shipping rates would be displayed at checkout.
                This simulates the Shopify Carrier Service API response.
              </p>
            </Banner>

            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Cart Summary</Text>
                <FormLayout>
                  <FormLayout.Group>
                    <TextField
                      label="Cart Total ($)"
                      name="cartTotal"
                      type="number"
                      value={cartTotal}
                      onChange={setCartTotal}
                      autoComplete="off"
                      helpText="Total value of items in cart"
                    />
                    <TextField
                      label="Total Weight (kg)"
                      name="totalWeight"
                      type="number"
                      value={totalWeight}
                      onChange={setTotalWeight}
                      autoComplete="off"
                      helpText="Combined weight of all items"
                    />
                  </FormLayout.Group>
                </FormLayout>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <Text variant="headingMd" as="h2">Shipping Destination</Text>
                <FormLayout>
                  <FormLayout.Group>
                    <TextField
                      label="Country Code"
                      name="country"
                      value={country}
                      onChange={setCountry}
                      autoComplete="off"
                      placeholder="US"
                    />
                    <TextField
                      label="Province/State"
                      name="province"
                      value={province}
                      onChange={setProvince}
                      autoComplete="off"
                      placeholder="CA"
                    />
                  </FormLayout.Group>
                  <FormLayout.Group>
                    <TextField
                      label="City"
                      name="city"
                      value={city}
                      onChange={setCity}
                      autoComplete="off"
                      placeholder="Los Angeles"
                    />
                    <TextField
                      label="Postal Code"
                      name="postalCode"
                      value={postalCode}
                      onChange={setPostalCode}
                      autoComplete="off"
                      placeholder="90210"
                    />
                  </FormLayout.Group>
                </FormLayout>
              </BlockStack>
            </Card>

            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between">
                  <Text variant="headingMd" as="h2">Cart Items (for tag testing)</Text>
                  <Button onClick={addItem}>Add Item</Button>
                </InlineStack>
                
                {items.length === 0 ? (
                  <Banner tone="info">
                    <p>Add items to test product tag conditions.</p>
                  </Banner>
                ) : (
                  <BlockStack gap="300">
                    {items.map((item, index) => (
                      <Card key={item.id} background="bg-surface-secondary">
                        <BlockStack gap="300">
                          <InlineStack align="space-between">
                            <Text variant="bodyMd" fontWeight="semibold" as="span">
                              Item {index + 1}
                            </Text>
                            <Button
                              tone="critical"
                              variant="plain"
                              onClick={() => removeItem(item.id)}
                            >
                              Remove
                            </Button>
                          </InlineStack>
                          <FormLayout>
                            <FormLayout.Group>
                              <TextField
                                label="Quantity"
                                type="number"
                                value={item.quantity.toString()}
                                onChange={(v) => updateItem(item.id, "quantity", parseInt(v) || 1)}
                                autoComplete="off"
                              />
                              <TextField
                                label="Price ($)"
                                type="number"
                                value={item.price.toString()}
                                onChange={(v) => updateItem(item.id, "price", parseFloat(v) || 0)}
                                autoComplete="off"
                              />
                              <TextField
                                label="Weight (kg)"
                                type="number"
                                value={item.weight.toString()}
                                onChange={(v) => updateItem(item.id, "weight", parseFloat(v) || 0)}
                                autoComplete="off"
                              />
                            </FormLayout.Group>
                            <TextField
                              label="Tags"
                              value={item.tags.join(", ")}
                              onChange={(v) => updateItem(item.id, "tags", v.split(",").map(t => t.trim()).filter(Boolean))}
                              autoComplete="off"
                              helpText="Comma-separated product tags"
                            />
                          </FormLayout>
                        </BlockStack>
                      </Card>
                    ))}
                  </BlockStack>
                )}
              </BlockStack>
            </Card>

            <input type="hidden" name="items" value={JSON.stringify(items)} />

            <InlineStack align="center">
              <Button variant="primary" submit loading={isCalculating} size="large">
                Calculate Shipping Rates
              </Button>
            </InlineStack>

            {rates !== undefined && (
              <Card>
                <BlockStack gap="400">
                  <Text variant="headingMd" as="h2">Available Shipping Rates</Text>
                  
                  {rates.length === 0 ? (
                    <Banner tone="warning">
                      <p>No shipping rates available for this cart configuration.</p>
                      <p>Check that you have enabled rules that match these conditions.</p>
                    </Banner>
                  ) : (
                    <DataTable
                      columnContentTypes={["text", "text", "numeric", "text"]}
                      headings={["Service Name", "Service Code", "Price", "Delivery Estimate"]}
                      rows={rates.map(rate => [
                        rate.service_name,
                        rate.service_code,
                        rate.total_price === 0 ? "FREE" : formatPrice(rate.total_price),
                        rate.min_delivery_date && rate.max_delivery_date
                          ? `${rate.min_delivery_date} - ${rate.max_delivery_date}`
                          : rate.min_delivery_date || rate.max_delivery_date || "—",
                      ])}
                    />
                  )}

                  <Divider />

                  <BlockStack gap="200">
                    <Text variant="headingSm" as="h3">Shopify Carrier Service API Response</Text>
                    <Box padding="400" background="bg-surface-secondary" borderRadius="200">
                      <pre style={{ 
                        margin: 0, 
                        fontSize: "12px", 
                        whiteSpace: "pre-wrap",
                        fontFamily: "monospace"
                      }}>
                        {JSON.stringify({
                          rates: rates.map(r => ({
                            service_name: r.service_name,
                            service_code: r.service_code,
                            total_price: r.total_price.toString(),
                            currency: r.currency,
                            min_delivery_date: r.min_delivery_date,
                            max_delivery_date: r.max_delivery_date,
                          }))
                        }, null, 2)}
                      </pre>
                    </Box>
                  </BlockStack>
                </BlockStack>
              </Card>
            )}
          </BlockStack>
        </Form>
      </Page>
    </AppProvider>
  );
}
