import jwt from 'jsonwebtoken';

async function testGetClient() {
  const token = jwt.sign(
    { sub: 'aditya.kumar@questionpro.com', role: 'CSM', userId: 2 },
    'clientpulse-questionpro-enterprise-secure-jwt-key-2026'
  );

  const res = await fetch('http://localhost:3000/api/clients/26', {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  console.log('Status:', res.status);
  const data = await res.json();
  console.log('Client name:', data.name);
  console.log('Health score:', data.health_score);
  console.log('Health classification:', data.health_classification);
  console.log('Churn risk:', data.churn_risk);
  console.log('Risk factors:', data.churn_risk_factors);
  console.log('Positive signals:', data.positive_signals);
  console.log('Last QBR date:', data.last_qbr_date);
  console.log('QBR status:', data.qbr_status);
}

testGetClient();
