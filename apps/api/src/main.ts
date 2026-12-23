import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import * as express from 'express';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody: true จำเป็น เพราะต้องใช้ body ดิบไปตรวจ X-Line-Signature
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors({ origin: true });

  // เสิร์ฟหน้า LIFF ที่ build แล้วที่ /liff (ใช้พอร์ต 3000 และ ngrok เดียวกับ Webhook ได้)
  const liffDist = [
    join(process.cwd(), 'apps', 'liff', 'dist'),
    join(process.cwd(), '..', 'liff', 'dist'),
  ].find((dir) => existsSync(join(dir, 'index.html')));

  if (liffDist) {
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use('/liff', express.static(liffDist));
    expressApp.use(
      '/liff',
      (req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          next();
          return;
        }
        res.sendFile(join(liffDist, 'index.html'));
      },
    );
  }

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();