import mcpClient from '@/lib/mcp';
import { getPublicOrigin } from '@/lib/requestOrigin';
import {
  QP_TX_COOKIE,
  readOauthTransactionCookie,
  clearOauthTransactionCookie,
  setClientMcpAuth,
} from '@/lib/oauth/cookieVault';

export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  const tx = readOauthTransactionCookie(request, QP_TX_COOKIE);
  const redirectUri = tx?.redirectUri || `${getPublicOrigin(request)}${url.pathname}`;

  if (error) {
    const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
    clearOauthTransactionCookie(headers, QP_TX_COOKIE);
    return new Response(
      `<!DOCTYPE html>
<html>
<head><title>Authentication Failed</title></head>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#1a1a2e;color:white;">
  <h2>Authentication Failed</h2>
  <p>${error}</p>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'mcp-auth-error', error: ${JSON.stringify(error)} }, '*');
    }
    setTimeout(() => window.close(), 2500);
  </script>
</body>
</html>`,
      { status: 400, headers }
    );
  }

  if (!code || !state) {
    return new Response(
      `<!DOCTYPE html>
<html>
<head><title>Missing Parameters</title></head>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#1a1a2e;color:white;">
  <h2>Missing Parameters</h2>
  <p>Authorization code or state is missing.</p>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'mcp-auth-error', error: 'Missing parameters' }, '*');
    }
    setTimeout(() => window.close(), 2500);
  </script>
</body>
</html>`,
      {
        status: 400,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      }
    );
  }

  try {
    if (!tx) {
      throw new Error('OAuth session expired or missing. Please click Connect Data again.');
    }

    const tokens = await mcpClient.handleOAuthCallback({
      code,
      state,
      expectedState: tx.state,
      redirectUri,
      clientId: tx.clientId,
      clientSecret: tx.clientSecret,
      pkceVerifier: tx.pkceVerifier,
    });
    if (tokens && tokens.access_token) {
      const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
      setClientMcpAuth(headers, tx.userId, tokens);
      clearOauthTransactionCookie(headers, QP_TX_COOKIE);
      return new Response(
        `<!DOCTYPE html>
<html>
<head>
  <title>Connected to QuestionPro</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex; align-items: center; justify-content: center;
      min-height: 100vh; margin: 0;
      background: linear-gradient(135deg, #1a1a2e, #16213e);
      color: white;
    }
    .card {
      text-align: center; padding: 3rem;
      background: rgba(255,255,255,0.05);
      border-radius: 1rem; border: 1px solid rgba(255,255,255,0.1);
      backdrop-filter: blur(20px);
    }
    .check { font-size: 3.5rem; margin-bottom: 1rem; }
    h2 { margin: 0 0 0.5rem 0; font-size: 1.5rem; }
    p { color: #94a3b8; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="check">✅</div>
    <h2>Connected to QuestionPro! ✓</h2>
    <p>This window will close automatically...</p>
  </div>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'mcp-auth-success' }, '*');
    }
    setTimeout(() => window.close(), 1500);
  </script>
</body>
</html>`,
        { status: 200, headers }
      );
    } else {
      const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
      clearOauthTransactionCookie(headers, QP_TX_COOKIE);
      return new Response(
        `<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#1a1a2e;color:white;">
  <h2>Token Exchange Failed</h2>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'mcp-auth-error', error: 'Token exchange failed' }, '*');
    }
    setTimeout(() => window.close(), 2500);
  </script>
</body>
</html>`,
        { status: 400, headers }
      );
    }
  } catch (err) {
    return new Response(
      `<!DOCTYPE html>
<html>
<body style="font-family:sans-serif;text-align:center;padding:40px;background:#1a1a2e;color:white;">
  <h2>Authentication Error</h2>
  <p>${err.message}</p>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'mcp-auth-error', error: ${JSON.stringify(err.message)} }, '*');
    }
    setTimeout(() => window.close(), 2500);
  </script>
</body>
</html>`,
      {
        status: 500,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      }
    );
  }
}
