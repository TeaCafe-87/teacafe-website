export const onRequestGet = ({ request }) => Response.redirect(new URL('/resident/profile', request.url), 302);
