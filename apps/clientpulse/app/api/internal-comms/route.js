import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

function parseIdArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map(Number).filter(Number.isFinite)));
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? Array.from(new Set(parsed.map(Number).filter(Number.isFinite)))
      : [];
  } catch {
    return [];
  }
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractMentionedUserIds(text, allUsers = []) {
  if (!text || !text.includes('@')) return [];
  const lower = String(text).toLowerCase();
  const matched = new Set();

  // Sort longer names first so "@Aditya Kumar" matches before "@Aditya"
  const sortedUsers = [...allUsers].sort(
    (a, b) => String(b.name || '').length - String(a.name || '').length
  );

  // Track unique first names in case user types "@Vivek"
  const firstNameCounts = new Map();
  for (const u of allUsers) {
    const first = String(u.name || '').trim().split(/\s+/)[0]?.toLowerCase();
    if (first && first.length >= 2) {
      firstNameCounts.set(first, (firstNameCounts.get(first) || 0) + 1);
    }
  }

  for (const u of sortedUsers) {
    const fullName = String(u.name || '').trim();
    if (!fullName) continue;
    const fullPattern = new RegExp(`@${escapeRegExp(fullName.toLowerCase())}(?=$|[\\s.,!?:;)\\]])`, 'i');
    if (fullPattern.test(lower)) {
      matched.add(Number(u.id));
      continue;
    }

    const first = fullName.split(/\s+/)[0]?.toLowerCase();
    if (first && first.length >= 2 && firstNameCounts.get(first) === 1) {
      const firstPattern = new RegExp(`@${escapeRegExp(first)}(?=$|[\\s.,!?:;)\\]])`, 'i');
      if (firstPattern.test(lower)) {
        matched.add(Number(u.id));
      }
    }
  }

  return Array.from(matched);
}

/**
 * Compute per-thread root ID and the strict set of participant IDs involved in each thread.
 * Only users in a thread's participant set can read, see notifications/unread badges, or reply to it.
 */
function buildThreadAccessMap(allMessages = []) {
  const byId = new Map(allMessages.map((m) => [Number(m.id), m]));
  const rootIdByMsgId = new Map();
  const participantsByRootId = new Map();

  const resolveRootId = (msg) => {
    const id = Number(msg.id);
    if (rootIdByMsgId.has(id)) return rootIdByMsgId.get(id);
    let curr = msg;
    let hops = 0;
    while (curr?.parent_id && byId.has(Number(curr.parent_id)) && hops < 20) {
      curr = byId.get(Number(curr.parent_id));
      hops++;
    }
    const rootId = Number(curr.id);
    rootIdByMsgId.set(id, rootId);
    return rootId;
  };

  for (const msg of allMessages) {
    const rootId = resolveRootId(msg);
    if (!participantsByRootId.has(rootId)) {
      participantsByRootId.set(rootId, new Set());
    }
    const set = participantsByRootId.get(rootId);
    if (Number.isFinite(Number(msg.sender_id))) set.add(Number(msg.sender_id));
    if (msg.recipient_id && Number.isFinite(Number(msg.recipient_id))) {
      set.add(Number(msg.recipient_id));
    }
    for (const pid of parseIdArray(msg.participant_ids)) {
      set.add(pid);
    }
  }

  return {
    getRootId: (msg) => resolveRootId(msg),
    getThreadParticipants: (msg) => {
      const rootId = resolveRootId(msg);
      return participantsByRootId.get(rootId) || new Set();
    },
    isUserInvolved: (msg, userId) => {
      const uid = Number(userId);
      const rootId = resolveRootId(msg);
      const set = participantsByRootId.get(rootId);
      return Boolean(set && set.has(uid));
    },
  };
}

