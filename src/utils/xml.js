import { ENTITY_ACTION, EntityDecoder, XML } from "@nodable/entities";
import { XMLParser } from "fast-xml-parser";
import { SyntaxValidator } from "fast-xml-validator";

const ATTRIBUTES_KEY = ":@";
const TEXT_KEY = "#text";
const CDATA_KEY = "_cdata";

// Decodes the five XML entities and numeric references like &#39;. Entities a DOCTYPE defines are never expanded,
// so a hostile document cannot multiply its own size.
const entityDecoder = new EntityDecoder({
  namedEntities: { ...XML },
  numericAllowed: true,
  onInputEntity: () => ENTITY_ACTION.BLOCK,
});

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  cdataPropName: CDATA_KEY,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  processEntities: true,
  entityDecoder,
});

function addValue(node, key, value) {
  const existing = node[key];
  if (existing === undefined) node[key] = value;
  else if (Array.isArray(existing)) existing.push(value);
  else node[key] = [existing, value];
}

function isOrderedList(value) {
  return Array.isArray(value);
}

function textOf(children) {
  return children.map((child) => String(child[TEXT_KEY] ?? "")).join("");
}

function convert(children) {
  const node = {};

  for (const child of children) {
    for (const [key, value] of Object.entries(child)) {
      if (key === ATTRIBUTES_KEY) continue;

      if (key === TEXT_KEY) {
        // whitespace between elements is not content
        const text = String(value);
        if (text.trim()) addValue(node, "_text", text);
      } else if (key === CDATA_KEY) {
        const text = isOrderedList(value) ? textOf(value) : "";
        if (text) addValue(node, "_cdata", text);
      } else {
        const element = convert(isOrderedList(value) ? value : []);
        const attributes = child[ATTRIBUTES_KEY];
        if (attributes && typeof attributes === "object") {
          element._attributes = attributes;
        }
        addValue(node, key, element);
      }
    }
  }

  return node;
}

// Parses XML into plain objects keyed by element name. Every value is text, so numbers stay strings.
// An empty string gives an empty document, and a document that is not well-formed throws.
export function xmlToCompact(xml) {
  if (!xml.trim()) return {};

  try {
    SyntaxValidator.validate(xml);
  } catch (error) {
    throw new Error(`Invalid XML: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }

  return convert(parser.parse(xml));
}
