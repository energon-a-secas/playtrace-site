import { MAKER_SUBMISSION } from '../../js/maker-submissions.js';
// Reddit flair is an inclusion rule, not evidence of a completed game.
export const PROJECT_FLAIR = 'Demo | Project | Workflow';
export const projectFlair = value => typeof value === 'string' && value.trim() === PROJECT_FLAIR;
export const REVIEWED_UNLABELED = 'reviewed-unlabeled-game';
export const includedPost = post => projectFlair(post?.flair) ||
  (post?.flair === null && [REVIEWED_UNLABELED, MAKER_SUBMISSION].includes(post.inclusion));
