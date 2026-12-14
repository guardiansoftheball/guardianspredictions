import { apiRequest, authenticatedApiRequest } from './httpClient';

const jsonHeaders = {
  'Content-Type': 'application/json',
};

export const REPORT_REASONS = ['spam', 'harassment', 'hate', 'manipulation', 'scam', 'personal', 'other'];

export const fetchMarketComments = ({ marketId, token, sort = 'recent', limit = 50, offset = 0 }) => {
  const query = new URLSearchParams({ sort, limit: String(limit), offset: String(offset) });
  const path = `/v0/markets/${marketId}/comments?${query}`;
  return token
    ? authenticatedApiRequest(path, { authToken: token, fallbackMessage: 'Could not load comments.' })
    : apiRequest(path, { fallbackMessage: 'Could not load comments.' });
};

export const postMarketComment = ({ marketId, token, body }) => authenticatedApiRequest(`/v0/markets/${marketId}/comments`, {
  method: 'POST',
  headers: jsonHeaders,
  authToken: token,
  body: JSON.stringify({ body }),
  fallbackMessage: 'Could not post the comment.',
});

export const deleteComment = ({ commentId, token }) => authenticatedApiRequest(`/v0/comments/${commentId}`, {
  method: 'DELETE',
  authToken: token,
  fallbackMessage: 'Could not delete the comment.',
});

export const toggleCommentLike = ({ commentId, token }) => authenticatedApiRequest(`/v0/comments/${commentId}/like`, {
  method: 'POST',
  authToken: token,
  fallbackMessage: 'Could not update the like.',
});

export const reportComment = ({ commentId, token, reason }) => authenticatedApiRequest(`/v0/comments/${commentId}/report`, {
  method: 'POST',
  headers: jsonHeaders,
  authToken: token,
  body: JSON.stringify({ reason }),
  fallbackMessage: 'Could not report the comment.',
});

export const fetchCommentModerationQueue = ({ token, status = '' }) => {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return authenticatedApiRequest(`/v0/admin/comments${query}`, {
    authToken: token,
    fallbackMessage: 'Could not load the moderation queue.',
  });
};

export const moderateComment = ({ commentId, token, action }) => authenticatedApiRequest(`/v0/admin/comments/${commentId}`, {
  method: 'PATCH',
  headers: jsonHeaders,
  authToken: token,
  body: JSON.stringify({ action }),
  fallbackMessage: 'Moderation failed.',
});

export const fetchCommentMutes = ({ token }) => authenticatedApiRequest('/v0/admin/comment-mutes', {
  authToken: token,
  fallbackMessage: 'Could not load muted users.',
});

export const setCommentMute = ({ username, token, days = 0, permanent = false, reason = '' }) => authenticatedApiRequest(`/v0/admin/users/${encodeURIComponent(username)}/comment-mute`, {
  method: 'PUT',
  headers: jsonHeaders,
  authToken: token,
  body: JSON.stringify({ days, permanent, reason }),
  fallbackMessage: 'Could not update the mute.',
});
