import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedUser } from './jwt-verifier.js';

/** Owner id used when auth is not configured (dev only). */
export const ANONYMOUS_OWNER = 'anonymous';

/** Id of the authenticated user, or ANONYMOUS_OWNER when auth is disabled. */
export const CurrentUserId = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
  return req.user?.id ?? ANONYMOUS_OWNER;
});
