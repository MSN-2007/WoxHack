export const DEMO_JOB_POSTINGS_CSV = `job_id,company_id,title,description,max_salary,med_salary,min_salary,pay_period,formatted_work_type,location,applies,original_listed_time,remote_allowed,views,job_posting_url,application_url,application_type,expiry,closed_time,formatted_experience_level,skills_desc,listed_time,posting_domain,sponsored,work_type,currency,compensation_type
90101,5001,"Data Engineer, Production Pipelines","Build resilient ETL and ELT ingestion pipelines from messy third-party vendor feeds into Snowflake and PostgreSQL.

Core responsibilities:
- Write production SQL and Python transforms with automated data quality checks, schema drift alerts, and validation tests before warehouse writes.
- Containerize batch workers using Docker and Kubernetes, deployed via Git and CI/CD pipelines on AWS.
- Diagnose failed DAG runs, perform root cause analysis on malformed timestamps or duplicate records, and uphold 99.9% SLA uptime during legacy migrations.",148000,132000,118000,YEARLY,Full-time,"Austin, TX",42,1713400000000,1,310,https://example.com/jobs/90101,https://example.com/apply/90101,OffsiteApply,1716000000000,,Mid-Senior level,"SQL, Python, Docker, AWS, ETL, CI/CD, Git, data quality, validation",1713400000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90102,5002,"Junior Software Engineer — Platform","Join our core platform team maintaining internal REST API services and cloud observability tooling.

Requirements:
- Strong Python or TypeScript, Git branching workflows, and CI/CD test automation.
- Package microservices in Docker, deploy to AWS or Azure, and troubleshoot production incidents without downtime.
- Participate in on-call root cause reviews, audit log verification, and legacy migrations from monolithic databases.",125000,112000,98000,YEARLY,Full-time,"Seattle, WA",67,1713410000000,1,420,https://example.com/jobs/90102,https://example.com/apply/90102,OffsiteApply,1716010000000,,Entry level,"Python, Docker, AWS, Azure, Git, CI/CD, API, troubleshooting",1713410000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90103,5003,"Analytics Engineer (BI & Data Quality)","Bridge raw operational databases and executive reporting in Tableau and Power BI.

What you will do:
- Model multi-source datasets in SQL and Python while enforcing strict data quality validation rules for dirty data and missing foreign keys.
- Automate daily warehouse builds using Git version control and CI/CD testing.
- Partner with QA and finance teams on metric reconciliation, audit trails, and SLA freshness monitors.",132000,118000,104000,YEARLY,Full-time,"Chicago, IL",29,1713420000000,1,245,https://example.com/jobs/90103,https://example.com/apply/90103,OffsiteApply,1716020000000,,Associate,"SQL, Python, Tableau, Power BI, Git, CI/CD, data quality, validation",1713420000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90104,5004,"Cloud & Site Reliability Engineer","Keep high-throughput customer APIs reliable across multi-region Kubernetes clusters on AWS and Azure.

Key skills:
- Automate infrastructure with Docker, Kubernetes, CI/CD, and GitOps workflows.
- Lead incident troubleshooting, root cause postmortems, SLA latency tuning, and zero-downtime legacy migrations.
- Maintain security compliance evidence and automated validation scripts.",162000,145000,130000,YEARLY,Full-time,"San Francisco, CA",51,1713430000000,1,390,https://example.com/jobs/90104,https://example.com/apply/90104,OffsiteApply,1716030000000,,Mid-Senior level,"Docker, Kubernetes, AWS, Azure, CI/CD, Git, API, SLA, troubleshooting",1713430000000,example.com,1,FULL_TIME,USD,BASE_SALARY
90105,5005,"Financial Analyst — FP&A & ERP Systems","Own monthly close variance models, cash-flow forecasting, and audit-ready financial reporting.

Required capabilities:
- Advanced Excel modeling (Power Query, dynamic lookups), SQL querying against ERP ledgers, and SAP / Salesforce pipeline reconciliation.
- Ensure GAAP and SOX compliance across journal entries, automated validation checks, and external audit documentation.
- Build executive KPI dashboards in Power BI and troubleshoot broken cost-center mappings.",112000,98000,86000,YEARLY,Full-time,"New York, NY",38,1713440000000,0,280,https://example.com/jobs/90105,https://example.com/apply/90105,OffsiteApply,1716040000000,,Associate,"Excel, SQL, SAP, Salesforce, ERP, GAAP, SOX, Power BI, audit",1713440000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90106,5006,"Senior Accounting & SOX Compliance Analyst","Lead internal controls testing, revenue recognition audits, and ERP data migration validation.

Responsibilities:
- Enforce GAAP standards and SOX 404 control evidence across SAP and Salesforce billing records.
- Write SQL queries and Python or Excel reconciliation macros to catch dirty data, duplicate invoices, and missing approval trails.
- Coordinate root cause remediation with IT and external audit teams during quarterly close.",124000,110000,95000,YEARLY,Full-time,"Boston, MA",19,1713450000000,1,195,https://example.com/jobs/90106,https://example.com/apply/90106,OffsiteApply,1716050000000,,Mid-Senior level,"GAAP, SOX, SAP, ERP, Excel, SQL, Python, audit, compliance",1713450000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90107,5007,"Healthcare Data & Operations Analyst","Optimize clinical scheduling, claims throughput, and regulatory reporting across hospital networks.

Qualifications:
- Deep familiarity with HIPAA privacy safeguards, clinical data quality validation, and compliance audit readiness.
- Query electronic health record exports using SQL, Python, and Excel; publish operational capacity views in Tableau and Power BI.
- Investigate claim rejections, perform root cause analysis on HL7/API feed errors, and track SLA turnaround targets.",108000,94000,82000,YEARLY,Full-time,"Minneapolis, MN",31,1713460000000,1,215,https://example.com/jobs/90107,https://example.com/apply/90107,OffsiteApply,1716060000000,,Associate,"HIPAA, SQL, Python, Excel, Tableau, Power BI, API, data quality, compliance",1713460000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90108,5008,"Clinical Systems & Health Informatics Specialist","Manage EHR interface integrations, patient portal APIs, and hospital operations migrations.

Key duties:
- Maintain strict HIPAA compliance, audit logging, and access validation across cloud workloads on Azure.
- Troubleshoot broken HL7/FHIR API payloads, legacy migrations from on-prem servers, and unplanned downtime incidents.
- Document standard operating procedures and partner with QA on regression validation.",118000,104000,90000,YEARLY,Full-time,"Denver, CO",22,1713470000000,1,175,https://example.com/jobs/90108,https://example.com/apply/90108,OffsiteApply,1716070000000,,Mid-Senior level,"HIPAA, Azure, API, audit, compliance, troubleshooting, validation",1713470000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90109,5009,"Technical Project Manager — Cloud & Data","Drive cross-functional delivery of enterprise ERP, CRM, and cloud data platform initiatives.

Expectations:
- Manage sprint risk, SLA commitments, and legacy migrations without disrupting customer billing or compliance audit windows.
- Understand API contracts, Git release cycles, CI/CD deployment gates, and AWS architecture tradeoffs.
- Present executive readiness dashboards in Power BI or Excel and facilitate incident root cause reviews.",142000,126000,112000,YEARLY,Full-time,"Atlanta, GA",46,1713480000000,1,330,https://example.com/jobs/90109,https://example.com/apply/90109,OffsiteApply,1716080000000,,Mid-Senior level,"ERP, CRM, API, Git, CI/CD, AWS, Power BI, Excel, SLA",1713480000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90110,5010,"QA Automation & Reliability Engineer","Own end-to-end API contract verification, data quality gates, and release validation in CI/CD.

Skills needed:
- Build Python and SQL test suites in Docker containers running on GitHub Actions CI/CD and AWS.
- Catch schema drift, dirty data edge cases, and regression defects before production deploys.
- Triage flaky builds, trace root cause logs, and enforce SLA release compliance.",122000,109000,96000,YEARLY,Full-time,"Raleigh, NC",34,1713490000000,1,260,https://example.com/jobs/90110,https://example.com/apply/90110,OffsiteApply,1716090000000,,Associate,"Python, SQL, Docker, Git, CI/CD, AWS, API, data quality, validation",1713490000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90111,5011,"Data Scientist — Applied Risk & Fraud","Develop production scoring models and monitoring pipelines for payment anomaly detection.

Must-haves:
- Python, SQL, and Dockerized model serving APIs deployed via CI/CD on AWS.
- Handle dirty data, class imbalance, missing labels, and production feature validation without silent pipeline failures.
- Deliver clear audit documentation for model governance, compliance reviews, and root cause drift investigations.",156000,138000,122000,YEARLY,Full-time,"New York, NY",58,1713500000000,1,410,https://example.com/jobs/90111,https://example.com/apply/90111,OffsiteApply,1716100000000,,Mid-Senior level,"Python, SQL, Docker, API, CI/CD, AWS, validation, audit, compliance",1713500000000,example.com,1,FULL_TIME,USD,BASE_SALARY
90112,5012,"Revenue Operations & CRM Data Analyst","Clean, unify, and automate revenue telemetry across Salesforce CRM, SAP billing, and marketing attribution.

Responsibilities:
- Build SQL and Python ETL sync scripts with automated validation to eliminate duplicate CRM accounts and dirty data.
- Create self-serve pipeline health and forecast views in Tableau and Excel.
- Support quarterly financial audit checks and troubleshoot broken API webhooks.",114000,101000,88000,YEARLY,Full-time,"San Diego, CA",27,1713510000000,1,205,https://example.com/jobs/90112,https://example.com/apply/90112,OffsiteApply,1716110000000,,Associate,"Salesforce, CRM, SAP, SQL, Python, ETL, Tableau, Excel, API",1713510000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90113,5013,"Infrastructure & BIM Facilities Engineer","Coordinate smart-building MEP telemetry, digital twins, and capital construction handoffs.

Requirements:
- Proficiency in AutoCAD and Revit model coordination, plus Python or Excel scripts for asset validation.
- Track contractor SLA milestones, equipment compliance audits, and legacy migrations from paper maintenance logs into ERP systems.
- Perform root cause diagnostics on HVAC sensor downtime.",116000,102000,89000,YEARLY,Full-time,"Dallas, TX",16,1713520000000,0,150,https://example.com/jobs/90113,https://example.com/apply/90113,OffsiteApply,1716120000000,,Associate,"AutoCAD, Revit, Python, Excel, ERP, SLA, compliance, audit",1713520000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90114,5014,"Backend API & Distributed Systems Engineer","Design fault-tolerant microservices handling high-volume event ingestion and ledger reconciliation.

Stack & practices:
- Python, SQL, Docker, Kubernetes, Git, and automated CI/CD rollouts on AWS.
- Engineer idempotent API retries, dead-letter queues for dirty data payloads, and comprehensive troubleshooting telemetry.
- Uphold strict SOC/audit logging and zero-downtime schema migrations.",165000,148000,134000,YEARLY,Full-time,"San Francisco, CA",73,1713530000000,1,480,https://example.com/jobs/90114,https://example.com/apply/90114,OffsiteApply,1716130000000,,Mid-Senior level,"Python, SQL, Docker, Kubernetes, Git, CI/CD, AWS, API, troubleshooting",1713530000000,example.com,1,FULL_TIME,USD,BASE_SALARY
90115,5015,"Supply Chain & ERP Operations Analyst","Improve fulfillment accuracy, vendor SLA scorecards, and warehouse inventory reconciliation.

Responsibilities:
- Extract ERP and SAP transaction logs using SQL and Excel; visualize bottlenecks in Power BI.
- Implement automated validation rules to flag dirty data in ASN shipments before compliance audits.
- Partner with engineering on API integrations and legacy migrations across regional hubs.",105000,92000,80000,YEARLY,Full-time,"Columbus, OH",24,1713540000000,0,185,https://example.com/jobs/90115,https://example.com/apply/90115,OffsiteApply,1716140000000,,Associate,"ERP, SAP, SQL, Excel, Power BI, API, SLA, validation, compliance",1713540000000,example.com,0,FULL_TIME,USD,BASE_SALARY
90116,5016,"Machine Learning Infrastructure Engineer","Operationalize reproducible training and batch inference pipelines for healthcare diagnostics.

What we look for:
- Production Python, Docker, Kubernetes, Git, CI/CD, and cloud orchestration on AWS or Azure.
- Enforce HIPAA data governance, input schema validation, data quality checks, and automated rollback when latency exceeds SLA.
- Debug distributed job failures and document audit lineage.",158000,142000,128000,YEARLY,Full-time,"Boston, MA",39,1713550000000,1,295,https://example.com/jobs/90116,https://example.com/apply/90116,OffsiteApply,1716150000000,,Mid-Senior level,"Python, Docker, Kubernetes, Git, CI/CD, AWS, Azure, HIPAA, data quality",1713550000000,example.com,0,FULL_TIME,USD,BASE_SALARY
`;

