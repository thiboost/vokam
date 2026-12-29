export interface SocialFollowRecord {
  id: string;
  followerUid: string;
  targetUid: string;
}

export interface SocialLikeRecord {
  id: string;
  likerUid: string;
  targetUid: string;
}

export interface SocialCommentRecord {
  id: string;
  teacherId: string;
  authorId: string;
  authorName: string;
  stars: number;
  comment: string;
  isHidden?: boolean;
  createdAtMs: number;
}

export interface SocialStats {
  followersCount: number;
  followingCount: number;
  likesCount: number;
  isFollowing: boolean;
  isLiked: boolean;
}

export function makeEdgeId(actorUid: string, targetUid: string): string {
  const a = actorUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const b = targetUid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!a || !b || a === b) return '';
  return `${a}_${b}`;
}

export function computeSocialStats(params: {
  targetUid: string;
  viewerUid: string;
  follows: SocialFollowRecord[];
  likes: SocialLikeRecord[];
}): SocialStats {
  const { targetUid, viewerUid, follows, likes } = params;
  const followerSet = new Set<string>();
  const followingSet = new Set<string>();
  const likerSet = new Set<string>();

  for (const f of follows) {
    if (!f.followerUid || !f.targetUid || f.followerUid === f.targetUid) continue;
    if (f.targetUid === targetUid) followerSet.add(f.followerUid);
    if (f.followerUid === targetUid) followingSet.add(f.targetUid);
  }

  for (const l of likes) {
    if (!l.likerUid || !l.targetUid || l.likerUid === l.targetUid) continue;
    if (l.targetUid === targetUid) likerSet.add(l.likerUid);
  }

  return {
    followersCount: followerSet.size,
    followingCount: followingSet.size,
    likesCount: likerSet.size,
    isFollowing: Boolean(viewerUid && followerSet.has(viewerUid)),
    isLiked: Boolean(viewerUid && likerSet.has(viewerUid)),
  };
}

export function sanitizeCommentText(raw: string, maxLen = 600): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function sortCommentsNewest<T extends { createdAtMs: number; isHidden?: boolean }>(
  comments: T[]
): T[] {
  return comments
    .filter((c) => !c.isHidden)
    .slice()
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
}
