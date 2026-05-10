/** @typedef {'intro_default'} TemplateId */

export const templates = {
  intro_default: {
    id: "intro_default",
    subject: "Quick note — {{startup_name}}",
    body: `Hi {{founder_name}},

I came across {{startup_name}} and wanted to reach out briefly.

{{custom_paragraph}}

Best,
{{sender_name}}`,
  },
};

/**
 * @param {string} templateBody
 * @param {Record<string, string>} vars
 */
export function renderTemplate(templateBody, vars) {
  let out = templateBody;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(v ?? "");
  }
  return out;
}
