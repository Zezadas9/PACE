import { useSyncExternalStore } from 'react';
import type { TeamPost } from '../../domain/post';
import type { TeamProblem } from '../../platform/types';
import { freshPost, postsState, shownPosts, subscribePosts } from '../../services/posts';

/** As publicações da equipa. `posts` a null: ainda não se sabe. */
export function usePosts(team: string | null): {
  posts: TeamPost[] | null; fresh: TeamPost | null; problem: TeamProblem | null;
} {
  const state = useSyncExternalStore(subscribePosts, postsState);
  return { posts: shownPosts(state, team), fresh: freshPost(state, team), problem: state.problem };
}
