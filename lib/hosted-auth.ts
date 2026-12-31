import { Auth0Client } from "@auth0/nextjs-auth0/server";

export const usesSitesAuth: boolean = false;
export const hostedAuth = process.env.AUTH0_DOMAIN && process.env.AUTH0_CLIENT_ID &&
  process.env.AUTH0_CLIENT_SECRET && process.env.AUTH0_SECRET
  ? new Auth0Client({ enableAccessTokenEndpoint: false })
  : null;

export async function hostedUser() {
  const user = (await hostedAuth?.getSession())?.user;
  if (!user?.sub || !user.email || user.email_verified !== true) return null;
  return { userId:user.sub, email:user.email, displayName:user.name || user.email, fullName:user.name || null };
}
