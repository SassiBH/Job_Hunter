// Tools and technologies whose names look like ordinary words ("Docker",
// "Python", "Figma"), so the shape-based check can't spot them. Any of these in
// a tailored resume must also be in the profile. Names that are also everyday
// words ("Go", "Rust", "Express", "Spring", "Unity", "Excel", "Swift", "Less",
// "REST", "Chef"…) are left out on purpose to avoid false flags; acronyms and
// CamelCase names are caught by shape anyway. Matching is case-insensitive.

const TOOLS = `
python java kotlin scala elixir haskell perl dart golang fortran cobol matlab clojure erlang typescript javascript
docker kubernetes helm istio terraform ansible pulumi vagrant jenkins circleci argocd
linux unix ubuntu debian centos macos
azure heroku vercel netlify cloudflare firebase supabase openshift
postgres postgresql mysql mariadb redis mongodb cassandra couchdb dynamodb snowflake databricks bigquery redshift
elasticsearch opensearch kibana logstash neo4j clickhouse sqlite cockroachdb
kafka rabbitmq hadoop airflow flink fivetran looker tableau metabase superset
angular vue svelte jquery django fastapi laravel symfony nestjs nuxt gatsby
redux mobx webpack vite rollup esbuild babel jest mocha cypress playwright selenium storybook tailwind bootstrap sass
prisma sequelize hibernate typeorm mongoose maven gradle npm yarn pnpm
git github gitlab bitbucket jira confluence asana trello miro figma zeplin invision
photoshop illustrator indesign blender godot
pandas numpy scipy keras pytorch tensorflow sklearn opencv huggingface langchain llamaindex spacy nltk
flutter xamarin cordova
nginx tomcat graphql grpc
datadog grafana prometheus splunk sentry newrelic pagerduty
salesforce hubspot zendesk intercom marketo netsuite workday servicenow
shopify magento woocommerce wordpress drupal joomla contentful strapi
stripe twilio sendgrid auth0 okta keycloak
powerpoint powerbi
scrum kanban itil prince2 togaf
`;

const SET = new Set(TOOLS.split(/\s+/).filter(Boolean));

export function isKnownTool(word: string): boolean {
  return SET.has(word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
}
