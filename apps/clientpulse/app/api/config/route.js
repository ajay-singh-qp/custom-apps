import fs from 'node:fs';
import path from 'node:path';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const configPath = path.resolve(process.cwd(), 'ClientPulse', 'backend', 'config.json');
    if (fs.existsSync(configPath)) {
      const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return Response.json(data);
    }
  } catch (err) {
    // fallback
  }

  return Response.json({
    user_name: 'Admin',
    welcome_message: 'Welcome to your ClientPulse Dashboard!',
    assigned_clients: []
  });
}
