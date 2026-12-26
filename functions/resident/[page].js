// /resident/<page> is one page, resident.html; resident.js reads the section from the path.
export const onRequestGet = ({ request, env }) => env.ASSETS.fetch(new URL('/resident', request.url));
