// Validates QuestionPro host domains securely
const QP_URL_PATTERN = /^https?:\/\/([a-zA-Z0-9-]+\.)*(questionpro\.(com|io|net|org|in|ae|com\.au|co\.uk|eu|com\.br|ca|de|me|com\.mx|sg|co\.nz)|qp-dev\.com|qp-qa\.com)(:\d+)?(\/.*)?$/i;

export function validateQpHost(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    return QP_URL_PATTERN.test(url.trim());
  } catch (e) {
    return false;
  }
}
