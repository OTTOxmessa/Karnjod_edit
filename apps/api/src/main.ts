import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody: true จำเป็น เพราะต้องใช้ body ดิบไปตรวจ X-Line-Signature
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors({ origin: true });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
