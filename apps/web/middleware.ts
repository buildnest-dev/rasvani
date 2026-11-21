import { NextResponse, type NextRequest } from 'next/server';

// Role-specific entrances. admin.<domain> serves only /admin; baker.<domain> serves only /baker.
// Hostnames only choose which screen to show: every action is verified again on the server from the
// signed-in user's Firebase token and role, never from the hostname.
const RETIRED_ROUTES = ['/producer-portal', '/warehouse', '/catalogue-review', '/regional-review', '/facility-review', '/editorial', '/business-portal'];

// Emergency customer-facing shutdown: admin.<domain> and baker.<domain> (and /admin, /baker on the main
// site) keep working so the team can still operate; every customer page shows a short maintenance notice
// instead. ON as soon as this ships; to turn it back on/off later without a new deploy, set
// EMERGENCY_MAINTENANCE to "0" (site back up) or anything else (down) in Vercel and redeploy.
const MAINTENANCE_ON = process.env.EMERGENCY_MAINTENANCE !== '0';
const MAINTENANCE_BYPASS = /^\/(admin|baker)(\/|$)|^\/(api\/food-image\/[A-Za-z0-9_-]{1,64}|icon\.png|apple-icon\.png|favicon\.ico|robots\.txt|sitemap\.xml)$/;
const MAINTENANCE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Rasvani — Back shortly</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6ebdd;color:#2d2926;font-family:Georgia,'Times New Roman',serif;padding:24px;text-align:center}
.card{max-width:440px}.card h1{color:#5a1f24;font-size:28px;margin:0 0 12px}.card p{font-size:15px;line-height:1.6;color:#5c5349;margin:0 0 6px}
.mark{font-size:40px;margin-bottom:10px}</style></head>
<body><div class="card"><div class="mark">🍲</div><h1>Rasvani is briefly offline</h1><p>We are taking a short break for essential work. Ordering will be back very soon — thank you for your patience.</p><p>Questions? Write to rasvanifoods@gmail.com</p></div></body></html>`;

export function middleware(request: NextRequest) {
  const host = (request.headers.get('host') ?? '').toLowerCase().split(':')[0];
  // Decode and lower-case before matching so /%61dmin, /ADMIN or /admin/ cannot slip past the checks below.
  let pathname = request.nextUrl.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { return new NextResponse('Bad request', { status: 400 }); }
  pathname = pathname.split('/').filter((part, index) => index === 0 || part !== '').join('/').toLowerCase() || '/';

  if (RETIRED_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) return new NextResponse('Not found', { status: 404 });

  // Public assets the staff screens themselves need (food pictures, icons). Without this they were redirected to "/" on admin./baker. hosts.
  const STAFF_ASSETS = /^\/(api\/food-image\/[A-Za-z0-9_-]{1,64}|icon\.png|apple-icon\.png|favicon\.ico|robots\.txt)$/;
  const area = host.startsWith('admin.') ? '/admin' : host.startsWith('baker.') ? '/baker' : null;
  if (area) {
    if (STAFF_ASSETS.test(pathname)) return NextResponse.next();
    if (pathname === '/') { const url = request.nextUrl.clone(); url.pathname = area; return NextResponse.rewrite(url); }
    // Clean admin URLs: admin.<domain>/orders is served by /admin/orders.
    const section = area === '/admin' ? /^\/(orders|products|bakers|payment)$/.exec(pathname) : null;
    if (section) { const url = request.nextUrl.clone(); url.pathname = `/admin/${section[1]}`; return NextResponse.rewrite(url); }
    if (!pathname.startsWith(area)) { const url = request.nextUrl.clone(); url.pathname = '/'; return NextResponse.redirect(url); }
    return NextResponse.next();
  }
  // Customer site: once the subdomains are live, keep staff screens off the public host.
  if (process.env.ENFORCE_STAFF_SUBDOMAINS === '1' && (pathname.startsWith('/admin') || pathname.startsWith('/baker'))) {
    return new NextResponse('Not found', { status: 404 });
  }
  if (MAINTENANCE_ON && !MAINTENANCE_BYPASS.test(pathname)) {
    return new NextResponse(MAINTENANCE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '1800', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|images/).*)'] };
