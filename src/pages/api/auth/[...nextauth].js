import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";

import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { withAllowedHost } from "utils/auth";
import { validateAuthEnv } from "utils/auth-config";
import { applyNextAuthEnv, isAuthEnabled } from "utils/env";
import createLogger from "utils/logger";

const authEnabled = isAuthEnabled();
const issuer = process.env.FOYER_OIDC_ISSUER;
const clientId = process.env.FOYER_OIDC_CLIENT_ID;
const clientSecret = process.env.FOYER_OIDC_CLIENT_SECRET;
const homepageAuthPassword = process.env.FOYER_AUTH_PASSWORD;
// The configured password is hashed with scrypt and a random per-process salt, so a later sign-in attempt costs the same
// work as an attacker's guess would. The equal-length hashes also give timingSafeEqual two buffers of the same size
const passwordSalt = randomBytes(16);
const passwordHashLength = 64;
const hashPasswordSync = (password) => scryptSync(password, passwordSalt, passwordHashLength);
const hashPassword = (password) =>
  new Promise((resolve, reject) => {
    scrypt(password, passwordSalt, passwordHashLength, (error, derivedKey) => {
      if (error) {
        reject(error);
      } else {
        resolve(derivedKey);
      }
    });
  });
const homepageAuthPasswordDigest = homepageAuthPassword ? hashPasswordSync(homepageAuthPassword) : null;

// Also done in instrumentation-node.js
applyNextAuthEnv();

const defaultScope = process.env.FOYER_OIDC_SCOPE || "openid email profile";
const cleanedIssuer = issuer ? issuer.replace(/\/+$/, "") : issuer;
const hasOidcConfig = Boolean(issuer && clientId && clientSecret);
// The same check runs at startup from instrumentation-node.js; this one guards the module when it is imported alone
const parsedAuthUrl = validateAuthEnv();

// Give fail2ban / CrowdSec etc something to match on
function logFailedPasswordSignIn() {
  createLogger("nextauth").warn("Failed password sign-in attempt");
}

function logNextAuthError(code, metadata) {
  const error = metadata instanceof Error ? metadata : metadata?.error;

  if (error?.message) {
    createLogger("nextauth").error("%s: %s", code, error.message);
  } else {
    createLogger("nextauth").error("%s", code);
  }
}

let providers = [];
if (authEnabled) {
  if (hasOidcConfig) {
    providers = [
      {
        id: "foyer-oidc",
        name: process.env.FOYER_OIDC_NAME || "Foyer OIDC",
        type: "oauth",
        idToken: true,
        checks: ["pkce", "state", "nonce"],
        issuer: cleanedIssuer,
        wellKnown: `${cleanedIssuer}/.well-known/openid-configuration`,
        clientId,
        clientSecret,
        authorization: {
          params: {
            scope: defaultScope,
          },
        },
        profile(profile) {
          return {
            id: profile.sub ?? profile.id ?? profile.user_id ?? profile.uid ?? profile.email,
            name: profile.name ?? profile.preferred_username ?? profile.nickname ?? profile.email,
            email: profile.email ?? null,
            image: profile.picture ?? null,
          };
        },
      },
    ];
  } else {
    providers = [
      CredentialsProvider({
        name: "Password",
        credentials: {
          password: { label: "Password", type: "password" },
        },
        async authorize(credentials) {
          const provided = credentials?.password;
          if (!homepageAuthPasswordDigest || typeof provided !== "string") {
            logFailedPasswordSignIn();
            return null;
          }
          const providedDigest = await hashPassword(provided);
          const isMatch = timingSafeEqual(providedDigest, homepageAuthPasswordDigest);
          if (!isMatch) {
            logFailedPasswordSignIn();
            return null;
          }
          return {
            id: "foyer",
            name: "Foyer",
          };
        },
      }),
    ];
  }
}

export const authOptions = {
  providers,
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: parsedAuthUrl?.protocol === "https:",
  pages: {
    signIn: "/auth/signin",
  },
  logger: {
    error: logNextAuthError,
    warn: (code) => createLogger("nextauth").warn("%s", code),
    debug: (code) => createLogger("nextauth").debug("%s", code),
  },
  events: {
    signIn: async ({ account }) =>
      createLogger("nextauth").debug("Sign in via provider '%s'", account?.provider ?? "unknown"),
    signOut: async () => createLogger("nextauth").debug("Sign out"),
  },
};

const nextAuthHandler = NextAuth(authOptions);

async function handler(req, res) {
  // Just pass empty session if auth not enabled
  if (!authEnabled) {
    return res.status(200).json({});
  }

  return nextAuthHandler(req, res);
}

export default withAllowedHost(handler);
