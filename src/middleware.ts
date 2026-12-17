import { NextResponse, type NextRequest } from "next/server";

// Гар утасны вэб апп өөр домэйнээс API дуудна. Зөвшөөрөгдсөн origin-уудыг CORS_ORIGINS-д таслалаар бичнэ.
function allowed(origin: string | null): string | null {
  if (!origin) return null;
  const list = (process.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin)) return origin;
  return null;
}

export function middleware(req: NextRequest) {
  const origin = allowed(req.headers.get("origin"));
  const headers: Record<string, string> = origin
    ? {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept-Language, X-Guest-Token",
        "Access-Control-Max-Age": "86400",
        Vary: "Origin",
      }
    : {};
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: "/api/:path*" };