async function getClientsForStartingThread(user) {
  if (['Admin', 'Manager', 'Leadership'].includes(user.role)) {
    return await db.query(
      `SELECT c.id, c.name, c.status, c.manual_health_score, c.industry, c.csm_id, c.am_id,
              csm.name AS csm_name, am.name AS am_name
       FROM clients c
       LEFT JOIN users csm ON c.csm_id = csm.id
       LEFT JOIN users am ON c.am_id = am.id
       ORDER BY c.name ASC`
    );
  }

  if (user.role === 'Team Lead') {
    const teamMembers = await db.query('SELECT id FROM users WHERE manager_id = ?', [user.id]);
    const teamIds = [user.id, ...teamMembers.map((m) => Number(m.id))];
    const ph = teamIds.map(() => '?').join(',');
    return await db.query(
      `SELECT c.id, c.name, c.status, c.manual_health_score, c.industry, c.csm_id, c.am_id,
              csm.name AS csm_name, am.name AS am_name
       FROM clients c
       LEFT JOIN users csm ON c.csm_id = csm.id
       LEFT JOIN users am ON c.am_id = am.id
       WHERE c.csm_id IN (${ph}) OR c.am_id IN (${ph})
       ORDER BY c.name ASC`,
      [...teamIds, ...teamIds]
    );
  }

  return await db.query(
    `SELECT c.id, c.name, c.status, c.manual_health_score, c.industry, c.csm_id, c.am_id,
            csm.name AS csm_name, am.name AS am_name
     FROM clients c
     LEFT JOIN users csm ON c.csm_id = csm.id
     LEFT JOIN users am ON c.am_id = am.id
     WHERE c.csm_id = ? OR c.am_id = ?
     ORDER BY c.name ASC`,
    [user.id, user.id]
  );
}

