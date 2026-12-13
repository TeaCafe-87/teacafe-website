// /news/<id> is the news page itself; news.js reads the id from the path.
export const onRequestGet = ({ request, env }) => env.ASSETS.fetch(new URL('/news', request.url));
