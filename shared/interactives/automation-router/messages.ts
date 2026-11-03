/** Framework-neutral translation contract: the server keeps deterministic English output. */
export type RouterTranslate = (key: string, values?: Record<string, unknown>) => string;

export const ROUTER_MESSAGES = {
  unscored: "{{signal}}: not scored yet.",
  signal: "{{signal}} {{score}}: {{anchor}} (points to {{rung}}){{deciding}}{{unsure}}.",
  deciding: " — drives the route",
  unsureDecisive: " — marked unsure and decisive, so the lower rung was chosen",
  unsureOther: " — marked unsure, but it does not change the route",
  stop: "It makes or executes a consequential decision about a person, so the decision itself must stay with a human.",
  missing: "Score {{signals}} to see the route.",
  stopChange: "Only taking the decision out of the automation (a person decides) would allow it to be automated.",
  stopScoredChange: "Only taking the decision out of the automation (a person decides) would allow it to be automated; the scores alone point to {{rung}}.",
  reuseOnly: "Reuse is the only signal at 4 and every other signal is 2 or lower: broad reuse of a simple procedure is a shared skill, not an agent.",
  highest: "Highest signal: {{signals}} at {{score}}, so the route starts at {{rung}}.",
  unsure_one: "{{signals}} is marked unsure and decides the route, so we chose the lower rung ({{rung}}) and set a revisit date.",
  unsure_other: "{{signals}} are marked unsure and decide the route, so we chose the lower rung ({{rung}}) and set a revisit date.",
  changePart: "{{signal}} from {{from}} to {{to}}",
  raise: "Raising {{changes}} would move this to {{rung}}.",
  lower: "Lowering {{changes}} would move this to {{rung}}.",
  pair: "{{first}} and {{last}}",
  list: "{{first}}, {{last}}",
};
