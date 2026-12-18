CONSENTCHAIN BASIC MVP — INFINITYFREE SETUP

1. In InfinityFree > MySQL Databases, use the database already created:
   Host: sql105.infinityfree.com
   Database: if0_43717732_consentchain
   Username: if0_43717732
   Password: your InfinityFree MySQL password

2. Open config.php and replace PASTE_YOUR_MYSQL_PASSWORD_HERE with your MySQL password.
   Do not share this password.

3. In phpMyAdmin, select the consentchain database, choose Import, select database.sql, and click Import/Go.

4. In File Manager, open /htdocs. Upload the ZIP using Upload & Unzip (or upload files and extract).
   The contents of the ZIP must be directly inside /htdocs:
   index.php, register.php, login.php, dashboard.php, config.php, includes/, assets/, etc.
   Do not leave them nested inside an extra ConsentChain_Basic_Demo folder.

5. Visit https://YOUR-DOMAIN/ and register a Customer account.
   Register a second account as Organization. Use the customer's email in the organization dashboard to request fields.

MVP features:
- Customer and organization registration/login
- Financial data access request with purpose and selected fields
- Approve, reject, revoke consent
- Access to selected demo financial fields only while consent is approved
- Consent event history with SHA-256 hash-linked audit entries

IMPORTANT:
This basic prototype does not connect to Ethereum or a public blockchain. The audit ledger is database-backed and hash-linked for demonstration only. Use fictional data, not real customer financial information. For a real deployment, add CSRF protection, rate limiting, stronger audit controls, privacy/security review, and a real blockchain integration if required.
