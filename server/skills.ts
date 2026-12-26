export interface Skill {
  name: string;
  pattern: RegExp;
}

// "Name" or "Name|other spelling|…". Matching ignores case and needs whole words.
const LIST = `
JavaScript|js|ecmascript
TypeScript
Python
Java
C++|cpp
C#|c sharp
.NET|dotnet|asp.net
PHP
Ruby
Ruby on Rails|rails
Rust
Kotlin
Swift
Scala
MATLAB
Bash|shell scripting|shell scripts
PowerShell
HTML|html5
CSS|css3
Sass|scss
Tailwind CSS|tailwind|tailwindcss
Bootstrap
React|react.js|reactjs
React Native
Next.js|nextjs
Vue|vue.js|vuejs
Angular|angularjs
Svelte
Redux
jQuery
Node.js|nodejs|node js
Express.js|expressjs
NestJS|nest.js
Django
Flask
FastAPI
Spring Boot|spring framework|spring mvc
Laravel
GraphQL
REST APIs|rest api|restful|restful api|restful apis|rest services
Microservices|micro-services|microservice
SQL
PostgreSQL|postgres
MySQL
SQL Server|mssql|t-sql
SQLite
Oracle Database|oracle db|pl/sql
MongoDB|mongo
Redis
Elasticsearch|opensearch
Firebase
Kafka
RabbitMQ
AWS|amazon web services
Azure
Google Cloud|gcp|google cloud platform
Docker
Kubernetes|k8s
Terraform
Ansible
Jenkins
GitHub Actions
CI/CD|ci cd|continuous integration|continuous delivery|continuous deployment
Git
Linux|unix
Networking|tcp/ip
Cybersecurity|cyber security|information security
Unit testing|unit tests|automated testing|test automation
Jest
Cypress
Playwright
Selenium
JUnit
pytest
Agile|agile methodologies
Scrum
Jira
Android
iOS
Flutter
Data structures|data structures and algorithms|dsa
Object-oriented programming|oop|object oriented programming|object-oriented design
System design
Machine learning
Deep learning
Generative AI|genai|gen ai|large language models|llm|llms
Natural language processing|nlp
Computer vision
TensorFlow
PyTorch
scikit-learn|sklearn
Pandas
NumPy
Spark|apache spark|pyspark
Airflow
Snowflake
Databricks
ETL|data pipelines|data pipeline
Data analysis|data analytics|analyse data|analyze data|analysing data|analyzing data
Data visualisation|data visualization
Statistics|statistical analysis|statistical modelling|statistical modeling
A/B testing|ab testing
Power BI|powerbi
Tableau
Looker
Google Sheets
PowerPoint
Microsoft Office|ms office
SAP
ERP
Salesforce
HubSpot
CRM
Figma
Adobe XD
Photoshop
Illustrator
InDesign
Canva
UX design|user experience design|ui/ux|ux/ui
UI design|user interface design
User research|usability testing
Wireframing|wireframes|wireframe
Prototyping|prototypes
Accessibility|wcag|a11y
AutoCAD
SolidWorks
SEO|search engine optimisation|search engine optimization
Google Analytics|ga4
Google Ads|adwords
Content marketing|content strategy
Social media marketing|social media management|social media
Email marketing|email campaigns
Copywriting
Digital marketing
Market research
Brand management
Accounting
Bookkeeping
QuickBooks
Financial modelling|financial modeling
Financial analysis
Financial reporting
Budgeting|budget management
Forecasting
Auditing|internal audit
Payroll
Taxation|tax returns|tax compliance
Risk management
Compliance|regulatory compliance
Business analysis
Requirements gathering|requirements analysis
Project management
Product management
Programme management|program management
Stakeholder management|managing stakeholders
Process improvement|continuous improvement
Six Sigma|lean six sigma
PMP
PRINCE2
Operations management
Supply chain|supply chain management
Logistics
Inventory management|stock control
Procurement
Quality assurance
Sales|business development
Lead generation
Account management
Negotiation|negotiating
Customer service|customer support|customer care
Recruitment|recruiting|talent acquisition
Onboarding
Employee relations
Patient care
First aid
Teaching|lesson planning
Data entry
Technical writing|technical documentation
Report writing
Leadership|team leadership|leading teams|lead a team|led a team
Mentoring|coaching
Communication skills|communication|communicator
Presentation skills|presentations|presenting
Problem solving|problem-solving
Teamwork|team player|collaboration|collaborate|collaborative
Time management|prioritisation|prioritization
`;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');

const wholeWord = (terms: string[]) =>
  new RegExp(`(?<![\\w+#.])(?:${terms.map(escape).join('|')})(?![\\w+#])`, 'gi');

export const SKILLS: Skill[] = [
  ...LIST.trim()
    .split('\n')
    .map((line) => {
      const terms = line.split('|');
      return { name: terms[0], pattern: wholeWord(terms) };
    }),
  // Ordinary words or single letters: only count them when written like a skill.
  { name: 'Go', pattern: /\bgolang\b|\bGo(?=\s*[,/;)]|\s+(?:developer|engineer|programming|services)\b)/g },
  { name: 'R', pattern: /(?<![\w&'’.-])R(?=\s*[,/;)]|\s+(?:programming|studio|and Python|or Python)\b)|\bRStudio\b/g },
  { name: 'C', pattern: /(?<![\w&'’.-])C(?=\s*[,/;)]|\s+(?:programming|and C\+\+|or C\+\+))/g },
  { name: 'Excel', pattern: /\bExcel\b(?!\s+(?:in|at|as|under)\b)/g },
];

/** Having the first skill also shows the ones listed after it. */
export const IMPLIES: Record<string, string[]> = {
  TypeScript: ['JavaScript'],
  React: ['JavaScript'],
  'React Native': ['React', 'JavaScript'],
  'Next.js': ['React', 'JavaScript'],
  Vue: ['JavaScript'],
  Angular: ['TypeScript', 'JavaScript'],
  'Node.js': ['JavaScript'],
  Django: ['Python'],
  Flask: ['Python'],
  FastAPI: ['Python'],
  'Spring Boot': ['Java'],
  Laravel: ['PHP'],
  'Ruby on Rails': ['Ruby'],
  PostgreSQL: ['SQL'],
  MySQL: ['SQL'],
  'SQL Server': ['SQL'],
  SQLite: ['SQL'],
  'Oracle Database': ['SQL'],
  'GitHub Actions': ['CI/CD', 'Git'],
  Jenkins: ['CI/CD'],
  TensorFlow: ['Machine learning'],
  PyTorch: ['Machine learning'],
  'scikit-learn': ['Machine learning'],
  'Deep learning': ['Machine learning'],
  'Microsoft Office': ['Excel', 'PowerPoint'],
  Scrum: ['Agile'],
  Salesforce: ['CRM'],
  HubSpot: ['CRM'],
  'Power BI': ['Data visualisation'],
  Tableau: ['Data visualisation'],
};
