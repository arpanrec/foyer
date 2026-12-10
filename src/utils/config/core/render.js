import { readFileSync } from "fs";
import { isAbsolute } from "path";

import nunjucks from "nunjucks";

import { envName, getEnvs } from "utils/env";

// Every name that is not an absolute path is relative to the template that includes, imports or extends it, so a
// config split across folders works from wherever it lives. The search path is the filesystem root, which lets an
// absolute path point anywhere.
class ConfigTemplateLoader extends nunjucks.FileSystemLoader {
  constructor() {
    super("/", { noCache: true });
  }

  isRelative(filename) {
    return !isAbsolute(filename);
  }
}

// Only the FOYER_VAR_* environment variables reach the template, under their full name, so the rest of the server's
// environment (Foyer's own settings, NEXTAUTH_SECRET, the host's variables) cannot be printed into the dashboard.
const TEMPLATE_VARIABLE_GROUP = "VAR_";

function templateVariables() {
  return Object.fromEntries(
    Object.entries(getEnvs())
      .filter(([name]) => name.startsWith(TEMPLATE_VARIABLE_GROUP))
      .map(([name, value]) => [envName(name), value]),
  );
}

// Renders the template at `file` with the FOYER_VAR_* environment variables as its only variables. Output is not
// escaped, since it is JSONC rather than HTML, and a variable that is not set fails the render instead of printing
// nothing.
export function renderConfigTemplate(file) {
  const environment = new nunjucks.Environment(new ConfigTemplateLoader(), {
    autoescape: false,
    throwOnUndefined: true,
  });
  try {
    return environment.render(file, templateVariables());
  } catch (e) {
    throw describeRenderError(e);
  }
}

// Nunjucks names the failing spot as "(file) [Line L, Column C]", with C counted from 1 and pointing at the start of
// the tag. Each template the error passes through on its way out wraps the message in another "(file)" line.
const ERROR_LOCATION = /\(([^()\n]+)\) \[Line (\d+), Column (\d+)\]/g;

// The `{{ ... }}` expression that starts at `column` of `line` in `file`, or nothing when the file cannot be read or
// no output tag starts there (a syntax error, a block tag, or a tag spread over several lines).
function expressionAt(file, line, column) {
  let source;
  try {
    source = readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  const text = source.split(/\r?\n/)[line - 1];
  const match = text?.slice(column - 1).match(/^\{\{-?(.*?)-?\}\}/);
  return match?.[1].trim() || undefined;
}

// Rewrites a render error from the wrapped chain into the innermost file, line and column, plus the expression that
// failed and, for a FOYER_VAR_* variable that is not set, which one. Only the expression is quoted, never the whole
// source line, since the line can hold values that are not meant to be shown on the dashboard.
function describeRenderError(e) {
  if (!(e instanceof Error)) return e;
  const location = [...e.message.matchAll(ERROR_LOCATION)].at(-1);
  if (!location) return e;

  const [text, file, line, column] = location;
  const problem = e.message.slice(location.index + text.length).trim();
  const details = [problem, `  in ${file}, line ${line}, column ${column}`];

  const expression = expressionAt(file, Number(line), Number(column));
  if (expression) {
    details.push(`  expression: {{ ${expression} }}`);
    const variable = expression.match(/^[A-Za-z_$][\w$]*/)?.[0];
    if (variable?.startsWith(envName(TEMPLATE_VARIABLE_GROUP)) && process.env[variable] === undefined) {
      details.push(`  the environment variable ${variable} is not set`);
    }
  }

  const error = new Error(details.join("\n"), { cause: e });
  error.name = e.name;
  return error;
}
