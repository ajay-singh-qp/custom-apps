import { requireAuth } from '@/lib/auth';
import { runAiAnalysis } from '@/lib/aiAnalysis';
import { getActiveFormulas } from '@/lib/formulaStore';

export async function POST(request, { params }) {
  const { errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  await getActiveFormulas();

  try {
    const resolvedParams = await params;
    const clientId = parseInt(resolvedParams.id, 10);
    if (isNaN(clientId)) {
      return Response.json({ detail: 'Invalid client ID' }, { status: 400 });
    }

    const updatedClient = await runAiAnalysis(clientId);
    return Response.json(updatedClient);
  } catch (err) {
    console.error('AI Analysis API failed:', err);
    return Response.json(
      { detail: err.message || 'AI Analysis failed' },
      { status: 500 }
    );
  }
}
