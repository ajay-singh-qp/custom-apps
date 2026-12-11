import db from '../lib/db.js';

// 1. License types
const licenses = db.query('SELECT DISTINCT license_type, COUNT(*) as count FROM clients GROUP BY license_type');
console.log('License types in clients:');
console.table(licenses);

// 2. Clients matching 'Sub'
const subClients = db.query(`
  SELECT id, name, license_type, product_use_case, account_type 
  FROM clients 
  WHERE license_type LIKE '%Sub%' 
     OR product_use_case LIKE '%Sub%' 
     OR account_type LIKE '%Sub%'
`);
console.log('Matching clients with Sub count:', subClients.length);
if (subClients.length > 0) {
  console.table(subClients);
}

// 3. System options
const sysOptions = db.query(`
  SELECT * FROM system_options 
  WHERE option_value LIKE '%Sub%' OR category = 'license_type'
`);
console.log('System options:');
console.table(sysOptions);
