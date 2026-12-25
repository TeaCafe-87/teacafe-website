// /forum/<id> is the forum page itself; community.js reads the id from the path.
export const onRequestGet = ({ request, env }) => env.ASSETS.fetch(new URL('/forum', request.url));
