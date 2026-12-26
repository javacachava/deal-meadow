import { NextRequest } from 'next/server';
import { handlers } from '../../../../auth';
function canonical(req: NextRequest) {
 const url = new URL(req.nextUrl.pathname + req.nextUrl.search, process.env.AUTH_URL || 'http://127.0.0.1:3100');
 return new NextRequest(url, req);
}
export const GET = (req: NextRequest) => handlers.GET(canonical(req));
export const POST = (req: NextRequest) => handlers.POST(canonical(req));
