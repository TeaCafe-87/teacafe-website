import { postPage } from '../_lib/community.js';

// /forum/<id> is the forum page itself; community.js reads the id from the path.
export const onRequestGet = context => postPage('forum', context);
