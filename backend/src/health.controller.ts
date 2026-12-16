import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { PRISMA, type PrismaService } from './shared/infrastructure/persistence/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaService | null) {}

  /** Liveness: the process is up. Never touches the database (used by Docker's healthcheck). */
  @Get()
  live() {
    return { status: 'ok' };
  }

  /** Readiness: also verifies the database connection when one is configured. */
  @Get('ready')
  async ready() {
    if (!this.prisma) return { status: 'ok', database: 'not-configured' };
    try {
      await this.prisma.ping();
      return { status: 'ok', database: 'up' };
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'down' });
    }
  }
}
