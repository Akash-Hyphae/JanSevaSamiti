export function isPollClosed(poll, now = new Date()) {
  if (!poll) return true;
  if (poll.closed) return true;
  if (poll.deadline && new Date(poll.deadline).getTime() <= now.getTime()) return true;
  return false;
}

export function validatePollVote({ poll, optionIndexes, now = new Date() }) {
  if (!poll) return { ok: false, error: 'Poll not found.' };
  if (isPollClosed(poll, now)) return { ok: false, error: 'This poll is closed.' };
  if (!Array.isArray(optionIndexes) || optionIndexes.length === 0) {
    return { ok: false, error: 'Select at least one option.' };
  }
  const unique = [...new Set(optionIndexes.map((n) => Number(n)))];
  for (const idx of unique) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= poll.options.length) {
      return { ok: false, error: 'Invalid poll option selected.' };
    }
  }
  if (!poll.allowMultiple && unique.length > 1) {
    return { ok: false, error: 'This poll only allows a single choice.' };
  }
  return { ok: true, normalizedIndexes: unique };
}

export function computePollResults(poll, votes, currentUserId = null) {
  const optionCount = poll.options.length;
  const counts = new Array(optionCount).fill(0);
  const votersByOption = Array.from({ length: optionCount }, () => []);
  const uniqueVoters = new Set();
  let myVote = [];

  for (const vote of votes) {
    const voterId = String(vote.user?._id || vote.user || '');
    if (voterId) uniqueVoters.add(voterId);
    const indexes = Array.isArray(vote.optionIndexes) ? vote.optionIndexes : [];
    if (currentUserId && voterId === String(currentUserId)) {
      myVote = indexes;
    }
    for (const idx of indexes) {
      if (idx >= 0 && idx < optionCount) {
        counts[idx] += 1;
        if (!poll.isAnonymous && vote.user && typeof vote.user === 'object') {
          votersByOption[idx].push({
            _id: vote.user._id,
            fullName: vote.user.fullName,
            nickname: vote.user.nickname,
            avatarUrl: vote.user.avatarUrl,
            accentColor: vote.user.accentColor,
          });
        }
      }
    }
  }

  const totalVotes = votes.length;
  const totalSelections = counts.reduce((sum, c) => sum + c, 0);

  return {
    totalVotes,
    totalUniqueVoters: uniqueVoters.size,
    isClosed: isPollClosed(poll),
    myVote,
    options: poll.options.map((text, idx) => ({
      index: idx,
      text,
      count: counts[idx],
      percentage: totalSelections > 0 ? Math.round((counts[idx] / totalSelections) * 100) : 0,
      voters: poll.isAnonymous ? [] : votersByOption[idx],
    })),
  };
}

export function isEventDeadlinePassed(event, now = new Date()) {
  if (!event || !event.rsvpDeadline) return false;
  return new Date(event.rsvpDeadline).getTime() <= now.getTime();
}

export function computeRsvpSummary(rsvps, allMembers = []) {
  const attending = [];
  const maybe = [];
  const unavailable = [];
  const respondedIds = new Set();

  for (const rsvp of rsvps) {
    const member = rsvp.user && typeof rsvp.user === 'object' ? rsvp.user : { _id: rsvp.user };
    respondedIds.add(String(member._id));
    const entry = {
      _id: member._id,
      fullName: member.fullName || '',
      nickname: member.nickname || '',
      avatarUrl: member.avatarUrl || '',
      accentColor: member.accentColor || '#CCFF00',
      updatedAt: rsvp.updatedAt,
    };
    if (rsvp.status === 'going') attending.push(entry);
    else if (rsvp.status === 'maybe') maybe.push(entry);
    else if (rsvp.status === 'not_going') unavailable.push(entry);
  }

  const pending = allMembers
    .filter((m) => !respondedIds.has(String(m._id)))
    .map((m) => ({
      _id: m._id,
      fullName: m.fullName,
      nickname: m.nickname,
      avatarUrl: m.avatarUrl || '',
      accentColor: m.accentColor || '#CCFF00',
    }));

  return {
    attending,
    maybe,
    unavailable,
    pending,
    counts: {
      going: attending.length,
      maybe: maybe.length,
      not_going: unavailable.length,
      pending: pending.length,
      total: allMembers.length || rsvps.length,
    },
  };
}
