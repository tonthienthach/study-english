import {
  CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AUTH_VERIFIER,
  type AuthenticatedUser,
  type TokenVerifier,
} from './jwt-verifier.js';

type AuthedRequest = {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
};

/** Requires `Authorization: Bearer <token>` when a verifier is configured; open otherwise (local/dev). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AUTH_VERIFIER) private readonly verifier: TokenVerifier | null) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.verifier) return true;
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const match = typeof header === 'string' ? /^Bearer (.+)$/i.exec(header) : null;
    if (!match) throw new UnauthorizedException('Missing bearer token');
    try {
      req.user = await this.verifier.verify(match[1]);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return true;
  }
}