export async function GET(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const clientIdParam = searchParams.get('client_id');
  const summaryOnly = searchParams.get('summary') === 'unread';
  const userIdNum = Number(user.id);

  const allMessages = await db.query(
    `SELECT m.*, u.role AS current_sender_role
     FROM internal_messages m
     LEFT JOIN users u ON m.sender_id = u.id
     ORDER BY m.created_at ASC, m.id ASC`
  );
  const access = buildThreadAccessMap(allMessages);
  const involvedMessages = allMessages.filter((m) => access.isUserInvolved(m, userIdNum));

  if (summaryOnly) {
    let unreadTotal = 0;
    let totalMessages = 0;
    const countsByClient = {};
    const unreadByClient = {};

    for (const msg of involvedMessages) {
      const cid = Number(msg.client_id);
      totalMessages++;
      countsByClient[cid] = (countsByClient[cid] || 0) + 1;
      if (Number(msg.sender_id) === userIdNum) continue;
      const readBy = parseIdArray(msg.read_by_ids);
      if (!readBy.includes(userIdNum)) {
        unreadTotal++;
        unreadByClient[cid] = (unreadByClient[cid] || 0) + 1;
      }
    }

    return Response.json({
      unread_total: unreadTotal,
      total_messages: totalMessages,
      counts_by_client: countsByClient,
      unread_by_client: unreadByClient,
    });
  }

  const allUsers = await db.query('SELECT id, name, role, email FROM users ORDER BY name ASC');
  const userById = new Map(allUsers.map((u) => [Number(u.id), u]));

  if (clientIdParam) {
    const clientId = parseInt(clientIdParam, 10);
    if (!Number.isFinite(clientId)) {
      return Response.json({ detail: 'Invalid client_id' }, { status: 400 });
    }

    const client = await db.get(
      `SELECT c.id, c.name, c.csm_id, c.am_id, c.status, c.manual_health_score,
              csm.name AS csm_name, csm.role AS csm_role,
              am.name AS am_name, am.role AS am_role
       FROM clients c
       LEFT JOIN users csm ON c.csm_id = csm.id
       LEFT JOIN users am ON c.am_id = am.id
       WHERE c.id = ?`,
      [clientId]
    );
    if (!client) {
      return Response.json({ detail: 'Client not found' }, { status: 404 });
    }

    // Build selectable people list: assigned CSM/AM highlighted first, then all colleagues
    const participants = [];
    const seenIds = new Set();
    if (client.csm_id && client.csm_name) {
      participants.push({ id: Number(client.csm_id), name: client.csm_name, role: client.csm_role || 'CSM', tag: 'Assigned CSM' });
      seenIds.add(Number(client.csm_id));
    }
    if (client.am_id && client.am_name && !seenIds.has(Number(client.am_id))) {
      participants.push({ id: Number(client.am_id), name: client.am_name, role: client.am_role || 'Account Manager', tag: 'Assigned AM' });
      seenIds.add(Number(client.am_id));
    }
    for (const u of allUsers) {
      const uid = Number(u.id);
      if (!seenIds.has(uid)) {
        participants.push({ id: uid, name: u.name, role: u.role, tag: u.role });
        seenIds.add(uid);
      }
    }

    const clientMsgs = involvedMessages.filter((m) => Number(m.client_id) === clientId);
    let unreadCount = 0;
    const enrichedMessages = clientMsgs.map((m) => {
      const readBy = parseIdArray(m.read_by_ids);
      const isUnread = Number(m.sender_id) !== userIdNum && !readBy.includes(userIdNum);
      if (isUnread) unreadCount++;
      const threadPartIds = Array.from(access.getThreadParticipants(m));
      const threadPartUsers = threadPartIds
        .map((pid) => userById.get(pid))
        .filter(Boolean)
        .map((u) => ({ id: Number(u.id), name: u.name, role: u.role }));
      return {
        ...m,
        sender_role: m.sender_role || m.current_sender_role || 'Member',
        read_by_ids: readBy,
        participant_ids: threadPartIds,
        participant_users: threadPartUsers,
        is_unread: isUnread,
      };
    });

    return Response.json({
      client,
      participants,
      messages: enrichedMessages,
      message_count: enrichedMessages.length,
      unread_count: unreadCount,
    });
  }

  // Hub view: include all accessible clients for starting threads, plus ONLY involved messages/threads
  const scopedClients = await getClientsForStartingThread(user);
  const involvedClientIds = Array.from(new Set(involvedMessages.map((m) => Number(m.client_id))));
  const knownClientIds = new Set(scopedClients.map((c) => Number(c.id)));
  const missingClientIds = involvedClientIds.filter((cid) => !knownClientIds.has(cid));

  let extraClients = [];
  if (missingClientIds.length > 0) {
    const ph = missingClientIds.map(() => '?').join(',');
    extraClients = await db.query(
      `SELECT c.id, c.name, c.status, c.manual_health_score, c.industry, c.csm_id, c.am_id,
              csm.name AS csm_name, am.name AS am_name
       FROM clients c
       LEFT JOIN users csm ON c.csm_id = csm.id
       LEFT JOIN users am ON c.am_id = am.id
       WHERE c.id IN (${ph})`,
      missingClientIds
    );
  }

  const availableClients = [...scopedClients, ...extraClients].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  const clientInfoById = new Map(availableClients.map((c) => [Number(c.id), c]));

  const statsByClient = new Map();
  const replyCountByRoot = new Map();
  let unreadTotal = 0;

  // Iterate newest-first for hub feed
  const descMessages = [...involvedMessages].reverse();
  const visibleMessages = [];

  for (const msg of descMessages) {
    const cid = Number(msg.client_id);
    const cInfo = clientInfoById.get(cid);
    const readBy = parseIdArray(msg.read_by_ids);
    const isUnread = Number(msg.sender_id) !== userIdNum && !readBy.includes(userIdNum);
    if (isUnread) unreadTotal++;
    if (msg.parent_id) {
      const pid = Number(msg.parent_id);
      replyCountByRoot.set(pid, (replyCountByRoot.get(pid) || 0) + 1);
    }

    const threadPartIds = Array.from(access.getThreadParticipants(msg));
    const threadPartNames = threadPartIds
      .map((pid) => userById.get(pid)?.name)
      .filter(Boolean);

    visibleMessages.push({
      ...msg,
      sender_role: msg.sender_role || msg.current_sender_role || 'Member',
      client_name: cInfo?.name || `Client #${cid}`,
      csm_name: cInfo?.csm_name || 'Unassigned',
      am_name: cInfo?.am_name || 'Unassigned',
      participant_ids: threadPartIds,
      participant_names: threadPartNames,
      is_unread: isUnread,
    });

    if (!statsByClient.has(cid)) {
      statsByClient.set(cid, {
        message_count: 0,
        unread_count: 0,
        last_message: msg,
        participants: new Set(threadPartNames),
      });
    } else {
      const entry = statsByClient.get(cid);
      for (const name of threadPartNames) entry.participants.add(name);
    }
    const entry = statsByClient.get(cid);
    entry.message_count += 1;
    if (isUnread) entry.unread_count += 1;
  }

  const allCommunications = visibleMessages.map((m) => ({
    ...m,
    reply_count: replyCountByRoot.get(Number(m.id)) || 0,
  }));

  const clientThreads = availableClients.map((c) => {
    const stats = statsByClient.get(Number(c.id));
    return {
      client_id: c.id,
      client_name: c.name,
      status: c.status,
      health_score: c.manual_health_score ?? null,
      industry: c.industry,
      csm_id: c.csm_id,
      csm_name: c.csm_name,
      am_id: c.am_id,
      am_name: c.am_name,
      message_count: stats?.message_count || 0,
      unread_count: stats?.unread_count || 0,
      last_message: stats?.last_message || null,
      participants: stats ? Array.from(stats.participants) : [],
    };
  });

  clientThreads.sort((a, b) => {
    if (a.unread_count > 0 && b.unread_count === 0) return -1;
    if (b.unread_count > 0 && a.unread_count === 0) return 1;
    if (a.last_message && !b.last_message) return -1;
    if (!a.last_message && b.last_message) return 1;
    if (a.last_message && b.last_message) {
      const diff = new Date(b.last_message.created_at) - new Date(a.last_message.created_at);
      if (diff !== 0) return diff;
    }
    return String(a.client_name || '').localeCompare(String(b.client_name || ''));
  });

  return Response.json({
    unread_total: unreadTotal,
    total_messages: allCommunications.length,
    active_thread_count: clientThreads.filter((t) => t.message_count > 0).length,
    threads: clientThreads,
    all_messages: allCommunications,
  });
}

