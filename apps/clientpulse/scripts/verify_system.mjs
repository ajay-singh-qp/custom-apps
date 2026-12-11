async function verifyAll() {
  console.log('--- 1. Testing Login API with Aditya Kumar (CSM) ---');
  const loginRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aditya.kumar@questionpro.com', password: 'password123' })
  });
  console.log('Login Status:', loginRes.status);
  const loginData = await loginRes.json();
  console.log('Login Result:', loginData.access_token ? 'SUCCESS (Token generated)' : loginData);

  console.log('\n--- 2. Testing Login API with Admin ---');
  const adminRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@clientpulse.com', password: 'admin' })
  });
  console.log('Admin Login Status:', adminRes.status);
  const adminData = await adminRes.json();
  console.log('Admin Login Result:', adminData.access_token ? 'SUCCESS (Token generated)' : adminData);

  console.log('\n--- 3. Testing GET /login HTML ---');
  const loginHtmlRes = await fetch('http://localhost:3000/login');
  const html = await loginHtmlRes.text();
  console.log('Has Sidebar in SSR HTML:', html.includes('id="sidebar"') || html.includes('sidebar-nav') || html.includes('sidebar-footer-profile'));
  console.log('Has Login Card in SSR HTML:', html.includes('login-card'));
  console.log('Has Quick Demo Buttons in SSR HTML:', html.includes('login-demo-accounts'));

  console.log('\n--- 4. Testing AI Analysis (/api/clients/26/ai-analyze) ---');
  const aiRes = await fetch('http://localhost:3000/api/clients/26/ai-analyze', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + loginData.access_token,
      'Content-Type': 'application/json'
    }
  });
  console.log('AI Analysis Status:', aiRes.status);
  const aiData = await aiRes.json();
  console.log('AI Summary:', aiData.ai_summary ? aiData.ai_summary.slice(0, 90) + '...' : aiData);

  console.log('\n--- 5. Testing Copilot Research (/api/clients/26/research) ---');
  const resRes = await fetch('http://localhost:3000/api/clients/26/research', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + loginData.access_token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query: 'What does this client do?' })
  });
  console.log('Research Status:', resRes.status);
  const resData = await resRes.json();
  console.log('Research Response:', resData.response ? resData.response.slice(0, 90) + '...' : resData);
}

verifyAll();
