import { postPage } from '../_lib/community.js';

// /gallery/<id> is the gallery page itself; community.js reads the id from the path.
export const onRequestGet = context => postPage('gallery', context);
