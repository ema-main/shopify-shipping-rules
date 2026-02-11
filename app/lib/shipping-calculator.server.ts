import {
  getAllRules,
  getConditionsForRule,
  getRatesForRule,
  getZonesForRule,
  type ShippingRule,
  type RuleCondition,
  type ShippingRate,
  type LocalDeliveryZone,
} from "./db.server";

export interface CartItem {
  id: string;
  quantity: number;
  price: number;
  weight: number;
  tags: string[];
}

export interface ShippingAddress {
  country: string;
  province: string;
  city: string;
  postal_code: string;
}

export interface CartData {
  items: CartItem[];
  total: number;
  total_weight: number;
  destination: ShippingAddress;
}

export interface CalculatedRate {
  service_name: string;
  service_code: string;
  total_price: number;
  currency: string;
  min_delivery_date?: string;
  max_delivery_date?: string;
  description?: string;
}

function evaluateCondition(condition: RuleCondition, cart: CartData): boolean {
  const { condition_type, operator, value } = condition;

  switch (condition_type) {
    case "cart_total": {
      const numValue = parseFloat(value);
      const cartTotal = cart.total;
      return evaluateNumericCondition(cartTotal, operator, numValue);
    }

    case "weight": {
      const numValue = parseFloat(value);
      const totalWeight = cart.total_weight;
      return evaluateNumericCondition(totalWeight, operator, numValue);
    }

    case "destination": {
      // Value format: "country:CA" or "province:ON" or "city:Toronto"
      const [destType, destValue] = value.split(":");
      switch (destType) {
        case "country":
          return evaluateStringCondition(cart.destination.country, operator, destValue);
        case "province":
          return evaluateStringCondition(cart.destination.province, operator, destValue);
        case "city":
          return evaluateStringCondition(cart.destination.city, operator, destValue);
        default:
          return false;
      }
    }

    case "product_tag": {
      // Check if any product in cart has the specified tag
      const hasTag = cart.items.some(item => {
        if (operator === "contains") {
          return item.tags.some(tag => tag.toLowerCase().includes(value.toLowerCase()));
        }
        return item.tags.some(tag => tag.toLowerCase() === value.toLowerCase());
      });
      return operator === "not_equals" ? !hasTag : hasTag;
    }

    case "postal_code": {
      const postalCode = cart.destination.postal_code.toUpperCase().replace(/\s/g, "");
      if (operator === "in_list") {
        const codes = value.split(",").map(c => c.trim().toUpperCase().replace(/\s/g, ""));
        return codes.some(code => postalCode.startsWith(code) || postalCode === code);
      }
      if (operator === "starts_with") {
        return postalCode.startsWith(value.toUpperCase().replace(/\s/g, ""));
      }
      return evaluateStringCondition(postalCode, operator, value.toUpperCase().replace(/\s/g, ""));
    }

    default:
      return false;
  }
}

function evaluateNumericCondition(actual: number, operator: string, expected: number): boolean {
  switch (operator) {
    case "equals": return actual === expected;
    case "not_equals": return actual !== expected;
    case "greater_than": return actual > expected;
    case "less_than": return actual < expected;
    case "greater_than_or_equal": return actual >= expected;
    case "less_than_or_equal": return actual <= expected;
    default: return false;
  }
}

function evaluateStringCondition(actual: string, operator: string, expected: string): boolean {
  const a = actual.toLowerCase();
  const e = expected.toLowerCase();
  switch (operator) {
    case "equals": return a === e;
    case "not_equals": return a !== e;
    case "contains": return a.includes(e);
    case "starts_with": return a.startsWith(e);
    default: return false;
  }
}

function checkRuleApplies(rule: ShippingRule, conditions: RuleCondition[], cart: CartData): boolean {
  if (!rule.enabled) return false;
  
  // All conditions must be met (AND logic)
  return conditions.every(condition => evaluateCondition(condition, cart));
}

