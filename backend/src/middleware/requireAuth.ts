import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SubscriptionTier = 'free' | 'premium';

export function normalizeSubscriptionTier(value?: string | null): SubscriptionTier {
  return value === 'premium' ? 'premium' : 'free';
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string | null;
  subscriptionTier: SubscriptionTier;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

let supabaseClient: SupabaseClient | null = null;

// Lazily create the Supabase client so env vars are read after dotenv has loaded
function getSupabase(): SupabaseClient {
  if (supabaseClient) return supabaseClient;

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_ANON_KEY must be set in backend/.env.'
    );
  }

  supabaseClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabaseClient;
}

function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function createRequireAuth(prisma: PrismaClient): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req.headers.authorization);

    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
      const { data, error } = await getSupabase().auth.getUser(token);
      const authUser = data?.user;

      if (error || !authUser || !authUser.email) {
        return res.status(401).json({ error: 'Invalid or expired session.' });
      }

      const metadata = authUser.user_metadata ?? {};
      const name: string | null = metadata.full_name || metadata.name || null;

      const dbUser = await prisma.user.upsert({
        where: { id: authUser.id },
        create: { id: authUser.id, email: authUser.email, name },
        update: {
          email: authUser.email,
          // Never overwrite an existing name with null
          ...(name ? { name } : {}),
        },
      });

      // The upsert result already carries the tier, so no extra query per request
      req.user = {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        subscriptionTier: normalizeSubscriptionTier(dbUser.subscriptionTier),
      };
      next();
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to authenticate the request.' });
    }
  };
}
