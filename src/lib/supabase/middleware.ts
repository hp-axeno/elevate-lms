import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/login', '/forgot-password', '/reset-password', '/auth', '/api/cron', '/api/scim', '/api/public', '/certificate/verify', '/manifest.webmanifest', '/robots.txt', '/sitemap.xml', '/images/'];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list: { name: string; value: string; options?: CookieOptions }[]) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // The token is verified on the server against Supabase's public signing keys (no network call, and an expired
  // token is still refreshed). Deactivated users are still blocked: getSession() checks the profile status on every request.
  const t0 = Date.now();
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims?.sub ? auth.claims : null;
  const authMs = Date.now() - t0;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC.some((p) => path.startsWith(p));
  if (!user && !isPublic && !path.startsWith('/api/')) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }
  if (user && path === '/login') {
    const url = request.nextUrl.clone(); url.pathname = '/home'; url.search = '';
    return NextResponse.redirect(url);
  }
  response.headers.set('Server-Timing', `auth;dur=${authMs}`);   // visible in the browser's Network > Timing tab
  return response;
}