function calculateDeliveryDates(minDays: number | null, maxDays: number | null): { min?: string; max?: string } {
  const now = new Date();
  const result: { min?: string; max?: string } = {};
  
  if (minDays !== null) {
    const minDate = new Date(now);
    minDate.setDate(minDate.getDate() + minDays);
    result.min = minDate.toISOString().split("T")[0];
  }
  
  if (maxDays !== null) {
    const maxDate = new Date(now);
    maxDate.setDate(maxDate.getDate() + maxDays);
    result.max = maxDate.toISOString().split("T")[0];
  }
  
  return result;
}

export function calculateShippingRates(cart: CartData): CalculatedRate[] {
  const rules = getAllRules();
  const calculatedRates: CalculatedRate[] = [];
  const addedRateNames = new Set<string>();

  // Sort by priority (higher first)
  const sortedRules = rules.sort((a, b) => b.priority - a.priority);

  for (const rule of sortedRules) {
    const conditions = getConditionsForRule(rule.id);
    
    if (!checkRuleApplies(rule, conditions, cart)) {
      continue;
    }

    switch (rule.rule_type) {
      case "free_shipping": {
        const rates = getRatesForRule(rule.id);
        for (const rate of rates) {
          const rateKey = `${rule.id}-${rate.rate_name}`;
          if (addedRateNames.has(rateKey)) continue;
          addedRateNames.add(rateKey);

          const dates = calculateDeliveryDates(rate.min_delivery_days, rate.max_delivery_days);
          calculatedRates.push({
            service_name: rate.rate_name || "Free Shipping",
            service_code: `free-${rule.id}`,
            total_price: 0,
            currency: "USD",
            min_delivery_date: dates.min,
            max_delivery_date: dates.max,
            description: rule.description || "Free shipping applied",
          });
        }
        break;
      }

      case "conditional": {
        const rates = getRatesForRule(rule.id);
        for (const rate of rates) {
          const rateKey = `${rule.id}-${rate.rate_name}`;
          if (addedRateNames.has(rateKey)) continue;
          addedRateNames.add(rateKey);

          const dates = calculateDeliveryDates(rate.min_delivery_days, rate.max_delivery_days);
          calculatedRates.push({
            service_name: rate.rate_name,
            service_code: `conditional-${rule.id}-${rate.id}`,
            total_price: rate.rate_price * 100, // Convert to cents
            currency: "USD",
            min_delivery_date: dates.min,
            max_delivery_date: dates.max,
            description: rule.description || undefined,
          });
        }
        break;
      }

      case "local_delivery": {
        const zones = getZonesForRule(rule.id);
        const postalCode = cart.destination.postal_code.toUpperCase().replace(/\s/g, "");
        
        for (const zone of zones) {
          const zoneCodes = zone.postal_codes.split(",").map(c => c.trim().toUpperCase().replace(/\s/g, ""));
          const matchesZone = zoneCodes.some(code => postalCode.startsWith(code) || postalCode === code);
          
          if (matchesZone) {
            const rateKey = `${rule.id}-${zone.zone_name}`;
            if (addedRateNames.has(rateKey)) continue;
            addedRateNames.add(rateKey);

            const dates = calculateDeliveryDates(zone.min_delivery_days, zone.max_delivery_days);
            calculatedRates.push({
              service_name: `Local Delivery - ${zone.zone_name}`,
              service_code: `local-${rule.id}-${zone.id}`,
              total_price: zone.delivery_fee * 100, // Convert to cents
              currency: "USD",
              min_delivery_date: dates.min,
              max_delivery_date: dates.max,
              description: `Local delivery to ${zone.zone_name}`,
            });
          }
        }
        break;
      }
    }
  }

  // Sort by price (free first, then ascending)
  return calculatedRates.sort((a, b) => a.total_price - b.total_price);
}

// Format for Shopify Carrier Service API response
export function formatForShopify(rates: CalculatedRate[]) {
  return {
    rates: rates.map(rate => ({
      service_name: rate.service_name,
      service_code: rate.service_code,
      total_price: rate.total_price.toString(),
      currency: rate.currency,
      min_delivery_date: rate.min_delivery_date,
      max_delivery_date: rate.max_delivery_date,
      description: rate.description,
    })),
  };
}
