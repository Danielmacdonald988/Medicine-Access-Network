# AI discovery

The homepage opens with a native-scroll forest journey and an opt-in AI discovery feed. `/concierge` provides conversational search, factual profile comparisons, and editable introductions. The animated splash itself makes no model requests. The feed only calls the model after consent; continuing on scroll is separately opt-in.

## Model and data flow

`POST /api/concierge` validates same-origin JSON, explicit consent, at most eight text messages, 1,000 characters per message and 5,000 total characters. It uses AI SDK 7 with `openai/gpt-5.4-mini` through Vercel AI Gateway, restricted to OpenAI and providers that do not train on prompts. This exact model and routing support were checked against the live catalog on December 13, 2026. Output is schema-validated; credentials and model selection remain server-side. No tools are exposed to the model.

The model interprets explicit search preferences and generates labeled questions, reflections or draft introductions. Profile matching then queries the anonymous public directory projection. Only retrieved profiles, server-created URLs and allowlisted published resources reach the interface. AI cannot invent profile identifiers, verified credentials or quality rankings. Match reasons describe listing facts. Medical, urgent, substance-sourcing and unrelated intents do not produce guide matches or drafts.

Conversation text stays in React memory on the page and is sent to Vercel AI Gateway and OpenAI on request. TFN does not persist it to its database or deliberately log it. SDK input/output telemetry is disabled, and OpenAI response storage is disabled. These settings do not imply zero provider retention; the consent and privacy pages explain that provider policies apply. Clearing the page cannot erase provider records.

## Runtime and limits

Vercel uses the deployment's OIDC token. Local testing can use `AI_GATEWAY_API_KEY`; never commit it. `TFN_AI_ENABLED=false` stops model requests. Missing auth or provider failures display a clear unavailable state with ordinary directory browsing available—there are no simulated AI answers.

Production uses the existing service-role-only atomic rate RPC, with a separate HMAC namespace for AI requests: five requests per connection per hour. Preview has no production service-role credential and uses a deliberately limited process-local allowance of five requests per IP and 50 per process per hour. Cold starts reset preview quotas; this is not a distributed spend cap. The feed retains a bounded number of cards and stops auto-loading on errors or limits.

The connector could not read this team's AI Gateway budgets. A project-level Gateway budget should be reviewed before production activation. No new subscriptions, credits, API keys, provider accounts or production secret scope changes were made. When access is enabled, model calls draw on the team’s existing Gateway credits; the preview has not yet produced a successful live model response. Each call is limited to 2,200 output tokens, zero retries and 25 seconds.

## Verification

Unit coverage checks strict request boundaries, consent, rate isolation, generic provider errors, non-discovery suppression, public-only matching, exact count handling, and truthful missing-field behavior. The deployed preview currently reaches the provider but receives HTTP 403 (access denied). Account activation, routing-policy diagnosis, and a successful live response remain release blockers. Deployed preview checks and the latest diagnostic result are recorded in the pull request. Database schema and existing inquiry submission behavior are unchanged.