export const DEMO_JOB_SKILLS_CSV = `job_id,skill_abr
90101,ENG
90101,IT
90101,ANLS
90101,ENG
90102,ENG
90102,IT
90103,ANLS
90103,IT
90103,QA
90104,IT
90104,ENG
90105,FIN
90105,ACCT
90105,ANLS
90106,ACCT
90106,FIN
90106,LGL
90107,HCPR
90107,ANLS
90108,HCPR
90108,IT
90109,PRJM
90109,MGMT
90109,IT
90110,QA
90110,ENG
90110,IT
90111,RSCH
90111,ANLS
90111,ENG
90112,SALE
90112,MRKT
90112,ANLS
90113,ENG
90113,PRJM
90113,ADM
90114,ENG
90114,IT
90115,MGMT
90115,ANLS
90115,CUST
90116,ENG
90116,HCPR
90116,RSCH
90116,IT
`;

export const SAMPLE_SYLLABUS_CS_DATA = `CS 340 & DATA 210 — Foundations of Programming, Algorithms, and Introductory Data Systems

Course Description:
This course introduces fundamental programming constructs, data structures, relational database theory, and introductory predictive modeling for undergraduate computer science and data students.

Weekly Modules:
Week 1-2: Python syntax, loops, functions, object-oriented classes, and file I/O using clean CSV inputs.
Week 3-4: Asymptotic complexity (Big-O), recursion, sorting algorithms, and binary trees.
Week 5-6: Relational algebra, ER diagrams, Third Normal Form (3NF), and basic SQL SELECT / JOIN queries on a pre-cleaned university bookstore database.
Week 7-8: Exploratory data analysis in Jupyter Notebooks using Pandas on the pre-sorted Titanic and Iris datasets.
Week 9-10: Linear regression, k-means clustering, and calculating accuracy/RMSE on curated classroom datasets.
Week 11-12: Final Capstone — Train a classifier on a clean Kaggle CSV and submit a written PDF report summarizing accuracy scores.

Grading Policy:
Code correctness is evaluated on instructor-provided clean test inputs with uniform column schemas.
`;
