M SALAR DIGITAL STORE - NETLIFY SETUP
=====================================
Folder:
  public/index.html            -> website
  netlify/functions/api.mjs    -> server (products, orders, admin login)
  netlify.toml, package.json   -> config

STEP 1: Upload this folder to a GitHub repo (unzip first).
STEP 2: Netlify -> Add new site -> Import from GitHub -> select repo -> Deploy.
STEP 3: Site configuration -> Environment variables -> add:
          ADMIN_PASSWORD = (your own strong password)
          TOKEN_SECRET   = (any long random text)
STEP 4: Deploys -> Trigger deploy -> Deploy site (so variables apply).
STEP 5: Open site -> Admin Panel -> login -> add products. Everyone sees them.

CLI alternative:
  npm i -g netlify-cli && npm install
  netlify deploy --prod
