import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AUDIO_CONVERTER,
  type AudioConverterPort,
} from './application/ports/out/audio-converter.port.js';
import { FfmpegAudioConverter } from './infrastructure/audio/ffmpeg-audio-converter.adapter.js';
import { PassthroughAudioConverter } from './infrastructure/audio/passthrough-audio-converter.adapter.js';
import { AzureSpeechAssessmentAdapter } from './infrastructure/speech/azure-speech-assessment.adapter.js';
import { ASSESS_PRONUNCIATION_USE_CASE } from './application/ports/in/assess-pronunciation.port.js';
import {
  ASSESSMENT_QUOTA,
  type AssessmentQuotaPort,
} from './application/ports/out/assessment-quota.port.js';
import { InMemoryAssessmentQuota } from './infrastructure/persistence/in-memory-assessment-quota.js';
import { PrismaAssessmentQuota } from './infrastructure/persistence/prisma-assessment-quota.js';
import { LIST_ASSESSMENTS_USE_CASE } from './application/ports/in/list-assessments.port.js';
import { ListAssessmentsUseCase } from './application/use-cases/list-assessments.use-case.js';
import {
  ASSESSMENT_REPOSITORY,
  type AssessmentRepositoryPort,
} from './application/ports/out/assessment.repository.port.js';
import {
  SPEECH_ASSESSMENT,
  type SpeechAssessmentPort,
} from './application/ports/out/speech-assessment.port.js';
import { AssessPronunciationUseCase } from './application/use-cases/assess-pronunciation.use-case.js';
import { InMemoryAssessmentRepository } from './infrastructure/persistence/in-memory-assessment.repository.js';
import { FakeSpeechAssessmentAdapter } from './infrastructure/speech/fake-speech-assessment.adapter.js';
import { nonNegativeNumber } from '../../shared/config/non-negative-number.js';
import { MAX_AUDIO_SECONDS } from './domain/wav-duration.js';
import { PRISMA, type PrismaService } from '../../shared/infrastructure/persistence/prisma.service.js';
import { PrismaAssessmentRepository } from './infrastructure/persistence/prisma-assessment.repository.js';
import { AuthModule } from '../../shared/auth/auth.module.js';
import { AssessmentController } from './presentation/http/assessment.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [AssessmentController],
  providers: [
    {
      provide: SPEECH_ASSESSMENT,
      useFactory: (config: ConfigService): SpeechAssessmentPort => {
        if (config.get('SPEECH_ASSESSMENT_PROVIDER') !== 'azure') {
          return new FakeSpeechAssessmentAdapter();
        }
        const key = config.get<string>('AZURE_SPEECH_KEY');
        const region = config.get<string>('AZURE_SPEECH_REGION');
        if (!key || !region) {
          throw new Error(
            'AZURE_SPEECH_KEY and AZURE_SPEECH_REGION are required when SPEECH_ASSESSMENT_PROVIDER=azure',
          );
        }
        return new AzureSpeechAssessmentAdapter({ key, region });
      },
      inject: [ConfigService],
    },
    {
      provide: ASSESSMENT_REPOSITORY,
      useFactory: (prisma: PrismaService | null): AssessmentRepositoryPort =>
        prisma
          ? new PrismaAssessmentRepository(prisma)
          : new InMemoryAssessmentRepository(),
      inject: [PRISMA],
    },
    {
      provide: ASSESSMENT_QUOTA,
      useFactory: (prisma: PrismaService | null): AssessmentQuotaPort =>
        prisma ? new PrismaAssessmentQuota(prisma) : new InMemoryAssessmentQuota(),
      inject: [PRISMA],
    },
    {
      provide: AUDIO_CONVERTER,
      useFactory: (config: ConfigService): AudioConverterPort =>
        config.get('AUDIO_CONVERTER') === 'ffmpeg'
          ? new FfmpegAudioConverter(config.get<string>('FFMPEG_PATH') || 'ffmpeg', undefined, {
              // One second over the limit is enough to know the clip is too long.
              maxOutputSeconds: MAX_AUDIO_SECONDS + 1,
            })
          : new PassthroughAudioConverter(),
      inject: [ConfigService],
    },
    {
      provide: LIST_ASSESSMENTS_USE_CASE,
      useFactory: (repo: AssessmentRepositoryPort) => new ListAssessmentsUseCase(repo),
      inject: [ASSESSMENT_REPOSITORY],
    },
    {
      provide: ASSESS_PRONUNCIATION_USE_CASE,
      useFactory: (
        s: SpeechAssessmentPort,
        r: AssessmentRepositoryPort,
        c: AudioConverterPort,
        q: AssessmentQuotaPort,
        config: ConfigService,
      ) =>
        new AssessPronunciationUseCase(
          s,
          r,
          c,
          q,
          nonNegativeNumber(config, 'ASSESSMENT_DAILY_LIMIT', 100),
        ),
      inject: [
        SPEECH_ASSESSMENT,
        ASSESSMENT_REPOSITORY,
        AUDIO_CONVERTER,
        ASSESSMENT_QUOTA,
        ConfigService,
      ],
    },
  ],
})
export class AssessmentModule {}
