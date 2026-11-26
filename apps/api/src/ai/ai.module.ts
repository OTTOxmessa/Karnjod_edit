import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AI_PROVIDER, AiProvider } from './ai-provider.interface';
import { AiService } from './ai.service';
import { GeminiProvider } from './gemini.provider';
import { StubAiProvider } from './stub.provider';

const DEFAULT_MODEL = 'gemini-3.8-flash';
const DEFAULT_FALLBACK_MODEL = 'gemini-3.7-flash';

@Module({
  providers: [
    {
      // มี AI_API_KEY → ใช้ Gemini, ไม่มี → ใช้ตัวสำรอง (บอทยังใช้ regex ได้)
      provide: AI_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): AiProvider => {
        const key = config.get<string>('AI_API_KEY');
        if (!key) {
          new Logger('AiModule').warn('AI_API_KEY is empty — AI features are disabled');
          return new StubAiProvider();
        }
        const model = config.get<string>('AI_MODEL') || DEFAULT_MODEL;
        const fallback = config.get<string>('AI_FALLBACK_MODEL') || DEFAULT_FALLBACK_MODEL;
        const models = [...new Set([model, fallback])];
        new Logger('AiModule').log(`Using Gemini models: ${models.join(' → ')}`);
        return new GeminiProvider(key, models);
      },
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
