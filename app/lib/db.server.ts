import Database from "better-sqlite3";
import path from "path";

const dbPath = path.join(process.cwd(), "shipping-rules.db");
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma("journal_mode = WAL");

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS shipping_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    enabled INTEGER DEFAULT 1,
    priority INTEGER DEFAULT 0,
    rule_type TEXT NOT NULL CHECK(rule_type IN ('conditional', 'free_shipping', 'local_delivery')),
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rule_conditions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    condition_type TEXT NOT NULL CHECK(condition_type IN ('cart_total', 'weight', 'destination', 'product_tag', 'postal_code')),
    operator TEXT NOT NULL CHECK(operator IN ('equals', 'not_equals', 'greater_than', 'less_than', 'greater_than_or_equal', 'less_than_or_equal', 'contains', 'starts_with', 'in_list')),
    value TEXT NOT NULL,
    FOREIGN KEY (rule_id) REFERENCES shipping_rules(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS shipping_rates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    rate_name TEXT NOT NULL,
    rate_price REAL NOT NULL,
    min_delivery_days INTEGER,
    max_delivery_days INTEGER,
    FOREIGN KEY (rule_id) REFERENCES shipping_rules(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS local_delivery_zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    zone_name TEXT NOT NULL,
    postal_codes TEXT NOT NULL,
    delivery_fee REAL NOT NULL DEFAULT 0,
    min_delivery_days INTEGER DEFAULT 1,
    max_delivery_days INTEGER DEFAULT 3,
    FOREIGN KEY (rule_id) REFERENCES shipping_rules(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_rule_conditions_rule_id ON rule_conditions(rule_id);
  CREATE INDEX IF NOT EXISTS idx_shipping_rates_rule_id ON shipping_rates(rule_id);
  CREATE INDEX IF NOT EXISTS idx_local_delivery_zones_rule_id ON local_delivery_zones(rule_id);
`);

export interface ShippingRule {
  id: number;
  name: string;
  description: string | null;
  enabled: number;
  priority: number;
  rule_type: "conditional" | "free_shipping" | "local_delivery";
  created_at: string;
  updated_at: string;
}

export interface RuleCondition {
  id: number;
  rule_id: number;
  condition_type: "cart_total" | "weight" | "destination" | "product_tag" | "postal_code";
  operator: string;
  value: string;
}

export interface ShippingRate {
  id: number;
  rule_id: number;
  rate_name: string;
  rate_price: number;
  min_delivery_days: number | null;
  max_delivery_days: number | null;
}

export interface LocalDeliveryZone {
  id: number;
  rule_id: number;
  zone_name: string;
  postal_codes: string;
  delivery_fee: number;
  min_delivery_days: number;
  max_delivery_days: number;
}

// Rule CRUD operations
export function getAllRules(): ShippingRule[] {
  return db.prepare("SELECT * FROM shipping_rules ORDER BY priority DESC, created_at DESC").all() as ShippingRule[];
}

export function getRuleById(id: number): ShippingRule | undefined {
  return db.prepare("SELECT * FROM shipping_rules WHERE id = ?").get(id) as ShippingRule | undefined;
}

export function createRule(rule: Omit<ShippingRule, "id" | "created_at" | "updated_at">): number {
  const stmt = db.prepare(`
    INSERT INTO shipping_rules (name, description, enabled, priority, rule_type)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = stmt.run(rule.name, rule.description, rule.enabled, rule.priority, rule.rule_type);
  return result.lastInsertRowid as number;
}

export function updateRule(id: number, updates: Partial<ShippingRule>): void {
  const fields: string[] = [];
  const values: (string | number | null)[] = [];
  
  if (updates.name !== undefined) { fields.push("name = ?"); values.push(updates.name); }
  if (updates.description !== undefined) { fields.push("description = ?"); values.push(updates.description); }
  if (updates.enabled !== undefined) { fields.push("enabled = ?"); values.push(updates.enabled); }
  if (updates.priority !== undefined) { fields.push("priority = ?"); values.push(updates.priority); }
  
  fields.push("updated_at = datetime('now')");
  values.push(id);
  
  db.prepare(`UPDATE shipping_rules SET ${fields.join(", ")} WHERE id = ?`).run(...values);
}

export function deleteRule(id: number): void {
  db.prepare("DELETE FROM shipping_rules WHERE id = ?").run(id);
}

export function toggleRule(id: number, enabled: boolean): void {
  db.prepare("UPDATE shipping_rules SET enabled = ?, updated_at = datetime('now') WHERE id = ?").run(enabled ? 1 : 0, id);
}

// Conditions CRUD
export function getConditionsForRule(ruleId: number): RuleCondition[] {
  return db.prepare("SELECT * FROM rule_conditions WHERE rule_id = ?").all(ruleId) as RuleCondition[];
}

export function addCondition(condition: Omit<RuleCondition, "id">): number {
  const stmt = db.prepare(`
    INSERT INTO rule_conditions (rule_id, condition_type, operator, value)
    VALUES (?, ?, ?, ?)
  `);
  const result = stmt.run(condition.rule_id, condition.condition_type, condition.operator, condition.value);
  return result.lastInsertRowid as number;
}

export function deleteCondition(id: number): void {
  db.prepare("DELETE FROM rule_conditions WHERE id = ?").run(id);
}

export function deleteConditionsForRule(ruleId: number): void {
  db.prepare("DELETE FROM rule_conditions WHERE rule_id = ?").run(ruleId);
}

// Rates CRUD
export function getRatesForRule(ruleId: number): ShippingRate[] {
  return db.prepare("SELECT * FROM shipping_rates WHERE rule_id = ?").all(ruleId) as ShippingRate[];
}

export function addRate(rate: Omit<ShippingRate, "id">): number {
  const stmt = db.prepare(`
    INSERT INTO shipping_rates (rule_id, rate_name, rate_price, min_delivery_days, max_delivery_days)
    VALUES (?, ?, ?, ?, ?)
  `);
  const result = stmt.run(rate.rule_id, rate.rate_name, rate.rate_price, rate.min_delivery_days, rate.max_delivery_days);
  return result.lastInsertRowid as number;
}

export function deleteRatesForRule(ruleId: number): void {
  db.prepare("DELETE FROM shipping_rates WHERE rule_id = ?").run(ruleId);
}

// Local Delivery Zones CRUD
export function getZonesForRule(ruleId: number): LocalDeliveryZone[] {
  return db.prepare("SELECT * FROM local_delivery_zones WHERE rule_id = ?").all(ruleId) as LocalDeliveryZone[];
}

export function addZone(zone: Omit<LocalDeliveryZone, "id">): number {
  const stmt = db.prepare(`
    INSERT INTO local_delivery_zones (rule_id, zone_name, postal_codes, delivery_fee, min_delivery_days, max_delivery_days)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(zone.rule_id, zone.zone_name, zone.postal_codes, zone.delivery_fee, zone.min_delivery_days, zone.max_delivery_days);
  return result.lastInsertRowid as number;
}

export function deleteZonesForRule(ruleId: number): void {
  db.prepare("DELETE FROM local_delivery_zones WHERE rule_id = ?").run(ruleId);
}

// Get full rule with all related data
export function getFullRule(id: number) {
  const rule = getRuleById(id);
  if (!rule) return null;
  
  return {
    ...rule,
    conditions: getConditionsForRule(id),
    rates: getRatesForRule(id),
    zones: getZonesForRule(id),
  };
}

export default db;
