import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, requireAuth, signToken, verifyPassword, type AuthedRequest } from '../auth.js';
import type { MatchRepository } from '../db/types.js';

const signupSchema = z.object({
  email: z.string().email('Valid email is required').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthRouter(repo: MatchRepository): Router {
  const router = Router();

  router.post('/signup', async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid signup data' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await repo.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    try {
      const passwordHash = await hashPassword(parsed.data.password);
      // SECURITY: self-registered users are ALWAYS role 'fan' — never trust client role
      const user = await repo.createUser({
        email,
        name: parsed.data.name,
        passwordHash,
        role: 'fan',
      });
      const publicUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt,
      };
      const token = signToken(publicUser);
      res.status(201).json({ token, user: publicUser });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === '23505') {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }
      console.error('[auth:signup]', err);
      res.status(500).json({ error: 'Failed to create account' });
    }
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = await repo.findUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    const ok = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    const publicUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
    };
    const token = signToken(publicUser);
    res.json({ token, user: publicUser });
  });

  router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
    const user = await repo.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  });

  return router;
}
