import { requireAuth } from '@/lib/auth';
import { generateUniqueClientOverview } from '@/lib/overviewGenerator';

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  try {
    const resolvedParams = await params;
    const clientId = parseInt(resolvedParams.id, 10);
    if (isNaN(clientId)) {
      return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
    }

    const result = await generateUniqueClientOverview(clientId);
    return Response.json(result);
  } catch (err) {
    console.error('Overview generation failed:', err);
    return Response.json(
      { detail: err.message || 'Failed to generate client overview' },
      { status: 500 }
    );
  }
}
