import { createHmac, timingSafeEqual } from "node:crypto";

import { getCookie, setCookie } from "@tanstack/react-start/server";

/**
 * Optional shared site code. When KAARYA_SITE_CODE is set, a browser must enter it once;
 * it then holds a signed cookie that also covers photo and live-update requests.
 */
const COOKIE = "kaarya_site";

function configuredCode() {
  const code = process.env["KAARYA_SITE_CODE"]?.trim();
  return code ? code : undefined;
}

function tokenFor(code: string) {
  return createHmac("sha256", code).update("kaarya-site-access-v1").digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function siteCodeRequired() {
  return configuredCode() !== undefined;
}

function tokenGrantsAccess(token: string | undefined) {
  const code = configuredCode();
  if (!code) return true;
  return token !== undefined && safeEqual(token, tokenFor(code));
}

/** For server functions, which run inside the request context. */
export function currentRequestHasAccess() {
  return tokenGrantsAccess(getCookie(COOKIE));
}

/** For server routes, which get the Request directly. */
export function requestHasAccess(request: Request) {
  const header = request.headers.get("cookie") ?? "";
  const token = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return tokenGrantsAccess(token ? decodeURIComponent(token) : undefined);
}

export function grantAccess(code: string) {
  const expected = configuredCode();
  if (!expected) return true;
  if (!safeEqual(code.trim(), expected)) return false;
  setCookie(COOKIE, tokenFor(expected), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return true;
}
