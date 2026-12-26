// /gallery/<id> is the gallery page itself; community.js reads the id from the path.
export const onRequestGet = ({ request, env }) => env.ASSETS.fetch(new URL('/gallery', request.url));
