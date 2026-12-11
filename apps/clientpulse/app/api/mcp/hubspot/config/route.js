import { requireAuth } from '@/lib/auth';
import hubspotClient from '@/lib/hubspot';

export async function POST(request) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { client_id, client_secret } = body;

    if (!client_id || !client_secret) {
      return Response.json(
        { error: 'client_id and client_secret are required' },
        { status: 400 }
      );
    }

    hubspotClient.saveClientConfig(client_id, client_secret);
    return Response.json({ status: 'success' });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
