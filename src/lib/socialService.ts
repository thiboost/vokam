import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { computeSocialStats, makeEdgeId, type SocialStats } from './socialLogic';
import type { SocialProfileSummary, TutorReview, UserFollow, UserLike } from '../types/vokam';

const MAX_GRAPH_DOCS = 500;

export interface SocialSnapshot {
  follows: UserFollow[];
  likes: UserLike[];
  reviews: TutorReview[];
  directory: SocialProfileSummary[];
}

export async function fetchSocialSnapshot(): Promise<SocialSnapshot> {
  const [followsSnap, likesSnap, reviewsSnap, usersSnap] = await Promise.all([
    getDocs(query(collection(db, 'userFollows'), limit(MAX_GRAPH_DOCS))),
    getDocs(query(collection(db, 'userLikes'), limit(MAX_GRAPH_DOCS))),
    getDocs(query(collection(db, 'tutorReviews'), limit(300))),
    getDocs(query(collection(db, 'users'), limit(200))),
  ]);

  const follows = followsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<UserFollow, 'id'>),
  }));
  const likes = likesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<UserLike, 'id'>),
  }));
  const reviews = reviewsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<TutorReview, 'id'>),
  }));
  const directory: SocialProfileSummary[] = usersSnap.docs.map((d) => {
    const data = d.data() as {
      uid?: string;
      displayName?: string;
      role?: string;
      photoUrl?: string;
      bio?: string;
      identityVerified?: boolean;
      publicCourseIds?: unknown;
    };
    const publicCourseIds = Array.isArray(data.publicCourseIds)
      ? data.publicCourseIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 50)
      : undefined;
    return {
      uid: data.uid || d.id,
      displayName: data.displayName || 'Participant',
      role: data.role === 'teacher' ? 'teacher' : 'student',
      photoUrl: typeof data.photoUrl === 'string' && data.photoUrl.startsWith('https://') ? data.photoUrl : undefined,
      bio: typeof data.bio === 'string' ? data.bio : undefined,
      identityVerified: Boolean(data.identityVerified),
      publicCourseIds,
    };
  });

  return { follows, likes, reviews, directory };
}

export async function fetchUserOwnSocialStats(userId: string): Promise<SocialStats> {
  if (!userId) {
    return { followersCount: 0, followingCount: 0, likesCount: 0, isFollowing: false, isLiked: false };
  }
  const [followersSnap, followingSnap, likesSnap] = await Promise.all([
    getDocs(query(collection(db, 'userFollows'), where('targetUid', '==', userId), limit(MAX_GRAPH_DOCS))),
    getDocs(query(collection(db, 'userFollows'), where('followerUid', '==', userId), limit(MAX_GRAPH_DOCS))),
    getDocs(query(collection(db, 'userLikes'), where('targetUid', '==', userId), limit(MAX_GRAPH_DOCS))),
  ]);

  const followsMap = new Map<string, UserFollow>();
  for (const d of [...followersSnap.docs, ...followingSnap.docs]) {
    followsMap.set(d.id, { id: d.id, ...(d.data() as Omit<UserFollow, 'id'>) });
  }
  const likes = likesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserLike, 'id'>) }));

  return computeSocialStats({
    targetUid: userId,
    viewerUid: userId,
    follows: Array.from(followsMap.values()),
    likes,
  });
}

export async function toggleFollowUser(params: {
  followerUid: string;
  followerName: string;
  targetUid: string;
  targetName: string;
  targetRole: 'teacher' | 'student';
  currentlyFollowing: boolean;
}): Promise<boolean> {
  const edgeId = makeEdgeId(params.followerUid, params.targetUid);
  if (!edgeId) return false;
  const ref = doc(db, 'userFollows', edgeId);
  if (params.currentlyFollowing) {
    await deleteDoc(ref);
    return false;
  }
  await setDoc(ref, {
    id: edgeId,
    followerUid: params.followerUid,
    followerName: params.followerName.trim().slice(0, 80) || 'Utilisateur',
    targetUid: params.targetUid,
    targetName: params.targetName.trim().slice(0, 80) || 'Utilisateur',
    targetRole: params.targetRole,
    createdAtMs: Date.now(),
  });
  return true;
}

export async function toggleLikeUser(params: {
  likerUid: string;
  targetUid: string;
  targetRole: 'teacher' | 'student';
  currentlyLiked: boolean;
}): Promise<boolean> {
  const edgeId = makeEdgeId(params.likerUid, params.targetUid);
  if (!edgeId) return false;
  const ref = doc(db, 'userLikes', edgeId);
  if (params.currentlyLiked) {
    await deleteDoc(ref);
    return false;
  }
  await setDoc(ref, {
    id: edgeId,
    likerUid: params.likerUid,
    targetUid: params.targetUid,
    targetRole: params.targetRole,
    createdAtMs: Date.now(),
  });
  return true;
}

export async function deleteTutorReview(reviewId: string): Promise<void> {
  if (!reviewId) return;
  await deleteDoc(doc(db, 'tutorReviews', reviewId));
}