export async function POST(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const clientId = parseInt(payload.client_id, 10);
  const text = String(payload.message || '').trim();
  const parentId = payload.parent_id ? parseInt(payload.parent_id, 10) : null;
  const senderId = Number(user.id);

  if (!Number.isFinite(clientId) || !text) {
    return Response.json({ detail: 'client_id and message are required' }, { status: 400 });
  }

  const client = await db.get('SELECT id, name FROM clients WHERE id = ?', [clientId]);
  if (!client) {
    return Response.json({ detail: 'Client not found' }, { status: 404 });
  }

  const allUsers = await db.query('SELECT id, name, role FROM users');
  const userById = new Map(allUsers.map((u) => [Number(u.id), u]));

  // Combine explicitly selected recipient(s) + @mentioned users from message body
  const selectedIds = new Set(parseIdArray(payload.participant_ids));
  if (payload.recipient_id && Number.isFinite(Number(payload.recipient_id))) {
    selectedIds.add(Number(payload.recipient_id));
  }
  for (const mUid of extractMentionedUserIds(text, allUsers)) {
    selectedIds.add(mUid);
  }

  let existingThreadPartIds = new Set();
  if (parentId) {
    const clientMsgs = await db.query('SELECT * FROM internal_messages WHERE client_id = ?', [clientId]);
    const access = buildThreadAccessMap(clientMsgs);
    const parentMsg = clientMsgs.find((m) => Number(m.id) === parentId);
    if (!parentMsg) {
      return Response.json({ detail: 'Parent message not found' }, { status: 404 });
    }
    if (!access.isUserInvolved(parentMsg, senderId)) {
      return Response.json(
        { detail: 'Confidentiality error: you are not a participant in this conversation' },
        { status: 403 }
      );
    }
    existingThreadPartIds = access.getThreadParticipants(parentMsg);
  }

  const participantSet = new Set([senderId, ...existingThreadPartIds, ...selectedIds]);
  // Keep only valid existing users
  const participantIds = Array.from(participantSet).filter((pid) => userById.has(pid));
  const otherParticipantIds = participantIds.filter((pid) => pid !== senderId);

  if (!parentId && otherParticipantIds.length === 0) {
    return Response.json(
      { detail: 'Please select a recipient or @mention someone.' },
      { status: 400 }
    );
  }

  const otherNames = otherParticipantIds
    .map((pid) => userById.get(pid)?.name)
    .filter(Boolean);
  const recipientId = otherParticipantIds[0] || null;
  const recipientName = otherNames.length > 0 ? otherNames.join(', ') : (payload.recipient_name || null);

  const nowStr = new Date().toISOString();
  const initialReadBy = JSON.stringify([senderId]);
  const participantJson = JSON.stringify(participantIds);

  const res = await db.run(
    `INSERT INTO internal_messages (
      client_id, parent_id, sender_id, sender_name, sender_role,
      recipient_id, recipient_name, participant_ids, message, read_by_ids, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      clientId,
      parentId,
      senderId,
      user.name || 'Team Member',
      user.role || 'Member',
      recipientId,
      recipientName,
      participantJson,
      text,
      initialReadBy,
      nowStr,
    ]
  );

  await db.flushPersistence?.();

  const created = await db.get('SELECT * FROM internal_messages WHERE id = ?', [res.lastInsertRowid]);
  const participantUsers = participantIds
    .map((pid) => userById.get(pid))
    .filter(Boolean)
    .map((u) => ({ id: Number(u.id), name: u.name, role: u.role }));

  return Response.json(
    {
      ...created,
      read_by_ids: parseIdArray(created.read_by_ids),
      participant_ids: participantIds,
      participant_users: participantUsers,
      is_unread: false,
      client_name: client.name,
    },
    { status: 201 }
  );
}

export async function PATCH(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const payload = await request.json();
  const userIdNum = Number(user.id);

  // Edit an existing message authored by this user
  if (payload.id !== undefined && payload.id !== null) {
    const msgId = parseInt(payload.id, 10);
    const nextText = String(payload.message || '').trim();
    if (!Number.isFinite(msgId) || !nextText) {
      return Response.json({ detail: 'id and non-empty message are required' }, { status: 400 });
    }

    const existing = await db.get('SELECT * FROM internal_messages WHERE id = ?', [msgId]);
    if (!existing) {
      return Response.json({ detail: 'Message not found' }, { status: 404 });
    }
    if (Number(existing.sender_id) !== userIdNum) {
      return Response.json({ detail: 'Only the sender can edit their message' }, { status: 403 });
    }

    const allUsers = await db.query('SELECT id, name, role FROM users');
    const userById = new Map(allUsers.map((u) => [Number(u.id), u]));

    const participantSet = new Set(parseIdArray(existing.participant_ids));
    participantSet.add(userIdNum);
    if (existing.recipient_id && Number.isFinite(Number(existing.recipient_id))) {
      participantSet.add(Number(existing.recipient_id));
    }
    for (const mUid of extractMentionedUserIds(nextText, allUsers)) {
      participantSet.add(mUid);
    }

    const participantIds = Array.from(participantSet).filter((pid) => userById.has(pid));
    const otherIds = participantIds.filter((pid) => pid !== userIdNum);
    const otherNames = otherIds.map((pid) => userById.get(pid)?.name).filter(Boolean);
    const nextRecipientName = otherNames.length > 0 ? otherNames.join(', ') : existing.recipient_name;
    const nowStr = new Date().toISOString();

    await db.run(
      `UPDATE internal_messages
       SET message = ?, participant_ids = ?, recipient_id = ?, recipient_name = ?, is_edited = ?, edited_at = ?
       WHERE id = ?`,
      [
        nextText,
        JSON.stringify(participantIds),
        otherIds[0] || existing.recipient_id || null,
        nextRecipientName,
        true,
        nowStr,
        msgId,
      ]
    );
    await db.flushPersistence?.();

    const updated = await db.get('SELECT * FROM internal_messages WHERE id = ?', [msgId]);
    const participantUsers = participantIds
      .map((pid) => userById.get(pid))
      .filter(Boolean)
      .map((u) => ({ id: Number(u.id), name: u.name, role: u.role }));

    return Response.json({
      ...updated,
      sender_role: updated.sender_role || user.role || 'Member',
      read_by_ids: parseIdArray(updated.read_by_ids),
      participant_ids: participantIds,
      participant_users: participantUsers,
      is_edited: Boolean(updated.is_edited),
      is_unread: false,
    });
  }

  const clientId = payload.client_id ? parseInt(payload.client_id, 10) : null;
  if (!Number.isFinite(clientId)) {
    return Response.json({ detail: 'client_id or message id is required' }, { status: 400 });
  }

  const messages = await db.query(
    'SELECT * FROM internal_messages WHERE client_id = ?',
    [clientId]
  );
  const access = buildThreadAccessMap(messages);

  let updatedCount = 0;
  for (const msg of messages) {
    if (!access.isUserInvolved(msg, userIdNum)) continue;
    const readBy = parseIdArray(msg.read_by_ids);
    if (!readBy.includes(userIdNum)) {
      readBy.push(userIdNum);
      await db.run('UPDATE internal_messages SET read_by_ids = ? WHERE id = ?', [
        JSON.stringify(readBy),
        msg.id,
      ]);
      updatedCount++;
    }
  }

  if (updatedCount > 0) {
    await db.flushPersistence?.();
  }

  return Response.json({ marked_read: updatedCount });
}

export async function DELETE(request) {
  const { user, errorResponse } = requireAuth(request);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const id = parseInt(searchParams.get('id'), 10);
  if (!Number.isFinite(id)) {
    return Response.json({ detail: 'id is required' }, { status: 400 });
  }

  const existing = await db.get('SELECT * FROM internal_messages WHERE id = ?', [id]);
  if (!existing) {
    return Response.json({ detail: 'Message not found' }, { status: 404 });
  }

  // Confidentiality: only the author of the message can delete it (uninvolved roles cannot inspect/alter it)
  if (Number(existing.sender_id) !== Number(user.id)) {
    return Response.json({ detail: 'Only the sender can delete their confidential message' }, { status: 403 });
  }

  await db.run('DELETE FROM internal_messages WHERE parent_id = ? OR id = ?', [id, id]);
  await db.flushPersistence?.();

  return Response.json({ deleted: id });
}
