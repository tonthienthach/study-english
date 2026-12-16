import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { HealthController } from './health.controller.js';
import { PersistenceModule } from './shared/infrastructure/persistence/persistence.module.js';
import { AppService } from './app.service.js';
import { AssessmentModule } from './modules/assessment/assessment.module.js';
import { VocabularyModule } from './modules/vocabulary/vocabulary.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PersistenceModule,
    VocabularyModule,
    AssessmentModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
