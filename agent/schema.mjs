// Compact schemas shared by validation and MCP discovery.
export const str = (description, maxLength = 1000000, minLength = 1) => ({
  type: 'string',
  description,
  maxLength,
  minLength,
});
export const int = (minimum, maximum, description) => ({
  type: 'integer',
  minimum,
  maximum,
  description,
});
export const bool = (description) => ({ type: 'boolean', description });
export const obj = (description) => ({ type: 'object', description, additionalProperties: true });
export const list = (items, minItems, maxItems, description) => ({
  type: 'array',
  items,
  minItems,
  maxItems,
  description,
});
export const pick = (values, description) => ({ type: 'string', enum: values, description });
export function tool(name, description, properties, required, run, hint) {
  return {
    name,
    description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    run,
    hint,
  };
}
