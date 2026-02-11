import { json, type ActionFunctionArgs } from "@remix-run/node";
import { calculateShippingRates, formatForShopify, type CartData } from "~/lib/shipping-calculator.server";

/**
 * Shopify Carrier Service API endpoint
 * 
 * This endpoint receives rate requests from Shopify when a customer
 * reaches checkout. It returns available shipping rates based on
 * your configured rules.
 * 
 * To use this with Shopify:
 * 1. Create a Carrier Service via Shopify Admin API
 * 2. Set the callback_url to this endpoint
 * 3. Enable the carrier service in your shipping settings
 */

interface ShopifyRateRequest {
  rate: {
    origin: {
      country: string;
      postal_code: string;
      province: string;
      city: string;
      name: string;
      address1: string;
      address2: string;
      address3: string;
      phone: string;
      fax: string;
      email: string;
      address_type: string;
      company_name: string;
    };
    destination: {
      country: string;
      postal_code: string;
      province: string;
      city: string;
      name: string;
      address1: string;
      address2: string;
      address3: string;
      phone: string;
      fax: string;
      email: string;
      address_type: string;
      company_name: string;
    };
    items: Array<{
      name: string;
      sku: string;
      quantity: number;
      grams: number;
      price: number;
      vendor: string;
      requires_shipping: boolean;
      taxable: boolean;
      fulfillment_service: string;
      properties: Record<string, string>;
      product_id: number;
      variant_id: number;
    }>;
    currency: string;
    locale: string;
  };
}

export async function action({ request }: ActionFunctionArgs) {
  // Verify this is a POST request
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const shopifyRequest: ShopifyRateRequest = await request.json();
    const { rate } = shopifyRequest;

    // Calculate cart totals
    const totalPrice = rate.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const totalWeight = rate.items.reduce((sum, item) => sum + (item.grams * item.quantity / 1000), 0); // Convert grams to kg

    // Build cart data for our calculator
    // Note: In a real implementation, you'd fetch product tags from Shopify API
    const cartData: CartData = {
      items: rate.items.map(item => ({
        id: item.variant_id.toString(),
        quantity: item.quantity,
        price: item.price / 100, // Shopify sends price in cents
        weight: item.grams / 1000, // Convert to kg
        tags: [], // Would need to fetch from Shopify API
      })),
      total: totalPrice / 100, // Convert to dollars
      total_weight: totalWeight,
      destination: {
        country: rate.destination.country,
        province: rate.destination.province,
        city: rate.destination.city,
        postal_code: rate.destination.postal_code,
      },
    };

    // Calculate rates using our rules engine
    const calculatedRates = calculateShippingRates(cartData);
    
    // Format for Shopify
    const response = formatForShopify(calculatedRates);

    return json(response);
  } catch (error) {
    console.error("Carrier service error:", error);
    // Return empty rates on error (Shopify will use fallback rates)
    return json({ rates: [] });
  }
}

// Handle GET requests for testing
export async function loader() {
  return json({
    message: "Shopify Carrier Service API",
    endpoints: {
      POST: "Submit rate request from Shopify",
    },
    documentation: "https://shopify.dev/docs/apps/build/fulfillment/delivery-and-carrier-apps/carrier-service",
  });
}
